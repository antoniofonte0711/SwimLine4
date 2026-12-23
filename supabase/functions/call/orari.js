// Regole degli orari della call, senza rete: le usa la funzione (index.ts) e sono provate in orari.test.js.
export const ORE = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]
export const DURATA_MIN = 30
export const FESTIVI = ['2026-12-25', '2026-12-26', '2027-01-01', '2027-01-06']
export const GIORNI_AVANTI = 28
export const PREAVVISO_ORE = 2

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
export function impegni(eventi) {
  return eventi
    .filter((e) => e.status !== 'cancelled' && e.transparency !== 'transparent')
    .filter((e) => !e.attendees?.some((a) => a.self && a.responseStatus === 'declined'))
    .map((e) => [
      e.start.dateTime ? Date.parse(e.start.dateTime) : istante(e.start.date, 0),
      e.end.dateTime ? Date.parse(e.end.dateTime) : istante(e.end.date, 0), // la data di fine è esclusa
    ])
}

export function occupato(giorno, ora, lista) {
  const inizio = istante(giorno, ora)
  const fine = inizio + DURATA_MIN * 60000
  return lista.some(([da, a]) => da < fine && a > inizio)
}

export function giorniAperti(adesso = Date.now()) {
  const oggi = new Date(adesso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' })
  return Array.from({ length: GIORNI_AVANTI }, (_, i) => new Date(Date.parse(oggi) + i * 864e5))
    .filter((d) => d.getUTCDay() !== 0)
    .map((d) => d.toISOString().slice(0, 10))
    .filter((g) => !FESTIVI.includes(g))
}

export const prenotabile = (giorno, ora, adesso = Date.now()) =>
  ORE.includes(ora) && giorniAperti(adesso).includes(giorno) && istante(giorno, ora) >= adesso + PREAVVISO_ORE * 36e5

// ["2027-01-14|10", …]: solo quali orari sono chiusi, mai cosa c'è in calendario
export const chiusi = (eventi, adesso = Date.now()) => {
  const lista = impegni(eventi)
  return giorniAperti(adesso).flatMap((g) => ORE.filter((h) => occupato(g, h, lista)).map((h) => `${g}|${h}`))
}
