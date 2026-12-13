// "Batteria 4: 3° posto" e "Unica Femmine: 19° su 70" (gare.piazzamento, scritto dalla funzione "risultati")
export function testoPiazzamento(p) {
  if (!p) return []
  const righe = []
  if (p.batteria && p.posto_batteria) righe.push(`Batteria ${p.batteria}: ${p.posto_batteria}° posto`)
  if (p.posizione) righe.push(`${p.categoria || 'Classifica'}: ${p.posizione}°${p.classificati ? ` su ${p.classificati}` : ''}`)
  if (p.ente === 'UISP') righe.push('Gara UISP: tempo preso a mano')
  return righe
}

// "Serie 10 di 16 · corsia 5" (gare.partenza). L'orario della gara è quello della prima serie: va detto.
export function testoPartenza(g) {
  const p = g?.partenza
  if (!p?.serie) return []
  const righe = [`Serie ${p.serie}${p.serie_totali ? ` di ${p.serie_totali}` : ''} · corsia ${p.corsia}`]
  if (p.serie > 1 && g.orario && !g.tempo) righe.push(`Le ${g.orario.slice(0, 5)} sono l'inizio della gara, non di questa serie`)
  return righe
}
