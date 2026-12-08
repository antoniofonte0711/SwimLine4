// Archivio gare: le gare già passate (e quelle di oggi con il tempo), una scheda per manifestazione.
// Due giornate con lo stesso nome e vicine (5 e 6 dicembre) sono la stessa; lo stesso nome mesi dopo no.
const giorni = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)

export function raggruppaArchivio(gare, oggi) {
  const passate = gare.filter((g) => g.data_gara && (g.data_gara < oggi || (g.data_gara === oggi && g.tempo)))
    .sort((a, b) => a.data_gara.localeCompare(b.data_gara))
  const ultimi = new Map() // nome -> ultima manifestazione con quel nome
  const tutte = []
  for (const g of passate) {
    const nome = (g.nome_gara || '').trim() || 'Gara'
    let m = ultimi.get(nome)
    if (!m || giorni(m.a, g.data_gara) > 3) {
      m = { chiave: `${nome}|${g.data_gara}`, nome, da: g.data_gara, a: g.data_gara, righe: [] }
      ultimi.set(nome, m)
      tutte.push(m)
    }
    m.a = g.data_gara
    m.righe.push(g)
  }
  return tutte.sort((x, y) => y.a.localeCompare(x.a) || x.nome.localeCompare(y.nome, 'it'))
}
