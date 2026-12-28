import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { useAuth } from '../context/AuthContext'
import { dataLocale } from './lavori'
import { stagione } from './previsioni'

// Interruttori del Pannello di controllo (admin). Valori salvati nel database:
// impostazioni_app (per tutta l'app) e impostazioni_squadra (per ogni squadra).
// Chi manca nel database vale il suo "base".

export const FUNZIONI_APP = [
  ['push', 'Notifiche sul telefono', true],
  ['orgoglio', 'Vista Orgoglio genitori', true],
  ['punti', 'Punti e premi', true],
  ['difficolta', 'Difficoltà automatica', true],
  ['scuro', 'Tema scuro', true],
  ['vasca', 'Modalità In vasca', true],
  ['video', 'Video (si vede, ma non è ancora in funzione)', true],
  ['archivio', 'Archivio gare', false],
]

export const NOTIFICHE_APP = [
  ['allenamento', 'Allenamento nuovo (agli atleti)', true],
  ['assenza', 'Assenza del figlio (al genitore)', true],
  ['record', 'Nuovo record personale', true],
  ['gare', 'Gara nuova, cambiata o cancellata', true],
  ['genitori', 'Richieste dei genitori', true],
  ['incoraggiamenti', 'Cuori e Bravo', true],
  ['squadra', 'Richieste di entrare in squadra (al coach) e risposte', true],
  ['tempi', 'Tempi inseriti dal coach (all\'atleta)', true],
  ['fuori_piano', 'Allenamenti fuori piano (al coach, senza suono)', true],
  ['segnalazioni', 'Segnalazioni dei problemi (all\'admin)', true],
  ['email', '"Controlla la tua email" per la password dimenticata', true],
]

export const PERMESSI_SQUADRA = [
  ['Il coach può', 'Cosa vede e fa il coach di questa squadra.', [
    ['c_pubblica', 'Pubblicare allenamenti', true], ['c_sposta', 'Spostare un allenamento', true],
    ['c_condividi', 'Condividere l’allenamento', true], ['c_presenze', 'Presenze', true],
    ['c_gare', 'Assegnare le gare', true], ['c_pagina_gare', 'Pagina Gare', true],
    ['c_persone', 'Aggiungere e togliere persone', true], ['c_squadra', 'Pagina Atleti', true],
    ['c_riepilogo', 'La settimana (riepilogo)', true], ['c_calendario', 'Calendario', true],
    ['c_progressi', 'Progressi', true], ['c_previsioni', 'Previsioni', true], ['c_record', 'Record', true],
    ['c_punti', 'Punti e premi', true], ['c_lavori', 'Tipi di lavoro', true],
    ['c_calcolatrice', 'Calcolatrice dei tempi e orologio da vasca', true],
    ['c_difficolta', 'Difficoltà automatica (la vede tutta la squadra)', true],
    // spento ovunque: lo accende solo l'admin, squadra per squadra
    ['c_analisi_video', 'Analisi video (in prova)', false]]],
  ['L’atleta può', 'Cosa vede e fa un atleta della squadra.', [
    ['a_allenamento', 'Vedere l’allenamento del coach', true], ['a_difficolta', 'Vedere la difficoltà', true],
    ['a_condividi', 'Condividere allenamento e gare', true], ['a_vasca', 'Modalità In vasca', true],
    ['a_tempi', 'Registrare i propri tempi', true], ['a_fuori_piano', 'Proporre lavori fuori piano', true],
    // dati sulla salute: spento ovunque, lo accende solo l'admin squadra per squadra (migrazione 86)
    ['a_benessere', '«Com’è andata?»: fatica, sonno e dolori (con consenso)', false],
    ['a_recap', 'Riepilogo del giorno e della settimana in Oggi', true],
    ['a_gare_oggi', 'Gare del giorno in Oggi', true], ['a_riscaldamento', 'Riscaldamento di gara', true],
    ['a_pagina_gare', 'Pagina Gare', true], ['a_gare', 'Inserire le proprie gare', true],
    ['a_progressi', 'I miei tempi (grafici)', true], ['a_record', 'Record della squadra', true],
    ['a_riepilogo', 'La settimana', true], ['a_calendario', 'Calendario', true],
    ['a_squadra', 'Pagina Compagni', true], ['a_compagni', 'Gare dei compagni', true],
    ['a_punti', 'Punti e premi', true], ['a_calcolatrice', 'Calcolatrice dei tempi e orologio da vasca', true]]],
  ['Il genitore può', 'Solo sui figli che lo hanno approvato.', [
    ['g_allenamento', 'Vedere gli allenamenti del figlio', false],
    ['g_recap', 'Presenza e gare del giorno in Oggi', true], ['g_orgoglio', 'Progressi del figlio in Oggi', true],
    ['g_cuori', 'Mandare cuori e Bravo', true], ['g_avvisi', 'Ricevere avvisi di record e gare', true],
    ['g_riepilogo', 'Pagina Presenze', true], ['g_pagina_gare', 'Pagina Gare', true],
    ['g_condividi', 'Condividere le gare', true], ['g_progressi', 'Progressi', true],
    ['g_record', 'Record', true], ['g_calendario', 'Calendario', true],
    ['g_squadra', 'Pagina Compagni', true], ['g_calcolatrice', 'Calcolatrice dei tempi e orologio da vasca', true]]],
  ['Permessi speciali', 'Blocchi per tutta la squadra.', [
    ['s_iscrizioni', 'Blocca nuove iscrizioni', false], ['s_genitori', 'Blocca nuovi collegamenti genitori', false],
    ['s_sola', 'Sola lettura (stagione chiusa)', false]]],
  // li spegne il piano della squadra (funzioni_dei_piani, migrazione 102). Accesi per le squadre nate prima dei piani
  ['Compreso nel piano', 'Cambiano da soli quando la squadra cambia piano.', [
    ['p_notifiche', 'Notifiche sul telefono', true], ['p_genitori', 'Accesso per i genitori', true],
    ['p_periodi', 'Carico e scarico nel calendario', true], ['p_incolla', 'Allenamento incollando il testo', true],
    ['p_voce', 'Allenamento dettato a voce', true], ['p_calendario', 'Calendario Apple o Google', true],
    ['p_gare_auto', 'Gare inserite in automatico', true], ['p_risultati', 'Risultati automatici FIN e UISP', true],
    ['p_riscaldamenti', 'Riscaldamenti di gara senza limite (spento: 3)', true],
    ['p_certificati', 'Certificati medici e tesserini', true], ['p_video', 'Caricare i video', true],
    ['p_foto', 'Foto del foglio, 3 a settimana (spento: 1)', true], ['p_foto_tutte', 'Foto del foglio senza limite', true],
    ['p_storico', 'Storico della stagione (spento: 30 giorni)', true], ['p_storico_tutto', 'Storico e grafici di sempre', true]]],
]

const base = Object.fromEntries([
  ...FUNZIONI_APP, ...NOTIFICHE_APP.map(([k, n, v]) => ['n_' + k, n, v]),
  ...PERMESSI_SQUADRA.flatMap(([, , voci]) => voci),
].map(([k, , v]) => [k, v]))

// Con la stagione chiusa nessuno inserisce o cambia dati
const SCRITTURA = ['c_pubblica', 'c_presenze', 'c_gare', 'c_persone', 'c_punti', 'c_sposta', 'a_tempi', 'a_gare', 'a_fuori_piano']

// Spenti finché qualcuno non li accende: il coach (o l'admin) mette true, l'admin li blocca con false
export const DA_ACCENDERE = ['g_allenamento']
export const sceltaCoach = (coach, k) => (DA_ACCENDERE.includes(k) ? coach?.[k] === true : coach?.[k] !== false)

// valori: { funzioni: {...}, notifiche: {...}, squadra: {...}, coach: {...} } come arrivano dal database.
// squadra = scelte dell'admin, coach = scelte del coach: il coach può solo togliere, mai riaccendere
export function creaPuo(valori = {}) {
  const v = (k) => {
    if (k.startsWith('n_')) return valori.notifiche?.[k.slice(2)] ?? base[k]
    if (/^[ag]_/.test(k)) return (valori.squadra?.[k] ?? (DA_ACCENDERE.includes(k) || base[k])) && sceltaCoach(valori.coach, k)
    if (/^[csp]_/.test(k)) return valori.squadra?.[k] ?? base[k]
    return valori.funzioni?.[k] ?? base[k]
  }
  return (k) => {
    if (SCRITTURA.includes(k) && v('s_sola')) return false
    if (['a_punti', 'c_punti'].includes(k) && !v('punti')) return false
    if (k === 'a_vasca' && !v('vasca')) return false
    // senza l'allenamento del coach non si scrivono i tempi sotto i suoi lavori, né si vede il resto
    if (['a_tempi', 'a_vasca', 'a_difficolta'].includes(k) && !v('a_allenamento')) return false
    if (k === 'g_orgoglio' && !v('orgoglio')) return false
    return v(k) !== false
  }
}

const giorniFa = (oggi, n) => { const d = new Date(oggi + 'T12:00:00'); d.setDate(d.getDate() - n); return dataLocale(d) }
// Da che giorno si vedono presenze e allenamenti con il piano della squadra (null = da sempre).
// Gli stessi conti di mio_storico_dal, migrazione 102: è il database a non mandare il resto
export const storicoDal = (puo, oggi = dataLocale()) => (puo('p_storico_tutto') ? null : puo('p_storico') ? stagione(oggi).inizio : giorniFa(oggi, 30))
// I grafici: gli ultimi 30 giorni nel Base, tutto dall'Intermedio
export const graficiDal = (puo, oggi = dataLocale()) => (puo('p_storico_tutto') ? null : giorniFa(oggi, 30))

// Cache condivisa: si legge una volta, si ricarica dopo un salvataggio dal Pannello
let cache = { chiave: null, promessa: null }
let ultimi = { chiave: null, valori: null } // ultimo risultato: cambiando pagina non si riparte da vuoto
const ascoltatori = new Set()
export function ricaricaRegole() {
  cache = { chiave: null, promessa: null }
  ascoltatori.forEach((f) => f())
}

async function leggi(squadraId) {
  const [{ data: app }, { data: sq }] = await Promise.all([
    supabase.from('impostazioni_app').select('chiave, valore'),
    squadraId ? supabase.from('impostazioni_squadra').select('*').eq('squadra_id', squadraId).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const m = Object.fromEntries((app || []).map((r) => [r.chiave, r.valore]))
  return { funzioni: m.funzioni || {}, notifiche: m.notifiche || {}, squadra: sq?.permessi || {}, coach: sq?.permessi_coach || {} }
}

// Regole per chi sta usando l'app (squadra sua, o quella in cui l'admin è entrato).
// L'admin vero (non in "vedi come") può sempre tutto, tranne le funzioni spente per l'app intera.
export function useRegole() {
  const { profile, ruolo, squadraGestita, adminReale, staVedendoCome } = useAuth()
  const squadraId = squadraGestita?.id || profile?.squadra_id || null
  const [valori, setValori] = useState(() => (ultimi.chiave === squadraId ? ultimi.valori : null))
  const [giro, setGiro] = useState(0)

  useEffect(() => {
    const f = () => setGiro((g) => g + 1)
    ascoltatori.add(f)
    return () => ascoltatori.delete(f)
  }, [])

  useEffect(() => {
    let attivo = true
    if (cache.chiave !== squadraId || !cache.promessa) cache = { chiave: squadraId, promessa: leggi(squadraId).catch(() => ({})) }
    cache.promessa.then((x) => { ultimi = { chiave: squadraId, valori: x }; if (attivo) setValori(x) })
    return () => { attivo = false }
  }, [squadraId, giro])

  const puoBase = creaPuo(valori || {})
  // l'admin ignora i permessi di squadra, ma non le funzioni spente per tutta l'app
  const puoApp = creaPuo({ funzioni: valori?.funzioni, notifiche: valori?.notifiche })
  const tutto = adminReale && !staVedendoCome && !squadraGestita
  const puo = (k) => (tutto ? puoApp(k) : puoBase(k))
  return {
    pronto: valori !== null,
    puo,
    // interruttore di chi sta guardando: vede('calendario') → c_, a_ o g_ secondo il ruolo
    vede: (nome) => !PREFISSO[ruolo] || puo(PREFISSO[ruolo] + nome),
  }
}

const PREFISSO = { coach: 'c_', atleta: 'a_', genitore: 'g_' }

// Pagine legate a un interruttore: nome dopo il prefisso del ruolo
const PAGINE = {
  '/riepilogo': 'riepilogo', '/gare': 'pagina_gare', '/calendario': 'calendario', '/progressi': 'progressi',
  '/previsioni': 'previsioni', '/record': 'record', '/squadra': 'squadra', '/lavori': 'lavori',
  '/presenze': 'presenze', '/punti': 'punti', '/allenamenti': 'tempi', '/storico': 'allenamento',
  '/analisi-video': 'analisi_video',
}

// Sezioni del menu, barra in basso e indirizzi. /impostazioni resta sempre al coach: lì decide cosa vedono gli altri
export function percorsoAttivo(percorso, ruolo, puo) {
  if (percorso === '/video') return puo('video')
  if (percorso === '/archivio') return puo('archivio')
  if (!PAGINE[percorso]) return true
  // l'admin (senza "vedi come") non ha interruttori suoi, salvo i punti
  if (!PREFISSO[ruolo]) return percorso !== '/punti' || puo('a_punti')
  const chiave = PREFISSO[ruolo] + PAGINE[percorso]
  // chiavi che per quel ruolo non esistono (es. c_tempi) non sono nel catalogo: restano accese
  return puo(chiave) !== false
}
