// Emoji accanto alle parole: un'immagine per campo, così l'app si riconosce a colpo d'occhio
// (anche da chi la usa da poco o legge poco). Un solo dizionario per etichette, impostazioni e guida.
// L'ordine conta: vince la prima regola che trova la parola. Le parole restano sempre scritte accanto.
const REGOLE = [
  // account e sicurezza
  [/password|codice titolare/, '🔑'],
  [/e-?mail/, '📧'],
  [/elimina il mio account|account eliminat/, '🗑️'],
  [/account|registrati|primi passi/, '👤'],
  [/privacy|chi li vede|cosa vede|vede le mie|diritti|minori di 14|sotto i 14/, '🔒'],
  [/notific|campanella|avvis|bordo blu/, '🔔'],
  [/^note\b|commento|messaggio/, '📝'],
  [/condividi/, '📤'],
  [/punti dubbi/, '🤔'],
  [/nuotato|fuori piano/, '🏊'],
  [/domande/, '❓'],
  [/cuore|pollice/, '❤️'],
  [/^chiudi/, '✖️'],
  [/da fare|cosa fare|elenco|spunta/, '📋'],
  [/accessi|quanto usano|percentual/, '📊'],
  [/riferimenti/, '📇'],
  [/pannello di controllo/, '⚙️'],
  [/riepilogo/, '📈'],
  [/^altro\b/, '🧩'],
  // aspetto e telefono
  [/tema|aspetto/, '🎨'],
  [/testo più grande/, '🔠'],
  [/schermo/, '💡'],
  [/vibra/, '📳'],
  [/installa|telefono/, '📱'],
  [/version/, 'ℹ️'],
  // aiuto
  [/guida|come si usa|\?\s*\(punto|aiuto/, '❓'],
  [/segnala|cosa è successo|problema/, '🛠️'],
  [/i miei dati|scarica|copia dei dati/, '💾'],
  [/esci|torna all'app/, '🚪'],
  // persone
  [/genitor|figli/, '👨‍👧'],
  [/coach/, '🧑‍🏫'],
  [/luogo|regione|dove/, '📍'],
  [/video|analizza/, '🎬'],
  [/record|migliori tempi/, '🏅'],
  [/vasca/, '🏊'],
  [/distanz|metri|scala in metri/, '📏'],
  [/squadr|compagn|gruppo|società|atleti|persone|utenti|tutti presenti/, '👥'],
  [/trofeo|gar[ae]|manifestazione|classifica|iscrizione|categoria/, '🏆'],
  [/atleta|nome|cognome|ruolo|sei\.\.\.|di chi|chi sono|cerchio con l'iniziale|profilo/, '🙋'],
  [/presenz|presente|assente|giustificat/, '✅'],
  // gara
  [/premi|punti|livello|movimenti/, '⭐'],
  // vasca e lavoro
  [/stil[ei]/, '🌊'],
  [/passaggi|giri|ripetizion|ripartenz/, '🔁'],
  [/stanca|fatica|difficolt/, '🔥'],
  [/tempi|tempo|risultat|cronometr|media|durata|minuti|recupero/, '⏱️'],
  [/data|giorn|calendario|^dal\b|^al$|dal \/ al|scadenza|settimana|oggi|fino a quando/, '📅'],
  [/^ora\b|orario/, '🕒'],
  [/lavor|allenament|programma|serie|sigla|tipo|bozza|pubblica/, '🏋️'],
  // file, video e testo libero
  [/foto|pdf|tesserino|certificato|file/, '📎'],
  [/grafic|progress|migliorano|previsioni|chilometri|riepilogo/, '📈'],
  [/archivio|storico/, '🗂️'],
  [/cosa hai fatto|altre informazioni|che lavoro è|titolo/, '📝'],
  [/elimina|cestino|cancella|togli/, '🗑️'],
  [/aggiungi|nuov[oa]|crea|\+/, '➕'],
  [/modifica|✏️/, '✏️'],
  [/salva|ho finito/, '💾'],
  [/cerca|trova/, '🔎'],
  [/invia|manda|condividi/, '📤'],
  [/menu|barra in basso|funzioni|riquadr|dashboard|impostazioni|opzioni/, '⚙️'],
  [/indietro|‹|←/, '↩️'],
  [/per confermare/, '⚠️'],
]

// Il testo comincia già con un'emoji o un simbolo disegnato (🏆, ✏️, ⏳…)? Allora non ne aggiungiamo un'altra
const GIA_FIGURA = /^\s*[\p{Extended_Pictographic}]/u

export function emojiPer(testo) {
  if (typeof testo !== 'string' || !testo.trim() || GIA_FIGURA.test(testo)) return ''
  const t = testo.toLowerCase().replace(/\((coach|genitore|atleta|admin)[^)]*\)/g, '').trim()
  for (const [regola, emoji] of REGOLE) if (regola.test(t)) return emoji
  return ''
}
