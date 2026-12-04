// Il lavoro della funzione "calendario-fin", senza Deno: rete, PDF e database arrivano da fuori (index.ts),
// così le prove (src/lib/fin/calendario.test.js) lo fanno girare con un database finto.
//
// 1. calendario: legge il Planning FIN Lombardia (questo mese e i 3 dopo) e salva le gare in eventi_fin;
//    per le gare nuove legge anche il dettaglio (vasca, città, chi organizza).
// 2. programmi: per le manifestazioni a cui una squadra ha detto "partecipiamo" e che iniziano entro 14 giorni,
//    cerca il comunicato FIN con i programmi; se c'è, legge i programmi di ogni città, trova gli atleti della
//    squadra per nome e crea la gara FIN (già pubblicata) nella piscina giusta. Avvisa il coach.
// I PDF non si leggono qui (il calcolo disponibile non basta): li legge il server del sito (api/fin.js) e qui
// arrivano già pronti. Se un documento non si legge la partecipazione va in "errore" e partono gli avvisi
// (si riprova a ogni giro): mai fallire in silenzio.
import { PLANNING, chiaveNome, conGruppo, delComitato, leggiDettaglio, leggiPlanning, nomeDaComunicato, titoloIntero } from './planning.js'
import { leggiComunicati } from './leggi.js'
import { cercaComunicato, leggiProgrammi } from './programmi.js'

export const COMUNICATI = 'https://www.federnuoto.lombardia.it/categoria_sportiva/nuoto/'
const MESI_AVANTI = 3
const MAX_DETTAGLI = 40
const GIORNI_PRIMA = 14

const piuGiorni = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)
const chiaveGara = (g) => [g.atleta_id, g.data, Number(g.distanza), g.stile].join('|')

// rete: { testo(url, cookie?) -> { testo, cookie }, documento(url, 'linee'|'programma') -> dati letti }, db: vedi index.ts
export async function aggiornaCalendario({ rete, db, oggi }) {
  const prima = await rete.testo(PLANNING + 'PLN-PlanningNew.php?settore=Nuoto&submit=reset')
  let righe = leggiPlanning(prima.testo)
  for (let i = 0; i < MESI_AVANTI; i++) {
    const p = await rete.testo(PLANNING + 'PLN-PlanningNew.php?submit=avanti', prima.cookie)
    righe = righe.concat(leggiPlanning(p.testo))
  }
  const viste = new Map()
  righe.forEach((r) => viste.set(r.id, r))
  const tutte = conGruppo([...viste.values()])
  if (!tutte.length) throw new Error('Il planning FIN non ha righe: forse la pagina è cambiata')

  const gia = new Map((await db.eventiSalvati()).map((e) => [e.fonte, e]))
  const base = (r) => ({
    fonte: 'lombardia:' + r.id, regione: 'Lombardia', gruppo: r.gruppo, nome: r.nome, data: r.data,
    turno1: r.turno1, turno2: r.turno2, impianto: r.impianto, documento_url: r.documento,
  })
  const daLeggere = tutte.filter((r) => r.data >= oggi && !gia.get('lombardia:' + r.id)?.dettaglio_letto).slice(0, MAX_DETTAGLI)
  const conDettaglio = []
  for (const r of daLeggere) {
    try {
      const d = leggiDettaglio((await rete.testo(PLANNING + 'PLN-PlanningNew-dett.php?Id=' + r.id)).testo)
      conDettaglio.push({ ...base(r), vasca: d.vasca, citta: d.citta, provincia: d.provincia, organizzatore: d.organizzatore,
        livello: delComitato(d.organizzatore) ? 'regionale' : 'societa', dettaglio_letto: true })
    } catch { /* riprova al prossimo giro */ }
  }
  const lette = new Set(conDettaglio.map((e) => e.fonte))
  await db.salvaEventi(tutte.map(base).filter((e) => !lette.has(e.fonte)), conDettaglio)
  return { righe: tutte.length, dettagli: conDettaglio.length, mancanoDettagli: daLeggere.length < tutte.filter((r) => r.data >= oggi && !gia.get('lombardia:' + r.id)?.dettaglio_letto).length }
}

// Una manifestazione (gruppo) dalle sue righe in eventi_fin
export function riassunto(eventi) {
  const date = eventi.map((e) => e.data).sort()
  return { nome: eventi[0].nome, inizio: date[0], fine: date[date.length - 1], eventi }
}

// lo stesso documento serve a più squadre: si legge una volta (null se non si legge)
export function lettoreDocumenti(rete) {
  const letti = new Map()
  return (url, tipo) => {
    if (!letti.has(url)) letti.set(url, rete.documento(url, tipo).catch(() => null))
    return letti.get(url)
  }
}

export async function caricaProgrammi({ rete, db, oggi, soloProva = false, adesso = Date.now() }) {
  const attese = await db.partecipazioniInAttesa()
  if (!attese.length) return { attese: 0, caricate: [] }
  const eventi = await db.eventiDeiGruppi([...new Set(attese.map((a) => a.gruppo))])
  const perGruppo = new Map()
  eventi.forEach((e) => { if (!perGruppo.has(e.gruppo)) perGruppo.set(e.gruppo, []); perGruppo.get(e.gruppo).push(e) })
  const vicine = attese.filter((a) => {
    const g = perGruppo.get(a.gruppo)
    if (!g) return false
    const { inizio } = riassunto(g)
    return inizio >= oggi && inizio <= piuGiorni(oggi, GIORNI_PRIMA)
  })
  if (!vicine.length) return { attese: attese.length, caricate: [] }

  const comunicati = leggiComunicati((await rete.testo(COMUNICATI)).testo)
  const leggiDocumento = lettoreDocumenti(rete)
  const esito = { attese: attese.length, caricate: [], inAttesa: [], senzaAtleti: [], errori: [] }

  for (const a of vicine) {
    const man = riassunto(perGruppo.get(a.gruppo))
    try {
      // già guardati quei programmi senza trovare nessuno: niente di nuovo, non si rilegge
      if (a.stato === 'nessun_atleta' && comunicati.some((c) => (c.sezioni?.Programmi || []).map((p) => p.url).join(' ') === a.programmi_visti)) continue

      const trovato = await cercaComunicato(comunicati, man, leggiDocumento)
      if (trovato?.dubbi) { // due comunicati possibili: non si sceglie a caso, si avvisa
        const nota = `Non so quale comunicato è: ${trovato.dubbi.join(' / ')}`.slice(0, 500)
        esito.errori.push(`${man.nome}: ${nota}`)
        if (soloProva) continue
        const avviso = { titolo: 'Gare FIN: scrivi al supporto', testo: `${man.nome}: ${nota}. Controlla manualmente e scrivi al supporto (pulsante in Gare).`, chiave: `gare_fin_errore:${a.squadra_id}:${a.gruppo}` }
        await db.aggiornaPartecipazione(a, { stato: 'errore', nota, controllato_il: new Date(adesso).toISOString() })
        if (a.stato !== 'errore') { await db.avvisaCoach(a.squadra_id, avviso); await db.avvisaAdmin(avviso) }
        continue
      }
      if (!trovato) {
        esito.inAttesa.push(man.nome)
        if (!soloProva) await db.aggiornaPartecipazione(a, { stato: 'in_attesa_programma', controllato_il: new Date().toISOString() })
        continue
      }
      const com = trovato.com
      const firma = com.sezioni.Programmi.map((p) => p.url).join(' ')

      const atleti = await db.atletiSquadra(a.squadra_id)
      const { perCitta, rotti } = await leggiProgrammi(com, man, atleti, leggiDocumento)
      // qualcosa non si legge: lo stato resta "errore" (si riprova) e si avvisa una volta sola
      const segnalaErrore = async (caricate) => {
        const nota = `Non leggibile: ${rotti.join(', ')}${caricate ? `. Caricate: ${caricate}` : ''}`.slice(0, 500)
        esito.errori.push(`${man.nome}: ${nota}`)
        if (soloProva) return
        const giaAvvisato = a.stato === 'errore'
        await db.aggiornaPartecipazione(a, { stato: 'errore', nota, controllato_il: new Date(adesso).toISOString() })
        if (giaAvvisato) return
        const avviso = { titolo: 'Gare FIN: scrivi al supporto',
          testo: `${man.nome}: i programmi sono usciti ma non riesco a leggerli tutti. ${nota}. Se hai fretta controlla manualmente, ma scrivi al supporto (pulsante in Gare).`,
          chiave: `gare_fin_errore:${a.squadra_id}:${a.gruppo}` }
        await db.avvisaCoach(a.squadra_id, avviso)
        await db.avvisaAdmin(avviso)
      }
      if (!perCitta.length) {
        if (rotti.length) { await segnalaErrore(''); continue }
        esito.senzaAtleti.push(man.nome)
        if (!soloProva) {
          await db.aggiornaPartecipazione(a, { stato: 'nessun_atleta', programmi_visti: firma, controllato_il: new Date().toISOString() })
          // mai zitti: il coach ha detto che partecipate, se non c'è nessuno deve saperlo
          await db.avvisaCoach(a.squadra_id, { titolo: 'Gare FIN: nessun atleta trovato',
            testo: `${nomeDaComunicato(titoloIntero(com))}: i programmi sono usciti ma non trovo nessun tuo atleta. Controlla i nomi nell'app o il sito FIN.`,
            chiave: `gare_fin_nessuno:${a.squadra_id}:${a.gruppo}` })
        }
        continue
      }

      // niente doppioni: le gare che un atleta ha già (messe a mano o da un'altra manifestazione) non si rimettono
      const ids = [...new Set(perCitta.flatMap((c) => c.trovati.map((t) => t.atleta.id)))]
      const esistenti = new Set((await db.gareEsistenti(ids)).map(chiaveGara))
      const fatte = []
      for (const c of perCitta) {
        const iscrizioni = righeIscrizioni(c.trovati).filter((r) => {
          const k = chiaveGara(r)
          if (esistenti.has(k)) return false
          // con lo stesso nome in due società le due righe restano entrambe: l'atleta sceglie ("Sei tu?")
          if (r.stato === 'confermata') esistenti.add(k)
          return true
        })
        if (!iscrizioni.length) continue
        // la vasca la dice il planning (stessa città); se non si sa, 25
        const ev = man.eventi.find((e) => e.citta && e.citta.toLowerCase() === c.citta.toLowerCase())
        const manifestazione = {
          squadra_id: a.squadra_id, nome: nomeDaComunicato(titoloIntero(com)), citta: c.citta, impianto: c.impianto || ev?.impianto || null,
          vasca: ev?.vasca || 25, documento_url: com.documento?.url || null, programma_url: c.url, gruppo: a.gruppo,
        }
        const atletiCitta = new Set(iscrizioni.map((r) => r.atleta_id)).size
        if (!soloProva) await db.creaManifestazione(manifestazione, iscrizioni)
        fatte.push({ citta: c.citta, atleti: atletiCitta, gare: iscrizioni.length, vasca: manifestazione.vasca })
      }
      if (rotti.length) {
        const caricate = fatte.map((f) => `${f.citta}: ${f.atleti}`).join(' · ')
        if (fatte.length) esito.caricate.push({ squadra_id: a.squadra_id, nome: man.nome, fatte })
        await segnalaErrore(caricate)
        continue
      }
      if (!fatte.length) { // tutte già presenti
        if (!soloProva) await db.aggiornaPartecipazione(a, { stato: 'caricata', nota: 'Le gare c\'erano già', controllato_il: new Date().toISOString() })
        continue
      }
      const nota = fatte.map((f) => `${f.citta}: ${f.atleti} ${f.atleti === 1 ? 'atleta' : 'atleti'}`).join(' · ')
      esito.caricate.push({ squadra_id: a.squadra_id, nome: man.nome, fatte })
      if (!soloProva) {
        await db.aggiornaPartecipazione(a, { stato: 'caricata', nota, programmi_visti: firma, controllato_il: new Date().toISOString() })
        await db.avvisaCoach(a.squadra_id, {
          titolo: 'Gare FIN caricate', testo: `${nomeDaComunicato(titoloIntero(com))} — ${nota}. Controlla chi c'è in Gare › Gare FIN.`,
          chiave: `gare_fin:${a.squadra_id}:${a.gruppo}`,
        })
      }
    } catch (e) {
      esito.errori.push(`${man.nome}: ${e.message || e}`)
    }
  }
  return esito
}

// Dai trovati (cercaAtleti) alle righe di iscrizioni_fin: con più società per lo stesso nome "da confermare"
// (lo conferma l'atleta, "Sei tu?"), con una sola confermate. Come righeIscrizioni di src/lib/fin/app.js.
export function righeIscrizioni(trovati = []) {
  return trovati.flatMap(({ atleta, societa }) => societa.flatMap((s) => s.gare.map((g) => ({
    atleta_id: atleta.id, nome_fin: g.nomeFin, anno: g.anno || null, societa: s.nome,
    distanza: g.distanza, stile: g.stile, sesso: g.sesso || null, categoria: g.categoria || null,
    data: g.data || null, orario: g.ora || null, tempo_iscrizione: g.tempo || null,
    stato: societa.length > 1 ? 'da_confermare' : 'confermata',
  }))))
}

export { chiaveNome }
