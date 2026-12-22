// Ordine alfabetico delle persone, come si leggono a schermo: "Nome Cognome", senza badare a maiuscole e accenti
const chiave = (p) => `${p?.nome || ''} ${p?.cognome || ''}`.trim()
export const ordinaPersone = (lista) => [...(lista || [])]
  .sort((a, b) => chiave(a).localeCompare(chiave(b), 'it', { sensitivity: 'base' }))

// "Luca B.", oppure nome e cognome interi se nella lista ce n'è un altro uguale (due "Luca B." non si distinguono)
export function nomeCorto(p, lista = []) {
  const breve = (x) => `${x?.nome || ''}${x?.cognome ? ` ${x.cognome.charAt(0)}.` : ''}`.trim()
  return lista.some((x) => x.id !== p.id && breve(x) === breve(p)) ? `${p.nome || ''} ${p.cognome || ''}`.trim() : breve(p)
}
