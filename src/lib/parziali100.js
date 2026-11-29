// Quanto ha fatto in ogni 100 m di una gara, partendo dai passaggi (tempo totale a ogni tappa).
// Il passaggio in posizione i è quello ai (i + 1) × passo metri; il tempo finale chiude l'ultimo 100.
import { passoGara } from './fin/app'
import { secondiInTempo, tempoInSecondi, normalizzaTempo } from './tempo'

// [{ da, a, tempo }]; un 100 compare solo se si conoscono i due tempi che lo delimitano.
// Sotto i 200 m non serve: il 100 è già il tempo finale.
export function parziali100(g) {
  const d = Number(g?.distanza) || 0
  if (d < 200 || d % 100) return []
  const passo = passoGara(g)
  const al = (m) => {
    if (m === 0) return 0
    const t = m === d ? g.tempo : g.passaggi?.[m / passo - 1]
    return tempoInSecondi(normalizzaTempo(t))
  }
  const out = []
  for (let a = 100; a <= d; a += 100) {
    const prima = al(a - 100)
    const dopo = al(a)
    if (prima === null || dopo === null || dopo <= prima) continue
    out.push({ da: a - 100, a, tempo: secondiInTempo(Math.round((dopo - prima) * 100) / 100) })
  }
  return out
}
