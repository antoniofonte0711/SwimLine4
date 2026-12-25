// Regole degli orari della call, senza rete: le usa la funzione (index.ts) e sono provate in orari.test.js.
export const ORE = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]
export const DURATA_MIN = 30
export const GIORNI_AVANTI = 63 // circa due mesi
export const PREAVVISO_ORE = 2

// Festività nazionali: sempre chiuse, ogni anno (il 4 ottobre dal 2026, legge 151/2025)
const FISSE = ['01-01', '01-06', '04-25', '05-01', '06-02', '08-15', '10-04', '11-01', '12-08', '12-25', '12-26']

export function pasqua(anno) {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114
  return Date.UTC(anno, Math.floor(n / 31) - 1, (n % 31) + 1)
}

// giorno: "AAAA-MM-GG". Comprese Pasqua e il lunedì dell'Angelo
export function festivo(giorno) {
  const p = pasqua(Number(giorno.slice(0, 4)))
  return FISSE.includes(giorno.slice(5)) || [p, p + 864e5].includes(Date.parse(giorno))
}

// Istante vero di un'ora italiana (tiene conto dell'ora legale)
export function istante(giorno, ora) {
  const come = Date.parse(`${giorno}T${String(ora).padStart(2, '0')}:00:00Z`)
  const parti = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(come)).map((p) => [p.type, p.value]))
  const scarto = Date.UTC(+parti.year, +parti.month - 1, +parti.day, +parti.hour, +parti.minute) - come
  return come - scarto
}

// Gli impegni che chiudono un orario: non quelli annullati, segnati "Disponibile" o rifiutati da me
export function impegni(eventi, adesso = Date.now()) {
  return eventi
    // un orario tenuto in attesa del pagamento si libera da solo quando scade
    .filter((e) => !e.attesa || e.attesa > adesso)
    .filter((e) => e.status !== 'cancelled' && e.transparency !== 'transparent')
    .filter((e) => !e.attendees?.some((a) => a.self && a.responseStatus === 'declined'))
    .map((e) => [
      e.start.dateTime ? Date.parse(e.start.dateTime) : istante(e.start.date, 0),
      e.end.dateTime ? Date.parse(e.end.dateTime) : istante(e.end.date, 0), // la data di fine è esclusa
    ])
}

// Orari aperti a mano anche se il calendario è occupato (chiesti da Antonio). Una call già prenotata li chiude lo stesso.
export const APERTI = ['2027-01-14|14', '2027-01-15|14', '2027-01-16|14']

export const chiuso = (giorno, ora, eventi, minuti = DURATA_MIN, adesso = Date.now()) =>
  occupato(giorno, ora, impegni(APERTI.includes(`${giorno}|${ora}`) ? eventi.filter((e) => e.email) : eventi, adesso), minuti)

export function occupato(giorno, ora, lista, minuti = DURATA_MIN) {
  const inizio = istante(giorno, ora)
  const fine = inizio + minuti * 60000
  return lista.some(([da, a]) => da < fine && a > inizio)
}

// Tutti i giorni prenotabili in teoria, festivi compresi (le domeniche no)
function finestra(adesso) {
  const oggi = new Date(adesso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' })
  return Array.from({ length: GIORNI_AVANTI }, (_, i) => new Date(Date.parse(oggi) + i * 864e5))
    .filter((d) => d.getUTCDay() !== 0)
    .map((d) => d.toISOString().slice(0, 10))
}

export const giorniAperti = (adesso = Date.now()) => finestra(adesso).filter((g) => !festivo(g))

export const prenotabile = (giorno, ora, adesso = Date.now()) =>
  ORE.includes(ora) && giorniAperti(adesso).includes(giorno) && istante(giorno, ora) >= adesso + PREAVVISO_ORE * 36e5

// ["2027-01-14|10", …]: solo quali orari sono chiusi, mai cosa c'è in calendario
// i festivi escono chiusi anche verso l'app, qualunque elenco abbia
export const chiusi = (eventi, adesso = Date.now()) =>
  finestra(adesso).flatMap((g) => ORE.filter((h) => festivo(g) || chiuso(g, h, eventi, DURATA_MIN, adesso)).map((h) => `${g}|${h}`))
