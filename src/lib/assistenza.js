// Colonne della bacheca: l'ordine è quello in cui si lavora
export const COLONNE = [
  { id: 'nuova', nome: 'Nuove', mio: 'Inviata', colore: 'bg-slate-600' },
  { id: 'ancora', nome: 'C’è ancora', mio: 'Segnalato che c’è ancora', colore: 'bg-red-600' },
  { id: 'vista', nome: 'Visto', mio: 'Vista', colore: 'bg-blue-600' },
  { id: 'in_corso', nome: 'In corso', mio: 'Ci stiamo lavorando', colore: 'bg-amber-600' },
  { id: 'risolta', nome: 'Risolto', mio: 'Risolta', colore: 'bg-emerald-700' },
]

// urgenti in cima, poi le più vecchie (aspettano da più tempo)
export const inOrdine = (lista) => [...lista].sort((a, b) => (b.urgente === true) - (a.urgente === true) || a.created_at.localeCompare(b.created_at))

export const aperte = (lista) => lista.filter((s) => s.stato !== 'risolta').length

// quelle di una società: '' = tutte (Generale), 'senza' = senza società
export const diSocieta = (lista, scelta) => (!scelta ? lista : lista.filter((s) => (s.societa_id || 'senza') === scelta))

// "c'è ancora" ha senso solo dopo che l'assistenza l'ha presa in mano
export const puoDireAncora = (s) => ['vista', 'in_corso', 'risolta'].includes(s.stato)
