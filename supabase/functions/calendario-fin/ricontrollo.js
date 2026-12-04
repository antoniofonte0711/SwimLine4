// Il giorno prima di ogni giornata di gara, e la mattina stessa, si rileggono i programmi FIN: se orari, tempi, piscina o gare sono
// cambiati si aggiornano le gare nell'app e si avvisa il coach. Se non è cambiato niente non si disturba nessuno.
// Prudenze: si confronta con quello che diceva il programma (le correzioni a mano del coach restano finché la FIN
// non cambia); una gara che ha già il tempo non si tocca; una gara sparita dal programma non si cancella: si segnala.
import { leggiComunicati } from './leggi.js'
import { titoloIntero } from './planning.js'
import { cercaComunicato, leggiProgrammi, somiglianza } from './programmi.js'
import { COMUNICATI, lettoreDocumenti, riassunto, righeIscrizioni } from './lavoro.js'

// quanto deve essere vecchio l'ultimo ricontrollo per rifarlo (un po' meno di 4 e 3 ore: il database chiama a ore fisse)
const ORE_VIGILIA = 3.8
const ORE_MATTINA = 2.8
const oraRoma = (ms) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', hourCycle: 'h23' }).format(ms))
const piuGiorni = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)
const base = (r) => [r.atleta_id, Number(r.distanza), r.stile].join('|')
const gg = (d) => (d ? d.split('-').reverse().slice(0, 2).join('/') : '?')
const VARIAZIONE = /variaz|rettific|annull|rinvi|spostat|modific|nuovi orari/i

// confronto fra le iscrizioni salvate e quelle del programma di oggi
export function confronta(salvate, nuove, cittaLette) {
  const cambiate = []
  const sparite = []
  const aggiunte = []
  const usate = new Set()
  for (const s of salvate) {
    const pari = nuove.filter((n) => !usate.has(n) && base(n) === base(s))
    const n = pari.find((x) => x.societa === s.societa) || (pari.length === 1 && s.stato === 'confermata' ? pari[0] : null)
    if (!n) {
      if (cittaLette.includes(s.citta)) sparite.push(s)
      continue
    }
    usate.add(n)
    const cambi = {}
    const cosa = []
    if (n.data && n.data !== s.data) { cambi.data = n.data; cosa.push(`giorno ${gg(s.data)} → ${gg(n.data)}`) }
    if (n.orario && n.orario !== s.orario) { cambi.orario = n.orario; cosa.push(`ore ${s.orario || '?'} → ${n.orario}`) }
    if (n.citta !== s.citta) cosa.push(`piscina ${s.citta} → ${n.citta}`)
    // il tempo di iscrizione si aggiorna senza fare rumore
    if (n.tempo_iscrizione && n.tempo_iscrizione !== s.tempo_iscrizione) cambi.tempo_iscrizione = n.tempo_iscrizione
    if (cosa.length || Object.keys(cambi).length) cambiate.push({ s, n, cambi, cosa })
  }
  // nuove gare: solo se il nome è sicuro (gli omonimi li ha già decisi l'atleta)
  const gia = new Set(salvate.map(base))
  for (const n of nuove) if (!usate.has(n) && !gia.has(base(n)) && n.stato === 'confermata') aggiunte.push(n)
  return { cambiate, sparite, aggiunte }
}

export async function ricontrolla({ rete, db, oggi, soloProva = false, adesso = Date.now() }) {
  const caricate = await db.partecipazioniCaricate()
  if (!caricate.length) return { controllate: [] }
  const eventi = await db.eventiDeiGruppi([...new Set(caricate.map((a) => a.gruppo))])
  const domani = piuGiorni(oggi, 1)
  const ora = oraRoma(adesso)
  const mattina = ora >= 6 && ora < 12
  const gareIl = (a, giorno) => eventi.some((e) => e.gruppo === a.gruppo && e.data === giorno)
  const daFare = caricate.flatMap((a) => {
    const stamattina = mattina && gareIl(a, oggi)
    if (!stamattina && !gareIl(a, domani)) return []
    const soglia = (stamattina ? ORE_MATTINA : ORE_VIGILIA) * 3600000
    if (a.ricontrollato_il && adesso - Date.parse(a.ricontrollato_il) < soglia) return []
    return [{ ...a, quando: stamattina ? 'oggi' : 'domani' }]
  })
  if (!daFare.length) return { controllate: [] }

  const comunicati = leggiComunicati((await rete.testo(COMUNICATI)).testo)
  const leggi = lettoreDocumenti(rete)
  const esito = { controllate: [], errori: [] }

  for (const a of daFare) {
    const man = riassunto(eventi.filter((e) => e.gruppo === a.gruppo))
    try {
      const salvate = (await db.manifestazioniDi(a.squadra_id, a.gruppo))
        .flatMap((m) => m.iscrizioni.map((i) => ({ ...i, citta: m.citta })))
      if (!salvate.length) { // il coach l'ha eliminata: non si rimette niente (ma il giro è fatto)
        if (!soloProva) await db.aggiornaPartecipazione(a, { ricontrollato_il: new Date(adesso).toISOString() })
        continue
      }
      const trovato = await cercaComunicato(comunicati, man, leggi)
      const letto = trovato?.com ? await leggiProgrammi(trovato.com, man, await db.atletiSquadra(a.squadra_id), leggi) : null
      const rotti = letto ? letto.rotti : ['i programmi (sulla pagina FIN non li trovo più)']
      const nuove = (letto?.perCitta || []).flatMap((c) => righeIscrizioni(c.trovati).map((r) => ({ ...r, citta: c.citta, _c: c })))
      const tutto = confronta(salvate, nuove, letto?.lette || [])
      // le giornate già passate non interessano più
      const ancora = (r) => !r.data || r.data >= oggi
      const diff = { cambiate: tutto.cambiate.filter((c) => ancora(c.s)), aggiunte: tutto.aggiunte.filter(ancora), sparite: tutto.sparite.filter(ancora) }
      const atleti = new Map((await db.atletiSquadra(a.squadra_id)).map((p) => [p.id, p]))
      const chi = (r) => `${atleti.get(r.atleta_id)?.cognome?.trim() || r.nome_fin} ${r.distanza} ${String(r.stile).toLowerCase()}`
      const righe = []

      for (const { s, n, cambi, cosa } of diff.cambiate) {
        if (!soloProva) await db.aggiornaIscrizione(a, s, n, cambi, man, trovato.com)
        if (cosa.length) righe.push(`${chi(s)}: ${cosa.join(', ')}`)
      }
      for (const n of diff.aggiunte) {
        if (!soloProva) await db.aggiungiIscrizione(a, n, man, titoloIntero(trovato.com), trovato.com)
        righe.push(`${chi(n)}: gara nuova, ${gg(n.data)}${n.orario ? ' ore ' + n.orario : ''}`)
      }
      for (const s of diff.sparite) righe.push(`${chi(s)}: non risulta più nel programma, controlla`)

      const variazioni = comunicati.filter((c) => VARIAZIONE.test(titoloIntero(c)) && somiglianza(man.nome, titoloIntero(c)) >= 0.5
        && c.data >= piuGiorni(man.inizio, -30))
      for (const v of variazioni) righe.push(`la FIN ha pubblicato "${titoloIntero(v)}": leggila`)

      esito.controllate.push({ gruppo: a.gruppo, cambi: righe.length, rotti })
      if (soloProva) { esito.controllate.at(-1).righe = righe; continue }
      // lo stesso avviso (es. una gara sparita) non si ripete a ogni giro
      const firma = [...righe, ...rotti].join('|').slice(0, 2000)
      const nuovoAvviso = firma !== (a.ricontrollo_avviso || '')
      if (righe.length && nuovoAvviso) {
        const testo = `${man.nome}. ${righe.slice(0, 8).join(' · ')}${righe.length > 8 ? ` · e altre ${righe.length - 8}` : ''}`.slice(0, 900)
        await db.avvisaCoach(a.squadra_id, { titolo: 'Gare FIN: ci sono cambiamenti', testo, chiave: `gare_fin_cambi:${a.squadra_id}:${a.gruppo}:${oggi}:${righe.length}` })
      }
      if (rotti.length && nuovoAvviso) {
        const avviso = { titolo: 'Gare FIN: ricontrollo non riuscito',
          testo: `${man.nome}: la gara è ${a.quando} e non riesco a rileggere ${rotti.join(', ')}. Controlla gli orari sul sito FIN.`,
          chiave: `gare_fin_ricontrollo:${a.squadra_id}:${a.gruppo}:${oggi}` }
        await db.avvisaCoach(a.squadra_id, avviso)
        await db.avvisaAdmin(avviso)
      }
      await db.aggiornaPartecipazione(a, { ricontrollato_il: new Date(adesso).toISOString(), ...(firma ? { ricontrollo_avviso: firma } : {}) })
    } catch (e) {
      esito.errori.push(`${man.nome}: ${e.message || e}`)
    }
  }
  return esito
}
