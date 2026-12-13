// Le gare dei compagni non si leggono dalla tabella "gare" ma dall'elenco "gare_compagni" (migrazione 75):
// stessi tempi, senza le note personali, il luogo e l'orario. Le proprie (o quelle della squadra per il coach)
// arrivano da "gare". Qui si mettono insieme senza doppioni.
export function unisciGare(mie, compagni) {
  const perId = new Map((compagni || []).map((g) => [g.id, g]))
  ;(mie || []).forEach((g) => perId.set(g.id, g)) // la riga completa vince su quella ridotta
  return [...perId.values()]
}
