// Dati della pagina di presentazione (src/pages/Presentazione.jsx) e della prenotazione della call.
// Tutto ciò che Antonio deve ancora decidere sta QUI: prezzi, limiti dei piani, orari.

// true = in cima alla pagina compare l'avviso "Bozza" e la prenotazione non viene mandata a nessuno
export const BOZZA = true

// prezzo: null = ancora da decidere (la pagina lo dice)
export const PIANI = [
  { id: 'free', nome: 'Free', perChi: 'Per provare SwimLine4 con un piccolo gruppo.', prezzo: '0 €', squadre: '1 squadra', atleti: 'fino a 8 atleti', storico: 'ultimi 30 giorni' },
  { id: 'base', nome: 'Base', perChi: 'Per una squadra che vuole l\'essenziale.', prezzo: null, squadre: '1 squadra', atleti: 'fino a 20 atleti', storico: 'stagione in corso' },
  { id: 'intermedio', nome: 'Intermedio', perChi: 'Per il coach che segue più gruppi.', prezzo: null, squadre: 'fino a 3 squadre', atleti: 'fino a 60 atleti', storico: 'tutte le stagioni' },
  { id: 'avanzato', nome: 'Avanzato', perChi: 'Per la società che vuole tutto, senza limiti.', prezzo: null, squadre: 'squadre senza limiti', atleti: 'atleti senza limiti', storico: 'tutte le stagioni', tutto: true },
]

// Funzioni che esistono già nell'app; i quattro valori seguono l'ordine di PIANI
export const FUNZIONI = [
  ['Allenamenti e presenze', [true, true, true, true]],
  ['Tempi e record degli atleti', [true, true, true, true]],
  ['Accesso per i genitori', [false, true, true, true]],
  ['Gare FIN Lombardia con tempi automatici', [false, false, true, true]],
  ['Cronometro del coach', [false, false, true, true]],
  ['Allenamento dalla foto del foglio', [false, false, true, true]],
  ['Riassunto della settimana e della stagione', [false, false, false, true]],
  ['Previsioni dei tempi', [false, false, false, true]],
  ['Fatica, sonno e dolori degli atleti', [false, false, false, true]],
]

// Indirizzo della funzione supabase/functions/call. Vuoto = modulo dimostrativo, non invia nulla.
export const URL_CALL = ''

// Orari scelti da Antonio il 23/12/2026. Gli impegni del suo calendario chiudono quelli occupati.
export const ORARI = {
  fasce: { Mattina: [9, 10, 11, 12], Pomeriggio: [13, 14, 15, 16, 17], Sera: [18, 19, 20] },
  giorniChiusi: [0], // 0 = domenica
  festivi: ['2026-12-25', '2026-12-26', '2027-01-01', '2027-01-06'],
  giorniAvanti: 28,
  preavvisoOre: 2,
}

// ---------- Giorni e ore in ora italiana ----------
// "Orologio di Roma" scritto come se fosse UTC: basta per confrontare giorni e ore da qualunque fuso.
const ORA = 36e5
const GIORNO = 24 * ORA

export function adessoRoma(adesso = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(adesso).map((x) => [x.type, x.value]))
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute)
}

export const oreDelGiorno = (orari = ORARI) => Object.values(orari.fasce).flat()

export function oraLibera(giorno, ora, roma, orari = ORARI) {
  return Date.parse(giorno) + ora * ORA >= roma + orari.preavvisoOre * ORA
}

// Giorni prenotabili (AAAA-MM-GG): salta quelli chiusi, i festivi e oggi se non resta nessun orario
export function giorniPrenotabili(roma, orari = ORARI) {
  const oggi = Math.floor(roma / GIORNO) * GIORNO
  return Array.from({ length: orari.giorniAvanti }, (_, i) => oggi + i * GIORNO)
    .filter((t) => !orari.giorniChiusi.includes(new Date(t).getUTCDay()))
    .map((t) => new Date(t).toISOString().slice(0, 10))
    .filter((g) => !orari.festivi.includes(g))
    .filter((g) => oreDelGiorno(orari).some((h) => oraLibera(g, h, roma, orari)))
}

export const dataItaliana = (giorno, opzioni) => new Date(Date.parse(giorno)).toLocaleDateString('it-IT', { timeZone: 'UTC', ...opzioni })
