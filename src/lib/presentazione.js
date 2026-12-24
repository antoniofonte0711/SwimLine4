import { festivo } from '../../supabase/functions/call/orari'

// Dati della pagina di presentazione (src/pages/Presentazione.jsx) e della prenotazione della call.
// Tutto ciò che Antonio deve ancora decidere sta QUI: prezzi, limiti dei piani, orari.

// true = sulle schermate compare l'avviso "Bozza"
export const BOZZA = false

// Prezzi (Base 25, Intermedio 49, Avanzato su richiesta) e contenuto dei piani decisi da Antonio il 23/12/2026.
// I limiti sono solo mostrati: l'app non li applica ancora.
export const PIANI = [
  { id: 'free', nome: 'Free', perChi: 'Per provare la tua squadra', prezzo: '0 €', squadre: '1', atleti: '15', storico: '30 giorni', foto: '1 a settimana', grafici: '—' },
  { id: 'base', nome: 'Base', perChi: 'Per una squadra', prezzo: '25 €', periodo: 'all\'anno', squadre: '1', atleti: '25', storico: 'Stagione', foto: '3 a settimana', grafici: 'Ultimi 30 giorni' },
  { id: 'intermedio', nome: 'Intermedio', perChi: 'Per chi segue più squadre', prezzo: '49 €', periodo: 'all\'anno', squadre: '3', atleti: '25 a squadra', storico: 'Tutto', foto: 'Illimitate', grafici: 'Stagione e carriera' },
  { id: 'avanzato', nome: 'Avanzato', perChi: 'Per la società: tutto illimitato', prezzo: null, squadre: 'Illimitate', atleti: 'Illimitati', storico: 'Illimitato', foto: 'Illimitate', grafici: 'Stagione e carriera', tutto: true },
]

// Pagamento online senza passare da Antonio: i Payment Link di Stripe (https://buy.stripe.com/...), uno per prodotto.
// Vuoto = il pulsante del piano porta alla call, come prima. I link di prova di Stripe cominciano con /test_.
// Base e Intermedio: prezzo ricorrente ogni anno.
// PROVA_PAGAMENTI: chiesto da Antonio il 25/12 per vedere i pulsanti online, poi si tolgono.
// Con true i link sono quelli di prova (nessun soldo vero). Per toglierli: false e link vuoti.
export const PROVA_PAGAMENTI = true

export const PAGAMENTI = { base: 'https://buy.stripe.com/test_00w5kD8ElcqzaX00YifUQ05', intermedio: 'https://buy.stripe.com/test_14AaEX1bTcqz9SW9uOfUQ06' }

// Consulenza a ore, venduta a parte dai piani: 40 € la prima ora, 30 € ognuna delle successive (Antonio, 24/12/2026: 1 ora 40, 2 ore 70).
// Un Payment Link per riga, con prezzo pagato una volta sola. Compaiono solo le righe che hanno il link.
export const CONSULENZA = [
  { ore: 1, prezzo: 40, link: 'https://buy.stripe.com/test_dRmbJ1cUBbmvd586iCfUQ00' },
  { ore: 2, prezzo: 70, link: 'https://buy.stripe.com/test_dRm9AT1bT1LV3uy5eyfUQ01' },
  { ore: 3, prezzo: 100, link: 'https://buy.stripe.com/test_aFacN54o51LV5CGbCWfUQ02' },
]

// Più call da 1 ora nella stessa settimana
export const PIU_CALL = [
  { call: 2, prezzo: 70, link: 'https://buy.stripe.com/test_dRm9AT1bT1LV3uy5eyfUQ01' },
  { call: 3, prezzo: 100, link: 'https://buy.stripe.com/test_aFacN54o51LV5CGbCWfUQ02' },
  { call: 4, prezzo: 130, link: 'https://buy.stripe.com/test_7sYcN59IpeyHghkfTcfUQ03' },
]

// Cosa fa l'app. Il numero è il primo piano che comprende la funzione: 0 Free, 1 Base, 2 Intermedio, 3 Avanzato
export const FUNZIONI = [
  ['Allenamenti', [
    ['Allenamento del giorno con km e difficoltà', 0],
    ['Calendario di allenamenti e gare', 0],
    ['Presenze (nel Free ultimi 30 giorni)', 0],
    ['Modalità in vasca: un lavoro alla volta', 0],
    ['Carico e scarico nel calendario', 1],
    ['Scrivi l\'allenamento incollando il testo', 1],
    ['Collega il calendario Apple o Google', 1],
    ['Detta l\'allenamento a voce', 2],
    ['Tipi di lavoro su misura della squadra', 3],
    ['Cronometro del coach', 0],
  ]],
  ['Tempi e progressi', [
    ['Tempi dentro l\'allenamento del giorno', 0],
    ['Ultimo record di ogni atleta', 0],
    ['Lavori nuotati fuori programma', 1],
    ['Passaggi e storico di tempi e record', 2],
    ['Previsioni dei tempi', 2],
    ['Caricare e salvare video', 2],
    ['Analisi video (in prova)', 3],
  ]],
  ['Gare', [
    ['Riscaldamenti di gara (nel Free 3)', 0],
    ['Segnare le tue gare e i risultati a mano', 0],
    ['Condividi i risultati', 0],
    ['Gare inserite in automatico e iscritti', 1],
    ['Risultati automatici (FIN Lombardia e UISP)', 2],
  ]],
  ['Squadra e famiglie', [
    ['Punti e premi', 0],
    ['"Com\'è andata?": fatica, sonno e dolori', 0],
    ['Notifiche', 1],
    ['Accesso per i genitori', 1],
    ['Certificati medici e tesserini con scadenze', 2],
    ['Riassunto della settimana e della stagione', 2],
    ['Condividi il riassunto', 2],
  ]],
]

// Indirizzo della funzione supabase/functions/call. Vuoto = modulo dimostrativo, non invia nulla.
export const URL_CALL = 'https://zhzgajmjoxcqvtjxzqkz.supabase.co/functions/v1/call'

// Orari scelti da Antonio il 23/12/2026. Gli impegni del suo calendario chiudono quelli occupati.
export const ORARI = {
  fasce: { Mattina: [9, 10, 11, 12], Pomeriggio: [13, 14, 15, 16, 17], Sera: [18, 19, 20] },
  giorniChiusi: [0], // 0 = domenica
  giorniAvanti: 63,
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
    .filter((g) => !festivo(g))
    .filter((g) => oreDelGiorno(orari).some((h) => oraLibera(g, h, roma, orari)))
}

export const dataItaliana = (giorno, opzioni) => new Date(Date.parse(giorno)).toLocaleDateString('it-IT', { timeZone: 'UTC', ...opzioni })
