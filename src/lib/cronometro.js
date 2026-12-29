// Motore del cronometro del coach: più corsie, atleti scaglionati nella stessa corsia, ripartenze a intervallo.
// Qui ci sono solo conti (niente schermo e niente rete), così si provano tutti con i test.
//
// L'idea: il coach dà il VIA alla corsia e poi tocca un atleta solo quando arriva. Quando riparte lo sa già l'app:
// partenza della ripetizione + posto in corsia × distacco. Quindi tempo = tocco − partenza prevista di quell'atleta.
// Le ore sono in millisecondi assoluti (Date.now): se lo schermo si spegne o la pagina si ricarica non si perde niente.
import { STILI } from './lavori'
import { abbinaTempiAtleta, aScelta, A_SCELTA, blocchiPiano, conProprioStile, conScelte, giriSerie, inPosizione, letturaRiga, perGiro, ripartenzeDiRiga } from './pianoSquadra'
import { finito, iniziata, inSospeso } from './cronometroMemoria'
import { ripartenzaInSecondi, secondiInTempo } from './tempo'
import { caselleDiRiga, gruppiPerStile, haTratti, raccogli, ripetizioniDiRiga } from './varianti'

export * from './cronometroMemoria'

export const DISTACCHI = [5, 10, 15, 20]
export const MAX_CORSIE = 10

// ---------- Il lavoro diventa una fila di ripetizioni ----------

// Le ripetizioni di un blocco del piano nell'ordine in cui si nuotano (nelle serie a giri: giro per giro).
// tocchi: a quanti metri il coach tocca (di solito solo l'arrivo; con le vasche da cronometrare anche l'inizio del tratto).
// tratti: [{ chiave: 'riga-casella', da, a }] i tempi che ne escono. ripartenza: secondi, null = si riparte a mano.
export function passiDiBlocco(blocco) {
  if (!blocco) return []
  const righe = blocco.serie ? blocco.righe : [{ riga: blocco.riga, indice: blocco.indice }]
  const giri = blocco.serie ? giriSerie(righe[0].riga) : 1
  const recupero = blocco.serie ? ripartenzaInSecondi(blocco.serie.recupero || '') || 0 : 0
  const passi = []
  for (let g = 0; g < giri; g++) {
    righe.forEach(({ riga, indice }, q) => {
      const n = perGiro(riga)
      const lista = ripartenzeDiRiga(riga)
      const rip = ripetizioniDiRiga(riga)
      const caselle = caselleDiRiga(riga)
      for (let k = 0; k < n; k++) {
        const j = g * n + k
        const distanza = Number(riga.distanza) || 0
        const tratti = haTratti(riga)
          ? caselle.map((c, i) => ({ ...c, i })).filter((c) => c.rip === j).map((c) => ({ chiave: `${indice}-${c.i}`, da: c.da, a: c.da + c.distanza }))
          : [{ chiave: `${indice}-${j}`, da: 0, a: distanza }]
        const sec = ripartenzaInSecondi((lista.length > 1 ? lista[j] : lista[0]) || '')
        const fineGiro = q === righe.length - 1 && k === n - 1
        passi.push({
          riga: indice, distanza, stile: rip[j]?.stile || riga.stile, nota: rip[j]?.nota || '',
          giro: blocco.serie ? g + 1 : null,
          ripartenza: sec === null ? null : sec + (fineGiro ? recupero : 0),
          tocchi: [...new Set(tratti.flatMap((t) => [t.da, t.a]))].filter((m) => m > 0).sort((a, b) => a - b),
          tratti,
        })
      }
    })
  }
  return passi
}

// La ripartenza della corsia, se il coach ne scrive una diversa da quella del lavoro (es. corsia lenta a 1'40"):
// la prima diventa quella scritta e le altre si spostano di altrettanto (così le ripartenze che scalano continuano a scalare).
export function conRipartenza(passi, testo) {
  const nuova = ripartenzaInSecondi(testo || '')
  if (nuova === null) return passi
  const prima = passi.find((p) => p.ripartenza !== null)?.ripartenza
  return passi.map((p) => ({ ...p, ripartenza: p.ripartenza === null || prima === undefined ? nuova : Math.max(5, p.ripartenza + nuova - prima) }))
}

// ---------- La corsia mentre si nuota ----------

const daCronometrare = (passi, da) => {
  let p = da
  while (p < passi.length && !passi[p].tocchi.length) p++ // ripetizioni senza vasche da cronometrare
  return p
}
const nuovoAtleta = (passo) => ({ passo, partenza: null, ritardo: null, tocchi: [], tempi: {}, salvati: {}, ultimo: '', fuori: false })

// partenze[j] = quando parte il PRIMO atleta della corsia per la ripetizione j (null = non ancora decisa)
export function nuovaCorsia(passi, ordine, distacco) {
  return {
    passi, ordine: [...ordine], distacco, partenze: passi.map(() => null),
    atleti: Object.fromEntries(ordine.map((id) => [id, nuovoAtleta(daCronometrare(passi, 0))])),
  }
}

export const prossimoVia = (c) => c.partenze.findIndex((t) => t === null) // −1 = tutte le partenze sono decise
export const corsiaFinita = (c) => iniziata(c) && c.ordine.every((id) => finito(c, id))

// Partenza prevista dell'atleta per la ripetizione j (null = serve un VIA)
export function partenzaPrevista(c, id, j) {
  const base = c.partenze[j]
  return base === null || base === undefined ? null : base + c.ordine.indexOf(id) * c.distacco * 1000
}

// VIA: parte la prima ripetizione non ancora partita, e da lì tutte le altre finché c'è una ripartenza scritta
export function via(c, ora) {
  const j = prossimoVia(c)
  if (j < 0) return c
  // doppio tocco sul VIA: la ripetizione appena partita non può essere già finita
  if (j > 0 && ora - c.partenze[j - 1] < minimo(c.passi[j - 1].distanza)) return c
  const partenze = [...c.partenze]
  partenze[j] = ora
  for (let k = j + 1; k < partenze.length; k++) {
    const r = c.passi[k - 1].ripartenza
    partenze[k] = r === null || partenze[k - 1] === null ? null : partenze[k - 1] + r * 1000
  }
  return { ...c, partenze }
}

// Recupero in più: le partenze non ancora avvenute si spostano di tot secondi
export const ritarda = (c, secondi, ora) => ({ ...c, partenze: c.partenze.map((t) => (t !== null && t > ora ? t + secondi * 1000 : t)) })
// Ferma: le prossime partenze si danno a mano con un nuovo VIA (chi sta nuotando continua ad avere il suo tempo)
export const ferma = (c, ora) => ({ ...c, partenze: c.partenze.map((t) => (t !== null && t > ora ? null : t)) })

// Tempo sotto cui un arrivo non è credibile (doppio tocco per sbaglio)
const minimo = (metri) => metri * 0.3 * 1000
// Dopo quanto dalla partenza un tocco è di sicuro l'arrivo di QUELLA ripetizione e non un ritardo di quella prima
function soglia(c, j) {
  const p = c.passi[j]
  const prima = c.passi[j - 1]
  const s = p.ripartenza ?? (prima?.ripartenza && prima.distanza ? prima.ripartenza * p.distanza / prima.distanza : p.distanza * 1.2)
  return s * 500 // metà della ripartenza, in millisecondi
}

// Com'è messo un atleta adesso: { stato, da, tra }
// attesa: serve il VIA · pronto: parte tra poco · nuota · oltre: nuota ed è passata la sua ripartenza
// ritardo: è arrivato dopo la ripartenza, si tocca quando riparte · finito · fuori
export function statoAtleta(c, id, ora) {
  const a = rientro(c, id, ora)
  if (a.fuori) return { stato: 'fuori' }
  if (a.passo >= c.passi.length) return { stato: 'finito' }
  if (a.ritardo !== null) return { stato: 'ritardo' }
  const p = a.partenza ?? partenzaPrevista(c, id, a.passo)
  if (p === null) return { stato: 'attesa' }
  if (ora < p) return { stato: 'pronto', tra: p - ora }
  const dopo = partenzaPrevista(c, id, a.passo + 1)
  return { stato: dopo !== null && ora > dopo ? 'oltre' : 'nuota', da: ora - p }
}

const avanza = (c, a) => ({ ...a, passo: daCronometrare(c.passi, a.passo + 1), partenza: null, ritardo: null, tocchi: [] })
const conAtleta = (c, id, a) => ({ ...c, atleti: { ...c.atleti, [id]: a } })

// Chi è rimasto "in ritardo" senza ripartire rientra da solo con la partenza dopo (la ripetizione saltata resta vuota)
export function rientro(c, id, ora) {
  let a = c.atleti[id]
  while (a.ritardo !== null) {
    const p = daCronometrare(c.passi, a.passo + 1)
    const dopo = partenzaPrevista(c, id, p)
    if (dopo === null || ora < dopo) break
    a = avanza(c, a)
  }
  return a
}

// Il coach tocca un atleta. Restituisce la corsia nuova, oppure la stessa se il tocco non vale (doppio tocco, non è partito).
export function tocca(c, id, ora, minimoMs = null) {
  let a = rientro(c, id, ora)
  if (a.fuori || a.passo >= c.passi.length) return c

  if (a.ritardo !== null) {
    // arrivato tardi: questo tocco è la sua ripartenza…
    if (ora - a.ritardo < 700) return c
    if (ora - a.ritardo < soglia(c, a.passo)) return conAtleta(c, id, { ...a, partenza: ora, ritardo: null })
    // …ma se è passato tanto, è ripartito senza che il coach lo toccasse: questo è l'arrivo, senza tempo
    return conAtleta(c, id, dopoArrivo(c, id, avanza(c, a), ora))
  }

  // Arrivi non toccati: se dalla partenza dopo è già passato troppo, il tocco vale per quella dopo e l'altra resta vuota
  for (;;) {
    const p = daCronometrare(c.passi, a.passo + 1)
    const dopo = p < c.passi.length ? partenzaPrevista(c, id, p) : null
    if (dopo === null || ora - dopo < soglia(c, p)) break
    a = avanza(c, a)
  }

  const partenza = a.partenza ?? partenzaPrevista(c, id, a.passo)
  if (partenza === null) return c
  const passo = c.passi[a.passo]
  const metri = passo.tocchi[a.tocchi.length]
  const prima = a.tocchi.length ? a.tocchi[a.tocchi.length - 1] : partenza
  const metriPrima = a.tocchi.length ? passo.tocchi[a.tocchi.length - 1] : 0
  if (ora - prima < (minimoMs ?? minimo(metri - metriPrima))) return c

  const tocchi = [...a.tocchi, ora]
  const tempi = { ...a.tempi }
  let ultimo = a.ultimo
  passo.tratti.forEach((t) => {
    if (t.a !== metri) return
    const inizio = t.da === 0 ? partenza : tocchi[passo.tocchi.indexOf(t.da)]
    ultimo = secondiInTempo((ora - inizio) / 1000)
    tempi[t.chiave] = ultimo
  })
  a = { ...a, tocchi, tempi, ultimo }
  if (tocchi.length < passo.tocchi.length) return conAtleta(c, id, a)
  return conAtleta(c, id, dopoArrivo(c, id, { ...avanza(c, a), arrivo: ora }, ora))
}

// Arrivato: se la sua partenza dopo è già passata è in ritardo, e l'app aspetta il tocco di quando riparte
function dopoArrivo(c, id, a, ora) {
  const dopo = a.passo < c.passi.length ? partenzaPrevista(c, id, a.passo) : null
  return dopo !== null && ora > dopo ? { ...a, ritardo: ora } : a
}

// "Salta": la ripetizione di adesso resta senza tempo e l'atleta passa a quella dopo
export function salta(c, id) {
  return finito(c, id) ? c : conAtleta(c, id, avanza(c, c.atleti[id]))
}
export const esce = (c, id) => conAtleta(c, id, { ...c.atleti[id], fuori: true })
// Rientra con la prima ripetizione che deve ancora partire
export function rientra(c, id, ora) {
  const j = c.passi.findIndex((_, k) => { const t = partenzaPrevista(c, id, k); return t === null || t > ora })
  const passo = Math.max(c.atleti[id].passo, daCronometrare(c.passi, j < 0 ? c.passi.length : j))
  return conAtleta(c, id, { ...c.atleti[id], passo, partenza: null, ritardo: null, tocchi: [], fuori: false, tolto: false })
}
export const scriviTempo = (c, id, chiave, tempo) =>
  conAtleta(c, id, { ...c.atleti[id], tempi: { ...c.atleti[id].tempi, [chiave]: tempo } })

// Annulla l'ultimo tocco: torna la corsia di prima. Un tempo già mandato al database e ora annullato si toglie anche da lì.
export function annulla(prima, adesso) {
  const atleti = Object.fromEntries(Object.entries(prima.atleti).map(([id, a]) => {
    const salvati = adesso.atleti[id]?.salvati || a.salvati
    const tolti = Object.keys(salvati).filter((k) => salvati[k] && !(k in a.tempi)).map((k) => [k, ''])
    return [id, { ...a, salvati, tempi: { ...a.tempi, ...Object.fromEntries(tolti) } }]
  }))
  return { ...prima, atleti }
}

// Le corsie sono cambiate a lavoro iniziato: chi è nuovo si mette in fondo e parte con la prossima ripetizione,
// chi non c'è più esce ma i suoi tempi restano. L'ordine di chi sta già nuotando non cambia (cambierebbero le partenze).
export function aggiornaOrdine(c, ordine, ora) {
  let n = c
  c.ordine.forEach((id) => { if (!ordine.includes(id) && !finito(n, id)) n = conAtleta(n, id, { ...n.atleti[id], fuori: true, tolto: true }) })
  ordine.forEach((id) => {
    if (!n.ordine.includes(id)) {
      n = { ...n, ordine: [...n.ordine, id], atleti: { ...n.atleti, [id]: { ...nuovoAtleta(0), fuori: true } } }
      n = rientra(n, id, ora)
    } else if (n.atleti[id].tolto) n = rientra(n, id, ora)
  })
  return n
}

// Quando parte il prossimo gruppo della corsia: { passo, tra } oppure null
export function prossimaPartenza(c, ora) {
  const passo = c.partenze.findIndex((t) => t !== null && t > ora)
  return passo < 0 ? null : { passo, tra: c.partenze[passo] - ora }
}

// ---------- Dai tempi presi ai lavori salvati ----------

// Le scritture da fare nella tabella "allenamenti" per un atleta, senza toccare i tempi che ha già negli altri passaggi.
// esistenti: i suoi lavori già salvati quel giorno. nuovi: { 'riga-casella': tempo }. stile: quello nuotato nei lavori "A scelta".
// Restituisce [{ id | null, campi, elimina }]: con id si aggiorna (o si elimina se resta vuoto), senza si inserisce. Stesse regole della pagina Risultati.
export function lavoriDaScrivere({ righe, proprioStile, esistenti = [], nuovi, stile = 'Stile libero', atletaId, giorno }) {
  const base = conProprioStile(righe, proprioStile)
  const abbinati = abbinaTempiAtleta(base, esistenti)
  const perRiga = {}
  Object.entries(nuovi).forEach(([k, t]) => {
    const [i, j] = k.split('-').map(Number)
    ;(perRiga[i] ||= {})[j] = t
  })
  const fuori = []
  Object.entries(perRiga).forEach(([chiave, tempi]) => {
    const i = Number(chiave)
    const rb = base[i]
    if (!rb) return
    const lettura = letturaRiga(rb, abbinati[i])
    const caselle = caselleDiRiga(rb)
    const valori = caselle.map((_, j) => (j in tempi ? tempi[j] : lettura.valori[j] || ''))
    let scelta = lettura.scelta
    if (aScelta(rb)) {
      const mio = STILI.includes(stile) ? stile : STILI[0]
      scelta = Array.isArray(scelta) ? caselle.map((_, j) => scelta[j] || (valori[j] ? mio : '')) : scelta || mio
    }
    const riga = conScelte([rb], [scelta])[0]
    const perPosto = aScelta(rb) || Array.isArray(scelta)
    const salvati = [...abbinati[i].esatti.filter(Boolean), ...abbinati[i].posizionali]
    gruppiPerStile(riga).forEach((g, k) => {
      if (g.stile === A_SCELTA || !g.reps.some((j) => j in tempi)) return
      const vecchio = perPosto ? salvati.find((e) => e.stile === g.stile) : abbinati[i].esatti[k]
      const passaggi = perPosto ? inPosizione(g, valori, aScelta(rb) ? 0 : caselle.length) : raccogli(g, valori)
      if (!vecchio && !passaggi.some(Boolean)) return
      // tolto l'ultimo tempo che c'era (e nessuna media): il lavoro vuoto non resta tra i risultati dell'atleta
      if (vecchio && !passaggi.some(Boolean) && !vecchio.tempo_totale) { fuori.push({ id: vecchio.id, elimina: true }); return }
      const campi = { passaggi, ripetizioni: g.reps.length, stile: g.stile }
      fuori.push(vecchio ? { id: vecchio.id, campi } : {
        id: null,
        campi: { atleta_id: atletaId, tipo_lavoro: rb.tipo_lavoro, distanza: g.distanza, data_allenamento: giorno, ...campi },
      })
    })
  })
  return fuori
}

// ---------- Libero: ogni atleta ha il suo cronometro ----------
// Primo tocco parte, secondo tocco arriva, il terzo parte con la ripetizione dopo. Niente ripartenze né distacchi.

// La corsia unica con gli atleti nell'ordine scelto. Cambiare ordine non tocca i tempi; chi viene tolto li conserva.
export function corsiaLibera(passi, ordine, c) {
  const nuovi = nuovaCorsia(passi, ordine, 0)
  return c ? { ...c, ordine: [...ordine], atleti: { ...nuovi.atleti, ...c.atleti } } : { ...nuovi, libero: true }
}
export function toccaLibero(c, id, ora) {
  const a = c.atleti[id]
  if (finito(c, id)) return c
  // qui parte e si ferma quando lo dice il coach, anche dopo pochi secondi: si scarta solo il doppio tocco
  if (a.partenza !== null) return tocca(c, id, ora, 700)
  if (a.arrivo && ora - a.arrivo < 700) return c // doppio tocco sull'arrivo: non è una partenza
  return { ...conAtleta(c, id, { ...a, partenza: ora }), partito: true }
}

// ---------- Invio ----------
// Segna come mandati i tempi appena scritti (quelli cambiati nel frattempo restano da mandare)
export function segnaSalvati(sessione, id, nuovi) {
  const s = structuredClone(sessione)
  Object.values(s.blocchi).forEach((b) => Object.values(b.corsie || {}).forEach((c) => {
    const a = c.atleti[id]
    if (!a) return
    Object.entries(nuovi).forEach(([k, t]) => { if (k in a.tempi) a.salvati[k] = t })
  }))
  return s
}

// Manda i tempi al database, un atleta alla volta. suSalvato(id, nuovi) dopo ognuno. Restituisce l'errore, o null.
export async function inviaTempi(supabase, sessione, suSalvato, soloFiniti = false) {
  for (const [id, pezzi] of Object.entries(inSospeso(sessione, soloFiniti))) {
    const atleta = sessione.atleti.find((a) => a.id === id)
    for (const { nuovi, stile } of pezzi) {
      const e = await scriviTempiAtleta(supabase, { righe: sessione.piano.righe, proprioStile: atleta?.proprio_stile, nuovi, stile, atletaId: id, giorno: sessione.giorno })
      if (e) return e
      suSalvato(id, nuovi)
    }
  }
  return null
}

// Aggiunge i tempi nuovi di un atleta a quelli che ha già quel giorno. Restituisce l'errore, o null se è andata.
export async function scriviTempiAtleta(supabase, { righe, proprioStile, nuovi, stile, atletaId, giorno }) {
  // si rileggono ogni volta: l'atleta può aver scritto qualcosa nel frattempo
  const { data, error } = await supabase.from('allenamenti').select('*').eq('atleta_id', atletaId).eq('data_allenamento', giorno).order('created_at')
  if (error) return error
  for (const { id: riga, campi, elimina } of lavoriDaScrivere({ righe, proprioStile, esistenti: data || [], nuovi, stile, atletaId, giorno })) {
    const { error: e } = elimina ? await supabase.from('allenamenti').delete().eq('id', riga)
      : riga ? await supabase.from('allenamenti').update(campi).eq('id', riga)
      : await supabase.from('allenamenti').insert(campi)
    if (e) return e
  }
  return null
}

export const blocchiDa = (piano) => blocchiPiano(piano?.righe || [])

// ---------- Scritte ----------
const due = (n) => String(n).padStart(2, '0')
// Tempo che scorre, con un decimale: 1'05"4
export function tempoCorrente(ms) {
  const d = Math.max(0, Math.floor(ms / 100))
  const m = Math.floor(d / 600)
  const sec = Math.floor((d % 600) / 10)
  return `${m ? `${m}'${due(sec)}` : sec}"${d % 10}`
}
// Conto alla rovescia, a secondi interi: 1'05" oppure 12"
export function contoRovescia(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return s >= 60 ? `${Math.floor(s / 60)}'${due(s % 60)}"` : `${s}"`
}
export const titoloBlocco = (b) => (b.serie
  ? `${giriSerie(b.righe[0].riga)} giri: ${b.righe.map(({ riga: r }) => `${perGiro(r) > 1 ? `${perGiro(r)}×` : ''}${r.distanza} ${r.stile}`).join(' + ')}`
  : `${b.riga.ripetizioni > 1 ? `${b.riga.ripetizioni}×` : ''}${b.riga.distanza} ${b.riga.stile}`)
