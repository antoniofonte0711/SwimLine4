// Dal testo scritto, incollato o dettato ("8x100 sl B1 rip 1'30") ai lavori dell'allenamento.
// Funziona sul telefono, senza rete. Regola: non si indovina mai di nascosto. Quello che non si capisce
// resta nella nota del lavoro o finisce tra le righe non capite, e il coach lo vede prima di aggiungere.
import { lavoriDaScegliere } from './tipiLavoro'
import { A_SCELTA } from './pianoSquadra'
import { normalizzaRipartenza, ripartenzaValida, ripartenzeCheScalano } from './tempo'

const RIP_MAX = 50
const DIST_MAX = 5000
const GIRI_MAX = 20

// ---------- numeri scritti a parole (dettatura) ----------
const UNITA = { due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12,
  tredici: 13, quattordici: 14, quindici: 15, sedici: 16, diciassette: 17, diciotto: 18, diciannove: 19 }
const DECINE = { venti: 20, trenta: 30, quaranta: 40, cinquanta: 50, sessanta: 60, settanta: 70, ottanta: 80, novanta: 90 }
function sottoCento(p) {
  if (!p) return 0
  if (UNITA[p]) return UNITA[p]
  for (const [nome, n] of Object.entries(DECINE)) {
    if (p === nome) return n
    const radice = nome.slice(0, -1) // vent-uno, vent-otto
    if (p === radice + 'uno') return n + 1
    if (p === radice + 'otto') return n + 8
    if (p.startsWith(nome) && UNITA[p.slice(nome.length)] < 10) return n + UNITA[p.slice(nome.length)]
  }
  return null
}
export function parolaInNumero(parola) {
  const m = parola.match(/^(?:(mille)|(.+)mila)?(?:(.*?)cento)?(.*)$/)
  if (!m) return null
  const mille = m[1] ? 1 : m[2] ? sottoCento(m[2]) : 0
  const cento = m[3] === undefined ? 0 : m[3] === '' ? 1 : UNITA[m[3]] < 10 ? UNITA[m[3]] : null
  const resto = sottoCento(m[4])
  if (mille === null || cento === null || resto === null) return null
  return mille * 1000 + cento * 100 + resto || null
}

// ---------- pulizia del testo ----------
const FINE = '(?![\\p{L}\\d])'
const INIZIO = '(?<![\\p{L}\\d])'
const parola = (p, f = 'iu') => new RegExp(INIZIO + '(?:' + p + ')' + FINE, f)

function pulisci(testo) {
  return testo
    .replace(/\r/g, '')
    .replace(/[’‘′`´]/g, "'").replace(/[”“″]/g, '"').replace(/''/g, '"')
    .replace(/[×✕*]/g, 'x').replace(/[–—−]/g, '-')
    .replace(/\p{L}{3,}/gu, (p) => parolaInNumero(p.toLowerCase()) ?? p)
    // "4·100" o "4.100" a inizio riga = 4x100 (così lo scrivono molti coach); "1.500" e "rip 2.50" restano
    .replace(/(^|[+(,;]\s*)([2-9]|[1-3]\d)(?:\s*[·•]\s*|\.)(?=(?:25|50|75|100|125|150|200|250|300|400|500|600|800)(?!\d))/gm, '$1$2x')
    .replace(/(\d)[ \t]*%/g, '$1 x 100') // "otto per cento" dettato diventa "8%"
    .replace(/(\d)[ \t]*(?:per|x|volte)[ \t]*(?=[\d(])/gi, '$1x')
    .replace(new RegExp(INIZIO + '([abc])\\s+(uno|[1-3])' + FINE, 'giu'), (_, l, n) => l + (/uno/i.test(n) ? 1 : n))
    .replace(/(\d{1,2}|\bun)\s*minut[oi](?:\s*e)?\s*mezzo\b/gi, (_, m) => `${/un/i.test(m) ? 1 : m}'30"`)
    .replace(/(\d{1,2}|\bun)\s*minut[oi](?:\s*e)?\s*(\d{1,2})(?:\s*second[oi])?(?![\dx])/gi, (_, m, s) => `${/un/i.test(m) ? 1 : m}'${s.padStart(2, '0')}"`)
    .replace(/(\d{1,2}|\bun)\s*minut[oi]\b/gi, (_, m) => `${/un/i.test(m) ? 1 : m}'00"`)
    .replace(/(\d{1,3})\s*(?:second[oi]|sec\b\.?)/gi, '$1"')
}

// ---------- parole che si riconoscono ----------
const STILI = [
  ['Proprio stile', 'proprio stile|propr\\.? stile|stile proprio|ps'],
  [A_SCELTA, 'a scelta|stile a scelta'],
  ['Stile libero', 'stile libero|stile|libero|crawl|sl'],
  ['Dorso', 'dorso|ds|do'],
  ['Rana', 'rana|ra|rn'],
  ['Farfalla', 'farfalla|delfino|delf|df|fa'],
  ['Misti', 'misti|misto|mix|mx|mi'],
]
const ALIAS = [
  ['Riscaldamento', 'riscaldamento|riscald|risc|ris'],
  ['Attivazione', 'attivazione|attiv|att'],
  ['Defaticamento', 'defaticamento|defat|def'],
  ['Sciolto', 'sciolto|sciolti|scioltezza|sciogliere|sciol|sci'],
  ['Tecnica', 'tecnica|tecnici|tecnico|tec|drill'],
  ['Gambe', 'gambe|gamb|gam|gb'],
  ['Ipossia', 'ipossia|ipo'],
  ...[50, 100, 200, 400].map((m) => [`Passo gara ${m}`, `(?:passo gara|ritmo gara|pg|passo)\\s*(?:da|dei|sui|sul)?\\s*${m}`]),
]
const fuga = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Il primo che compare nel testo, con la voce più lunga a parità di posto. { nome, inizio, testo }
function primoTra(voci, testo) {
  let meglio = null
  for (const [nome, p] of voci) {
    const m = testo.match(parola(p))
    if (m && (!meglio || m.index < meglio.inizio || (m.index === meglio.inizio && m[0].length > meglio.testo.length))) {
      meglio = { nome, inizio: m.index, testo: m[0] }
    }
  }
  return meglio
}
const senza = (testo, t) => testo.slice(0, t.inizio) + ' ' + testo.slice(t.inizio + t.testo.length)

function vociTipo() {
  const sigle = lavoriDaScegliere({ coach: true })
  // prima le sigle della squadra (anche quelle aggiunte dal coach), poi i modi di dire dei lavori accesi
  return [...sigle.map((s) => [s, fuga(s)]), ...ALIAS.filter(([s]) => sigle.includes(s))]
}

const ABBREVIAZIONI = [['para', 'paracadute'], ['rem', 'remate'], ['neg', 'negativo']]

// ---------- ripartenza ----------
const TEMPO = `\\d{1,2}'\\d{0,2}"?|\\d{1,2}[:.,]\\d{2}"?|\\d{2,4}"?|\\d"`
const DAVANTI = 'ripartenze|ripartenza|riparti|rip\\.?|partenza|part\\.?|ogni|a|@'
const tempoRip = (t) => {
  const n = normalizzaRipartenza(/'$/.test(t) ? t + '00' : /^\d{3}"$/.test(t) ? secondi(t) : t)
  return n && ripartenzaValida(n) ? n : null
}
const secondi = (t) => { const s = parseInt(t); return `${Math.floor(s / 60)}'${String(s % 60).padStart(2, '0')}"` }

// Toglie dal testo la ripartenza e la restituisce: { resto, ripartenza, ripartenze, incerta }
function leggiRipartenza(testo, rip) {
  const lista = `(${TEMPO})((?:\\s*[-/,]\\s*(?:${TEMPO}))*)`
  let m = testo.match(new RegExp(`(?<![\\p{L}\\d])(?:${DAVANTI})\\s*(?:da|di|a|:)?\\s*${lista}(?![\\p{L}\\d])`, 'iu'))
  let incerta = false
  if (!m) {
    // un tempo senza "rip" davanti: di solito è la ripartenza, ma lo si dice. Mai se è un recupero o un tempo da fare
    m = testo.match(new RegExp(`(?<![\\p{L}\\d'":.,])(\\d{1,2}'(?:\\d{2}"?)?|\\d{1,2}:\\d{2}|\\d{2}")()(?![\\p{L}\\d])`, 'iu'))
    if (!m || /(?:rec\w*\.?|riposo|pausa|in|sotto|passo|tempo|entro|tra|fra|da|di|-|\+)\s*:?\s*$/i.test(testo.slice(0, m.index))) return { resto: testo }
    incerta = true
  }
  const tempi = [m[1], ...(m[2].match(new RegExp(TEMPO, 'g')) || [])].map(tempoRip)
  if (tempi.some((t) => !t)) return { resto: testo }
  let resto = testo.slice(0, m.index) + ' ' + testo.slice(m.index + m[0].length)
  // "a scalare 5", "scala di 5"", "-5" ogni ripetizione"
  const s = resto.match(/(?:(?:a\s+)?scal\w*\s*(?:di\s*)?-?\s*(\d{1,2})"?|([-+])\s*(\d{1,2})"?\s*(?:ogni|a)\s+(?:ripetizione|volta|100|50))(?:\s*(?:ogni|a)\s+(?:ripetizione|volta))?/i)
  if (s && tempi.length === 1 && rip > 1) {
    const passo = s[1] ? -Number(s[1]) : Number(s[2] + s[3])
    resto = resto.replace(s[0], ' ')
    return { resto, ripartenza: tempi[0], ripartenze: ripartenzeCheScalano(tempi[0], passo, rip), incerta }
  }
  return { resto, ripartenza: tempi[0], ripartenze: tempi.length > 1 ? tempi : null, incerta }
}

// ---------- un lavoro ----------
const LAVORO = /^\s*(?:(\d{1,2})x)?(\d{2,4})(?![\d'":.,]\d|['":x])\s*(?:metri|mt|m)?(?![\p{L}])\.?/iu
// dove comincia un altro lavoro sulla stessa riga: "8x100 ..." oppure "+ 200", ", 400", "poi 4x50"
const ALTRO_LAVORO = /\s*(?:\+|,|;|\bpoi\b|\be poi\b|\be\b)\s*(?=(?:\d{1,2}x)?\d{2,4}\s*(?:m\b|mt\b|metri\b|$|[a-z(]))|\s+(?=\d{1,2}x\d{2,4}(?!\d))/iu

const distanzaBuona = (d) => d >= 25 && d <= DIST_MAX && d % 5 === 0

function leggiLavoro(testo, contesto) {
  // il tipo o lo stile possono stare davanti: "risc 400 sl", "gambe 8x50"
  const dove = testo.search(/(?<![\d'":.,\p{L}-])(?:\d{1,2}x)?\d{2,4}(?![\d'":]|[.,]\d)/iu)
  if (dove < 0) return null
  const prima = testo.slice(0, dove)
  if (prima.trim() && !primoTra([...vociTipo(), ...STILI], prima)) return null
  const m = testo.slice(dove).match(LAVORO)
  if (!m) return null
  const rip = m[1] ? Number(m[1]) : 1
  const distanza = Number(m[2])
  if (!distanzaBuona(distanza) || rip < 1 || rip > RIP_MAX) return null
  let resto = prima + ' ' + testo.slice(dove + m[0].length)
  const avvisi = []
  const mancano = [] // dati obbligatori non scritti: 'tipo', 'stile'

  const r = leggiRipartenza(resto, rip)
  resto = r.resto
  if (r.incerta) avvisi.push(`${r.ripartenza} l'ho preso come ripartenza`)
  if (r.ripartenze && r.ripartenze.length > rip) avvisi.push('Ci sono più ripartenze che ripetizioni')

  const tipo = primoTra(vociTipo(), resto)
  if (tipo) resto = senza(resto, tipo)
  else {
    const sigla = resto.match(parola('[abc][1-5]'))
    if (sigla || !contesto) mancano.push('tipo')
    if (sigla) avvisi.push(`${sigla[0].toUpperCase()} non è tra i tuoi tipi di lavoro: ho messo ${contesto || 'A2'}`)
    else if (!contesto) avvisi.push('Tipo di lavoro non scritto: ho messo A2')
  }
  const stile = primoTra(STILI, resto)
  if (stile) {
    const dopo = senza(resto, stile)
    const altro = primoTra(STILI, dopo)
    // più stili nella stessa riga: vale il primo e la frase resta intera nella nota
    if (altro && altro.nome !== stile.nome) avvisi.push(`Ci sono più stili: ho messo ${stile.nome}, il resto è nella nota`)
    else resto = dopo
  } else mancano.push('stile')
  // le abbreviazioni degli appunti si scrivono per esteso, così le capisce anche l'atleta
  const nota = ABBREVIAZIONI.reduce((s, [sigla, intera]) => s.replace(parola(sigla, 'giu'), intera), resto).replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-:;,.+/]+|[\s\-:;,+/]+$/g, '').trim()
  return {
    riga: {
      tipo_lavoro: tipo?.nome || contesto || 'A2', distanza, ripetizioni: rip, stile: stile?.nome || 'Stile libero',
      note: nota, minuti: '', ripartenza: r.ripartenza || '', ...(r.ripartenze && { ripartenze: r.ripartenze.slice(0, rip) }),
    },
    avvisi,
    mancano,
  }
}

// Quello che segue è davvero un altro lavoro? "4x50" sì; "200" da solo o "100 sciolto" sì;
// "75 piano" dopo "4x100 25 forte" no: è il resto della descrizione
function eAltroLavoro(primo, dopo) {
  if (!primo) return false
  const m = dopo.match(/^\s*(?:(\d{1,2})x)?(\d{2,4})\s*(?:metri|mt|m)?(?![\p{L}\d])(.*)$/iu)
  if (!m) return false
  if (m[1]) return true
  const dentro = (primo.riga.note.match(/\d+/g) || []).reduce((t, n) => t + Number(n), 0)
  if (dentro && dentro + Number(m[2]) === primo.riga.distanza) return false
  return !m[3].replace(/[\s)]/g, '') || !!primoTra([...vociTipo(), ...STILI], m[3])
}

// Una riga con uno o più lavori. { lavori: [{ riga, avvisi, mancano }], scarti: [testo] }
function leggiRiga(testo, contesto) {
  const pezzi = []
  let resto = testo
  // si taglia solo dove quello che c'è prima è già un lavoro (le parentesi e "+ 25 forte" nella nota restano intere)
  for (let da = 0; ;) {
    const m = resto.slice(da).match(ALTRO_LAVORO)
    if (!m) break
    const i = da + m.index
    const davanti = resto.slice(0, i)
    const aperte = (davanti.match(/\(/g) || []).length > (davanti.match(/\)/g) || []).length
    if (!aperte && eAltroLavoro(leggiLavoro(davanti, contesto), resto.slice(i + m[0].length))) {
      pezzi.push(davanti)
      resto = resto.slice(i + m[0].length)
      da = 0
    } else da = i + Math.max(1, m[0].length)
  }
  pezzi.push(resto)
  const lavori = []
  const scarti = []
  pezzi.forEach((p) => {
    const l = leggiLavoro(p, contesto)
    if (l) lavori.push(l)
    else if (p.trim()) scarti.push(p.trim())
  })
  return { lavori, scarti }
}

// ---------- tutto il testo ----------
const GIRI = /^\s*(\d{1,2})\s*(?:giri|giro|serie|x|volte)\s*(?:di|da|:)?\s*(?=\(|$|.)/i
const nuovoId = () => crypto.randomUUID()
const LISTA_DISTANZE = /^\s*\d{2,4}(?:\s*[-/]\s*\d{2,4})+(?!['":\d])/

export function leggiAllenamento(testo) {
  const righe = []      // lavori pronti per l'editor (nelle serie le ripetizioni sono di un giro)
  const avvisi = []     // { i: indice in righe, testo }
  const mancano = []    // { i, campi: ['tipo', 'stile'] }: dati obbligatori non scritti (il valore messo è solo una proposta)
  const nonCapite = []  // righe di testo rimaste fuori
  let contesto = null   // titolo sopra i lavori ("Riscaldamento:")
  let serie = null      // serie a giri aperta: { dati, quante }

  const metti = ({ lavori, scarti }, dati = null) => {
    lavori.forEach(({ riga, avvisi: a, mancano: campi }) => {
      const i = righe.push(dati ? { ...riga, serie: dati } : riga) - 1
      a.forEach((t) => avvisi.push({ i, testo: t }))
      if (campi.length) mancano.push({ i, campi })
    })
    nonCapite.push(...scarti)
    return lavori.length
  }
  const chiudi = () => {
    if (serie && !serie.quante) nonCapite.push(serie.testo)
    serie = null
  }

  for (const grezza of pulisci(testo || '').split(/\n|;|\.\s+(?=\d|\p{Lu})/u)) {
    const r = grezza.replace(/^\s*(?:[-•·*]|\d{1,2}[).](?=\s))\s*/u, '').trim()
    if (!r) { chiudi(); contesto = null; continue }
    if (/^(?:tot(?:ale)?|km)\b/i.test(r)) continue // il totale lo calcola l'app

    // titolo senza metri: vale per i lavori sotto, fino alla riga vuota
    if (!/\d{2,}/.test(r)) {
      const t = primoTra(vociTipo(), r)
      if (t && !r.replace(t.testo, '').replace(/[\s:.\-()]/g, '')) { chiudi(); contesto = t.nome; continue }
    }

    // "3 giri di 400-300-200", "3x(4x50 + 200)", "2x4x50", "3 giri:" e sotto i lavori
    const g = r.match(GIRI)
    const dopoGiri = g ? r.slice(g[0].length) : ''
    const annidata = g && (/giri|giro|serie/i.test(g[0]) || dopoGiri.startsWith('(') || /^\d{1,2}x\d/.test(dopoGiri) || !dopoGiri)
    if (annidata) {
      chiudi()
      const giri = Number(g[1])
      let dentro = dopoGiri
      let recupero = ''
      // recupero tra i giri: fuori dalla parentesi, oppure sulla riga del titolo
      const fuori = dentro.startsWith('(') ? dentro.slice(dentro.lastIndexOf(')') + 1) : dentro
      const rec = fuori.match(new RegExp(`(?:rec\\w*\\.?|riposo|pausa)\\s*(?:di|da|:)?\\s*(${TEMPO})(?:\\s*(?:tra|fra)\\s*(?:i\\s*)?giri)?`, 'i'))
      if (rec && tempoRip(rec[1])) {
        recupero = tempoRip(rec[1])
        dentro = dentro.replace(rec[0], ' ')
      }
      if (dentro.startsWith('(')) {
        const fine = dentro.lastIndexOf(')')
        // quello che segue la parentesi ("in B1 sl") vale per tutti i lavori del giro
        const coda = fine > 0 ? dentro.slice(fine + 1).trim() : ''
        dentro = (fine > 0 ? dentro.slice(1, fine) : dentro.slice(1)) + (coda ? '\u0000' + coda : '')
      }
      if (giri < 1 || giri > GIRI_MAX) { nonCapite.push(r); continue }
      const dati = { id: nuovoId(), giri, recupero, minuti: '' }
      if (!dentro.replace(/[:\s]/g, '')) { serie = { dati, quante: 0, testo: r }; continue }
      const n = metti(leggiGiro(dentro.replace(/^[:\s]+/, ''), contesto), dati)
      if (!n) serie = null
      continue
    }

    const letta = LISTA_DISTANZE.test(r) ? leggiGiro(r, contesto) : leggiRiga(r, contesto)
    if (serie && letta.lavori.length) serie.quante += metti(letta, serie.dati)
    else metti(letta)
  }
  chiudi()
  return { righe, avvisi, mancano, nonCapite }
}

// Dentro un giro: "400-300-200 sl B1" (tipo, stile e ripartenza valgono per tutti) oppure lavori separati da + o virgola
function leggiGiro(testo, contesto) {
  const [corpo, coda = ''] = testo.split('\u0000')
  const l = corpo.match(LISTA_DISTANZE)
  if (l) {
    const fine = corpo.slice(l[0].length) + ' ' + coda
    return unisci(l[0].match(/\d+/g).map((d) => leggiRiga(`${d} ${fine}`, contesto)))
  }
  const letta = leggiRiga(corpo, contesto)
  if (!coda) return letta
  // la coda completa solo quello che nei singoli lavori non è scritto
  const tipo = primoTra(vociTipo(), coda)
  const stile = primoTra(STILI, tipo ? senza(coda, tipo) : coda)
  const resto = [tipo, stile].filter(Boolean).reduce((s, x) => s.replace(x.testo, ' '), coda).trim()
  const pezzi = letta.lavori.map((x) => ({
    riga: {
      ...x.riga,
      ...(tipo && x.avvisi.some((a) => a.startsWith('Tipo')) && { tipo_lavoro: tipo.nome }),
      ...(stile && x.riga.stile === 'Stile libero' && { stile: stile.nome }),
      note: [x.riga.note, resto].filter(Boolean).join(' · '),
    },
    avvisi: x.avvisi.filter((a) => !(tipo && a.startsWith('Tipo'))),
    mancano: x.mancano.filter((c) => !(c === 'tipo' ? tipo : stile)),
  }))
  return { lavori: pezzi, scarti: letta.scarti }
}
const unisci = (lista) => ({ lavori: lista.flatMap((x) => x.lavori), scarti: lista.flatMap((x) => x.scarti) })

