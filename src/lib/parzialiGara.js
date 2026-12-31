// Parziali di una gara (quanto ha fatto in ogni 50 e in ogni 100 m), partendo dai passaggi (tempo totale a ogni tappa).
// Il passaggio in posizione i è quello ai (i + 1) × passo metri; il tempo finale chiude l'ultimo tratto.
import { passoGara } from './fin/app'
import { secondiInTempo, tempoInSecondi, normalizzaTempo } from './tempo'

// Righe della tabella, una ogni 50 m: [{ a, passaggio, p50, p100 }].
// p50 e p100 sono null se manca uno dei due tempi che delimitano il tratto; p100 c'è solo ai 100, 200, 300…
// Vuota sotto i 100 m o se non c'è nessun passaggio (resterebbe solo il tempo finale, già scritto sopra).
export function parzialiGara(g) {
  const d = Number(g?.distanza) || 0
  if (d < 100 || d % 50) return []
  const passo = passoGara(g)
  const al = (m) => {
    if (m === 0) return 0
    const t = m === d ? g.tempo : g.passaggi?.[m / passo - 1]
    return tempoInSecondi(normalizzaTempo(t))
  }
  const tratto = (da, a) => {
    const prima = al(da)
    const dopo = al(a)
    if (prima === null || dopo === null || dopo <= prima) return null
    return secondiInTempo(Math.round((dopo - prima) * 100) / 100)
  }
  const out = []
  for (let a = 50; a <= d; a += 50) {
    const sec = al(a)
    if (sec === null) continue
    out.push({ a, passaggio: secondiInTempo(sec), p50: tratto(a - 50, a), p100: a % 100 ? null : tratto(a - 100, a) })
  }
  return out.some((r) => r.a < d) ? out : []
}
