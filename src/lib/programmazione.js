// Allenamenti programmati: il coach li scrive quando vuole e decide da quando atleti e genitori li vedono.
// Nella banca dati c'è solo il momento (allenamenti_squadra.visibile_dal; vuoto = subito) e a nasconderli
// è la banca dati stessa (migrazione 72). Coach e admin li vedono sempre. Le ore sono quelle del telefono.

export const SUBITO = { modo: 'subito' }
export const ORA_PRIMA = '18:00'  // la sera prima
export const ORA_STESSO = '06:00' // il giorno stesso

const due = (n) => String(n).padStart(2, '0')
const giornoDi = (d) => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`
const oraDi = (d) => `${due(d.getHours())}:${due(d.getMinutes())}`
const giornoPrima = (giorno) => {
  const d = new Date(giorno + 'T12:00:00')
  d.setDate(d.getDate() - 1)
  return giornoDi(d)
}

// Dal momento salvato alla scelta mostrata al coach, per l'allenamento del giorno "giorno"
export function sceltaDa(visibileDal, giorno) {
  if (!visibileDal) return SUBITO
  const d = new Date(visibileDal)
  const data = giornoDi(d)
  const ora = oraDi(d)
  if (data === giorno) return { modo: 'stesso', ora }
  if (data === giornoPrima(giorno)) return { modo: 'prima', ora }
  return { modo: 'data', data, ora }
}

// Una scelta è completa? (senza ora o data non si salva: se no l'allenamento si vedrebbe subito)
export const sceltaCompleta = (s) => s.modo === 'subito' || (!!s.ora && (s.modo !== 'data' || !!s.data))

// Dalla scelta al momento da salvare. "La sera prima" e "il giorno stesso" seguono il giorno dell'allenamento
// (quindi copiando su più giorni ognuno ha il suo); una data scelta a mano vale uguale per tutti.
export function momentoDa(scelta, giorno) {
  if (scelta.modo === 'subito' || !sceltaCompleta(scelta)) return null
  const data = scelta.modo === 'data' ? scelta.data : scelta.modo === 'prima' ? giornoPrima(giorno) : giorno
  return new Date(`${data}T${scelta.ora}:00`).toISOString()
}

const nelFuturo = (momento, adesso = new Date()) => !!momento && new Date(momento) > adesso

// Pubblicato alla squadra ma atleti e genitori non lo vedono ancora
export const programmato = (piano, adesso) =>
  !!piano?.pubblicato && piano.visibilita !== 'coach' && nelFuturo(piano.visibile_dal, adesso)

// 'domenica 13 dicembre alle 18:00'
export function quandoTesto(momento) {
  const d = new Date(momento)
  return `${d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })} alle ${oraDi(d)}`
}

// L'etichetta dello stato di un allenamento nella parte del coach
export const statoPiano = (piano, adesso) =>
  !piano.pubblicato ? 'Bozza' : piano.visibilita === 'coach' ? 'Solo coach' : programmato(piano, adesso) ? 'Programmato' : 'Pubblicato'

// L'orario fisso della squadra è una scelta che segue il giorno dell'allenamento, con un'ora scritta bene
export const orarioValido = (o) => ['stesso', 'prima'].includes(o?.modo) && /^([01]\d|2[0-3]):[0-5]\d$/.test(o.ora || '')
// 'il giorno stesso alle 14:30'
export const orarioTesto = (o) => `${o.modo === 'prima' ? 'la sera prima' : 'il giorno stesso'} alle ${o.ora}`

// Spostando l'allenamento a un altro giorno, la programmazione non ancora scattata lo segue.
// Restituisce il nuovo momento, oppure undefined se non c'è niente da cambiare.
export function momentoSpostato(piano, nuovoGiorno, adesso) {
  if (!nelFuturo(piano.visibile_dal, adesso)) return undefined
  const scelta = sceltaDa(piano.visibile_dal, piano.data)
  return scelta.modo === 'data' ? undefined : momentoDa(scelta, nuovoGiorno)
}
