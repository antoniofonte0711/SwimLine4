// Calcolatrice dei tempi: una calcolatrice normale (+ − × ÷ = %) dove i numeri sono tempi.
// Scrivi 69 e vedi 1'09"00; 30,5 + 30,8 + 30,8 + 31 = 2'03"10.
// Dopo × e ÷ il numero è una quantità, non un tempo: 30"50 × 4 = 2'02"00.
// Solo logica, niente schermo: il disegno sta in components/Calcolatrice.jsx.
import { secondiInTempo } from './tempo'

export const INIZIO = { pezzi: [], testo: '', fisso: null, risultato: null, espressione: '', errore: false }

const OPERAZIONI = ['+', '−', '×', '÷']
const arrotonda = (x) => Math.round(x * 1000) / 1000

// Tempo come in tutta l'app (59"20, 1'20"00); sotto zero con il meno davanti
export function tempoTesto(sec) {
  const c = Math.round(sec * 100) / 100
  return (c < 0 ? '−' : '') + secondiInTempo(Math.abs(c))
}
// Quantità all'italiana: 4 · 2,5 · 0,9
export const numeroTesto = (n) => arrotonda(n).toLocaleString('it-IT', { maximumFractionDigits: 3 })
// lo zero si scrive solo "0": 0"00 confonde (sembra che le virgolette vadano scritte)
export const valoreTesto = (v) => (v.tipo === 'numero' || Math.round(v.n * 100) === 0 ? numeroTesto(v.n) : tempoTesto(v.n))

// Mentre scrivi i decimali si vede la virgola che hai premuto (30,5 · 1'05,3); il tempo con le virgolette arriva col segno o con =
function scrittoTesto(testo) {
  if (!testo.includes(',')) return valoreTesto({ n: valoreScritto(testo), tipo: 'tempo' })
  if (!testo.includes('′')) return testo
  const [m, s] = testo.split('′')
  const [interi, decimali] = s.split(',')
  return `${Number(m || 0)}'${(interi || '0').padStart(2, '0')},${decimali}`
}

// Il numero che si sta scrivendo: "69" = 69 secondi, "1′9" = 1 minuto e 9 secondi, "30,5" = 30"50
export function valoreScritto(testo) {
  if (!testo) return 0
  const [m, s] = testo.includes('′') ? testo.split('′') : ['0', testo]
  return arrotonda(Number(m || 0) * 60 + Number((s || '0').replace(',', '.') || 0))
}

const ultimaOperazione = (pezzi) => [...pezzi].reverse().find((p) => typeof p === 'string')
// Il numero che si scrive dopo × o ÷ è una quantità (per quante volte, diviso quanto)
const tipoDopo = (pezzi) => (typeof pezzi[pezzi.length - 1] === 'string' && ['×', '÷'].includes(pezzi[pezzi.length - 1]) ? 'numero' : 'tempo')
// ...ma dopo ÷ si può scrivere un tempo con il tasto dei minuti: 2'00 ÷ 0'30 = 4 (quante volte ci sta)
const tipoScritto = (testo, pezzi) => (testo.includes('′') ? 'tempo' : tipoDopo(pezzi))

// Conto con le precedenze, come le calcolatrici dei telefoni: prima × e ÷, poi + e −
export function calcola(pezzi) {
  const lista = [...pezzi]
  if (typeof lista[lista.length - 1] === 'string') lista.pop()
  if (!lista.length) return null
  // prima × e ÷
  const termini = [lista[0]]
  const segni = []
  for (let i = 1; i < lista.length; i += 2) {
    const op = lista[i]
    const b = lista[i + 1]
    if (op === '×' || op === '÷') {
      const a = termini.pop()
      if (op === '÷' && b.n === 0) return { errore: true }
      const n = op === '×' ? a.n * b.n : a.n / b.n
      // tempo ÷ tempo = quante volte ci sta (una quantità); altrimenti resta un tempo se uno dei due lo era
      const tipo = op === '÷' && a.tipo === 'tempo' && b.tipo === 'tempo' ? 'numero' : a.tipo === 'tempo' || b.tipo === 'tempo' ? 'tempo' : 'numero'
      termini.push({ n, tipo })
    } else {
      segni.push(op)
      termini.push(b)
    }
  }
  // poi + e −
  let tot = termini[0].n
  let tipo = termini[0].tipo
  segni.forEach((op, k) => {
    const b = termini[k + 1]
    tot = op === '+' ? tot + b.n : tot - b.n
    if (b.tipo === 'tempo') tipo = 'tempo'
  })
  return { n: arrotonda(tot), tipo }
}

export const espressioneTesto = (pezzi) => pezzi.map((p) => (typeof p === 'string' ? p : valoreTesto(p))).join(' ')

// Un tasto premuto: restituisce la calcolatrice dopo il tasto.
// Tasti: '0'-'9', ',', '′' (minuti), '+', '−', '×', '÷', '=', '%', '⌫', 'AC'
export function premi(s, tasto) {
  if (tasto === 'AC') return INIZIO
  // dopo un errore (diviso zero) si riparte
  if (s.errore) s = INIZIO

  if (/^\d$/.test(tasto) || tasto === ',' || tasto === '′') {
    // dopo "=" o dopo una percentuale, un numero nuovo riparte da capo
    let base = s
    if (s.risultato && !s.pezzi.length) base = { ...INIZIO }
    if (base.fisso) base = { ...base, fisso: null, testo: '' }
    const x = base.testo
    const tipo = tipoScritto(x, base.pezzi)
    const dopoDiviso = base.pezzi[base.pezzi.length - 1] === '÷'
    let testo = x
    if (tasto === ',') testo = x.includes(',') ? x : (x || '0') + ','
    else if (tasto === '′') testo = (tipo === 'numero' && !dopoDiviso) || !/^\d{0,3}$/.test(x) ? x : (x || '0') + '′'
    else {
      const decimali = x.includes(',') ? x.split(',')[1].length : -1
      const cifre = x.replace(/\D/g, '').length
      if (decimali >= (tipo === 'numero' ? 3 : 2) || cifre >= 9) return s
      if (x.includes('′') && !x.includes(',') && x.split('′')[1].length >= 2) return s // dopo i minuti al massimo 2 cifre di secondi
      testo = x === '0' ? tasto : x + tasto
    }
    return { ...base, testo, risultato: null, espressione: base.risultato && !s.pezzi.length ? '' : base.espressione }
  }

  if (tasto === '⌫') {
    if (s.testo) return { ...s, testo: s.testo.slice(0, -1) }
    if (s.fisso) return { ...s, fisso: null }
    return s
  }

  // il numero in corso (scritto o fissato con %) entra nel conto
  const corrente = s.fisso || (s.testo ? { n: valoreScritto(s.testo), tipo: tipoScritto(s.testo, s.pezzi) } : null)

  if (tasto === '%') {
    if (!corrente) return s
    const op = ultimaOperazione(s.pezzi)
    // 1'00 + 10 % = 1'06 (il 10 % di quello prima); 1'00 × 90 % = 54" (90 % = 0,9)
    const fisso = (op === '+' || op === '−') && s.pezzi.length
      ? { n: arrotonda(((calcola(s.pezzi.slice(0, -1)) || { n: 0 }).n * corrente.n) / 100), tipo: 'tempo' }
      : { n: corrente.n / 100, tipo: 'numero' }
    return { ...s, fisso, testo: '' }
  }

  if (OPERAZIONI.includes(tasto)) {
    if (corrente) return { ...s, pezzi: [...s.pezzi, corrente, tasto], testo: '', fisso: null, risultato: null }
    if (typeof s.pezzi[s.pezzi.length - 1] === 'string') return { ...s, pezzi: [...s.pezzi.slice(0, -1), tasto] } // cambia idea sul segno
    if (s.risultato) return { ...s, pezzi: [s.risultato, tasto], risultato: null }
    return { ...s, pezzi: [{ n: 0, tipo: 'tempo' }, tasto] }
  }

  if (tasto === '=') {
    const pezzi = corrente ? [...s.pezzi, corrente] : s.pezzi.slice(0, typeof s.pezzi[s.pezzi.length - 1] === 'string' ? -1 : undefined)
    if (pezzi.length < 3) return corrente ? { ...s, risultato: corrente, testo: '', fisso: null, pezzi: [] } : s
    const r = calcola(pezzi)
    if (r?.errore) return { ...INIZIO, errore: true, espressione: espressioneTesto(pezzi) }
    return { pezzi: [], testo: '', fisso: null, risultato: r, espressione: espressioneTesto(pezzi), errore: false }
  }
  return s
}

// Cosa mostra lo schermo grande e la riga grigia sopra
export function schermo(s) {
  if (s.errore) return { grande: 'Errore', sopra: s.espressione }
  const grande = s.testo
    ? (tipoScritto(s.testo, s.pezzi) === 'numero' ? s.testo : scrittoTesto(s.testo))
    : s.fisso ? valoreTesto(s.fisso)
    : s.risultato ? valoreTesto(s.risultato)
    : s.pezzi.length ? valoreTesto(s.pezzi[s.pezzi.length - 2])
    : '0'
  const sopra = s.pezzi.length ? espressioneTesto(s.pezzi) : s.risultato ? s.espressione : ''
  // il segno da accendere: quello appena premuto, finché non scrivi il numero dopo
  const acceso = !s.testo && !s.fisso && typeof s.pezzi[s.pezzi.length - 1] === 'string' ? s.pezzi[s.pezzi.length - 1] : null
  return { grande, sopra, acceso }
}
