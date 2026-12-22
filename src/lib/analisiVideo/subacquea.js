// Subacquea automatica dall'analisi del video: il primo tratto in cui la serie dice "subacquea" (poca schiuma
// attorno al nuotatore), dall'ingresso in acqua (tuffo o spinta dalla parete) fino a quando torna a nuotare.
// Metri = strada misurata in quel tratto; secondi = durata del tratto.
// Se la serie non distingue bene sott'acqua e superficie (fiducia bassa) o il tratto è troppo corto, niente
// numero: meglio "—" che un valore inventato.

const DURATA_MIN = 0.6 // s: meno è uno schizzo, non una subacquea
const FIDUCIA_MIN = 0.25 // fiducia media della fase nel tratto

// metri al campione i, o al più vicino con la misura (entro 0,5 s)
function metriVicino(serie, i) {
  const { t, m } = serie
  if (m[i] !== null && m[i] !== undefined) return m[i]
  for (let d = 1; d < t.length; d++) {
    for (const j of [i - d, i + d]) {
      if (j < 0 || j >= t.length || Math.abs(t[j] - t[i]) > 0.5) continue
      if (m[j] !== null && m[j] !== undefined) return m[j]
    }
    if ((i - d < 0 || t[i] - t[i - d] > 0.5) && (i + d >= t.length || t[i + d] - t[i] > 0.5)) break
  }
  return null
}

// → { da, a, metri, secondi, fiducia, i0, i1 } oppure null
export function subacqueaDa(serie) {
  if (!serie?.t?.length || !serie.fase) return null
  const { t, fase } = serie
  const fid = serie.fiduciaFase || []
  let i0 = -1
  for (let i = 0; i < t.length; i++) {
    if (fase[i] === 'superficie') return null // nuota già dall'inizio: subacquea non vista
    if (fase[i] === 'subacquea') { i0 = i; break }
  }
  if (i0 < 0) return null
  let i1 = i0
  for (let i = i0 + 1; i < t.length; i++) {
    if (fase[i] === 'superficie') break
    if (fase[i] === 'subacquea') i1 = i
  }
  const secondi = t[i1] - t[i0]
  if (secondi < DURATA_MIN) return null
  let s = 0, n = 0
  for (let i = i0; i <= i1; i++) if (fase[i] === 'subacquea') { s += fid[i] ?? 0; n++ }
  const fiducia = n ? s / n : 0
  if (fiducia < FIDUCIA_MIN) return null
  const a = metriVicino(serie, i0), b = metriVicino(serie, i1)
  if (a === null || b === null) return null
  const metri = Math.abs(b - a)
  if (!(metri > 0.3) || metri > 20) return null // fuori misura: non è una subacquea vera
  return { da: t[i0], a: t[i1], metri, secondi, fiducia, i0, i1 }
}

// Cosa mostrare al secondo tt: prima della subacquea niente, durante i metri fatti finora, dopo il totale
// → { metri, secondi, finita, fine } oppure null
export function subacqueaAl(sub, serie, tt) {
  if (!sub || tt < sub.da - 0.05) return null
  if (tt >= sub.a) return { metri: sub.metri, secondi: sub.secondi, finita: true, fine: sub.a }
  let i = sub.i0
  while (i < sub.i1 && serie.t[i + 1] <= tt) i++
  const a = metriVicino(serie, sub.i0), b = metriVicino(serie, i)
  return { metri: a === null || b === null ? 0 : Math.abs(b - a), secondi: tt - sub.da, finita: false, fine: sub.a }
}

// Fase dal colore invece che dalla schiuma: dentro il riquadro di SAM 2 si conta la pelle visibile.
// Sott'acqua quasi nessuna (< 10%), a nuoto testa e braccia fuori (di più). Tre campioni di fila per evitare scatti.
// Ritorna una serie con fase/fiduciaFase sostituite, da dare a subacqueaDa; senza dati di pelle ritorna la serie com'è.
const PELLE_SOTT_ACQUA = 0.1

export function serieConPelle(serie, traccia) {
  const pt = (traccia || []).filter((p) => p.pelle != null && p.x != null)
  if (!serie?.t?.length || pt.length < 5) return serie
  const raw = serie.t.map((tt) => {
    let best = null
    for (const p of pt) if (Math.abs(p.t - tt) <= 0.45 && (!best || Math.abs(p.t - tt) < Math.abs(best.t - tt))) best = p
    return best ? best.pelle : null
  })
  const fase = raw.map((v, i) => {
    const w = [raw[i - 1], v, raw[i + 1]].filter((x) => x != null).sort((a, b) => a - b)
    if (!w.length) return 'ignota'
    return w[w.length >> 1] < PELLE_SOTT_ACQUA ? 'subacquea' : 'superficie'
  })
  return { ...serie, fase, fiduciaFase: fase.map(() => 0.5) }
}

// Fase (subacquea/superficie) del campione più vicino al tempo tt; null se non si sa
export function faseAl(serie, tt) {
  if (!serie?.fase || !serie.t?.length) return null
  let lo = 0, hi = serie.t.length - 1
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (serie.t[m] <= tt) lo = m; else hi = m }
  const i = Math.abs(serie.t[hi] - tt) < Math.abs(serie.t[lo] - tt) ? hi : lo
  const f = serie.fase[i]
  return f === 'subacquea' || f === 'superficie' ? f : null
}
