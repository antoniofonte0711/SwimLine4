// Calendario delle gare FIN nell'app del coach: dalle righe di eventi_fin (una gara in una piscina in un giorno)
// alle manifestazioni da proporre ("partecipate?"). Niente database: solo regole, provate da calendario.test.js.

export const REGIONI = ['Abruzzo', 'Basilicata', 'Calabria', 'Campania', 'Emilia-Romagna', 'Friuli-Venezia Giulia', 'Lazio',
  'Liguria', 'Lombardia', 'Marche', 'Molise', 'Piemonte', 'Puglia', 'Sardegna', 'Sicilia', 'Toscana', 'Trentino-Alto Adige',
  'Umbria', "Valle d'Aosta", 'Veneto']
// Le regioni di cui l'app sa già leggere il calendario FIN
export const REGIONI_AUTOMATICHE = ['Lombardia']

const MESI = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic']
const GIORNI = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab']
const d = (iso) => new Date(iso + 'T12:00:00')
const giorno = (iso) => `${GIORNI[d(iso).getDay()]} ${d(iso).getDate()}`

// "sab 5 – dom 6 dic", "mar 8 dic", "sab 30 gen – dom 1 feb"
export function quando(inizio, fine = inizio) {
  const m1 = MESI[d(inizio).getMonth()]
  const m2 = MESI[d(fine).getMonth()]
  if (inizio === fine) return `${giorno(inizio)} ${m1}`
  return m1 === m2 ? `${giorno(inizio)} – ${giorno(fine)} ${m2}` : `${giorno(inizio)} ${m1} – ${giorno(fine)} ${m2}`
}

// eventi: righe di eventi_fin; risposte: righe di partecipazioni_fin della squadra
// -> [{ gruppo, nome, inizio, fine, quando, sedi: [{ citta, impianto, vasca, giorni }], nazionale, delComitato, risposta, stato, nota }]
// Solo le gare della regione della squadra (o nazionali), dalla data di oggi; in ordine di data.
export function manifestazioni(eventi = [], risposte = [], regione = null, oggi = '0000-00-00') {
  const perGruppo = new Map()
  for (const e of eventi) {
    if (e.regione && e.regione !== regione) continue
    if (!perGruppo.has(e.gruppo)) perGruppo.set(e.gruppo, [])
    perGruppo.get(e.gruppo).push(e)
  }
  const risp = new Map(risposte.map((r) => [r.gruppo, r]))
  return [...perGruppo.entries()].map(([gruppo, lista]) => {
    const date = lista.map((e) => e.data).sort()
    const sedi = new Map()
    for (const e of [...lista].sort((a, b) => a.data.localeCompare(b.data))) {
      const k = (e.citta || e.impianto || '').toLowerCase()
      if (!sedi.has(k)) sedi.set(k, { citta: e.citta || null, impianto: e.impianto || null, vasca: e.vasca || null, giorni: [] })
      if (!sedi.get(k).giorni.includes(e.data)) sedi.get(k).giorni.push(e.data)
    }
    const r = risp.get(gruppo)
    return {
      // "2^Coppa" -> "2^ Coppa", "5°Laus" -> "5° Laus"
      gruppo, nome: lista[0].nome.replace(/([\^°])(?=\p{L})/gu, '$1 '), inizio: date[0], fine: date[date.length - 1], quando: quando(date[0], date[date.length - 1]),
      sedi: [...sedi.values()].sort((a, b) => a.giorni[0].localeCompare(b.giorni[0]) || String(a.citta || a.impianto).localeCompare(String(b.citta || b.impianto), 'it')), nazionale: lista.some((e) => !e.regione),
      delComitato: lista.some((e) => e.livello === 'regionale' || e.livello === 'nazionale' || !e.regione),
      risposta: r ? r.partecipa : null, stato: r?.stato || null, nota: r?.nota || null, controllato: r?.controllato_il || null,
    }
  }).filter((m) => m.fine >= oggi).sort((a, b) => a.inizio.localeCompare(b.inizio) || a.nome.localeCompare(b.nome))
}

const GIORNI_ALLARME = 3 // come nel database (migrazione 64)
export const SE_NON_VA = 'Se hai fretta controlla manualmente sul sito della FIN, ma scrivi al supporto: così gli amministratori risolvono il problema.'

// Frase per il coach sullo stato di una manifestazione a cui ha detto "partecipiamo"
export function frasePartecipazione(m, oggi, adesso = Date.now()) {
  if (m.risposta !== true) return null
  if (m.stato === 'caricata') return { tipo: 'ok', testo: `Gare caricate${m.nota ? ': ' + m.nota : ''}. Le trovi qui sotto e gli atleti le vedono già.` }
  // quando qualcosa non va la schermata mostra anche "Scrivi al supporto"
  const problema = (testo) => ({ tipo: 'avviso', testo: `${testo} ${SE_NON_VA}`, supporto: true })
  if (m.stato === 'errore') return problema(`I programmi FIN sono usciti ma non riesco a leggerli tutti${m.nota ? ` (${m.nota})` : ''}.`)
  if (m.stato === 'nessun_atleta') return { tipo: 'avviso', testo: 'Nei programmi FIN non ho trovato nessun tuo atleta. Se escono correzioni ricontrollo da solo.', supporto: true }
  if (!m.delComitato) return { tipo: 'info', testo: 'È un trofeo di una società: gli iscritti non escono sui comunicati FIN. Le gare aggiungile tu con "+ Nuova gara".' }
  if (m.inizio < oggi) return problema('Le gare non sono entrate nell\'app.')
  const mancano = (Date.parse(m.inizio) - Date.parse(oggi)) / 86400000
  // il controllo gira ogni ora nei 14 giorni prima: se tace da 6 ore è fermo
  if (mancano <= 14 && m.controllato && adesso - Date.parse(m.controllato) > 6 * 3600000) return problema('Il controllo automatico dei programmi FIN è fermo.')
  // a 3 giorni dalla gara senza niente: o la FIN è in ritardo o non riconosco il suo comunicato
  if (mancano <= GIORNI_ALLARME) return problema('La gara è vicina e i programmi non sono ancora nell\'app.')
  return { tipo: 'info', testo: 'Quando la FIN pubblica i programmi metto io le gare dei tuoi atleti, nella piscina giusta. Ti avviso.' }
}

// Giorni con una gara FIN per la squadra (per il calendario): quelle a cui partecipa o non ancora risposte
export function giorniGara(lista = []) {
  const s = new Set()
  lista.filter((m) => m.risposta !== false).forEach((m) => m.sedi.forEach((x) => x.giorni.forEach((g) => s.add(g))))
  return s
}
