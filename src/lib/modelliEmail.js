// Variabili che si possono mettere in un modello: nome scritto tra doppie graffe, e l'esempio dell'anteprima
export const VARIABILI = [
  ['nome', 'Nome', 'Giulia'], ['societa', 'Società', 'Nuoto Club Esempio'], ['gruppo', 'Gruppo', 'Categoria'],
  ['codice', 'Codice per entrare', 'ABCD-2345'], ['scadenza', 'Scadenza', '31/01/2027'], ['piano', 'Piano', 'Intermedio'],
]

const ESEMPI = Object.fromEntries(VARIABILI.map(([k, , v]) => [k, v]))

// quelle sconosciute restano scritte, così si vedono
export const riempi = (testo = '', valori = ESEMPI) => testo.replace(/\{\{\s*(\w+)\s*\}\}/g, (tutto, k) => valori[k] ?? tutto)

export const sconosciute = (testo = '') => [...new Set([...testo.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).filter((k) => !(k in ESEMPI)))]
