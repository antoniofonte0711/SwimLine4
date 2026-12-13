// Tempi UISP senza account: raggruppati per manifestazione, poi per atleta in ordine alfabetico
export function perManifestazione(righe) {
  const m = new Map()
  for (const r of righe) {
    const chiave = `${r.data}|${r.manifestazione}`
    if (!m.has(chiave)) m.set(chiave, { chiave, data: r.data, nome: r.manifestazione, atleti: new Map() })
    const { atleti } = m.get(chiave)
    if (!atleti.has(r.atleta)) atleti.set(r.atleta, { nome: r.atleta, categoria: r.categoria, gare: [] })
    atleti.get(r.atleta).gare.push(r)
  }
  return [...m.values()]
    .sort((a, b) => b.data.localeCompare(a.data))
    .map((x) => ({
      ...x,
      atleti: [...x.atleti.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'it'))
        .map((a) => ({ ...a, gare: a.gare.sort((p, q) => p.distanza - q.distanza || p.stile.localeCompare(q.stile)) })),
    }))
}
