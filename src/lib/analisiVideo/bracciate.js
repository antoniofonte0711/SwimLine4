// Ritmo delle bracciate dall'analisi video, senza sensori.
// Idea: si ritaglia una finestra fissa centrata sul nuotatore (la posizione viene dall'inseguimento SAM 2) e
// a ogni fotogramma si misura quanto cambia rispetto al precedente. Ogni bracciata (un braccio che esce e
// rientra) fa salire e scendere quel valore: la frequenza dominante è il numero di bracciate al secondo.
// In stile libero un ciclo = due bracciate (una per braccio), quindi cicli/minuto = bracciate/s × 60 / 2.
// Si dà un numero solo dove il picco è netto (nitidezza alta); altrove niente, meglio "—" che un valore inventato.

const LX = 64, LY = 26 // risoluzione del ritaglio confrontato
const FRAZ_L = 0.234, FRAZ_A = 0.167 // ritaglio: quota di larghezza e altezza del fotogramma
const FINESTRA_S = 5
const PASSO_S = 1
const FREQ_MIN = 0.5, FREQ_MAX = 2.3, FREQ_PASSO = 0.025 // bracciate al secondo
export const NITIDEZZA_MIN = 8 // picco / mediana dello spettro: sotto questo il ritmo non è chiaro

// Raccoglie, fotogramma per fotogramma, quanto cambia il ritaglio centrato sul nuotatore.
export function creaRitmo() {
  const t = [], e = []
  let prima = null
  return {
    serie: { t, e },
    // img: { w, h, data RGBA }, centro: { x, y } in pixel dell'immagine (null se il nuotatore non si vede)
    aggiungi(img, tt, centro) {
      if (!centro) { prima = null; return }
      const { w, h, data } = img
      const cw = FRAZ_L * w, ch = FRAZ_A * h
      const x0 = centro.x - cw / 2, y0 = centro.y - ch / 2
      const ora = new Float32Array(LX * LY)
      for (let j = 0; j < LY; j++) {
        const y = Math.min(h - 1, Math.max(0, Math.round(y0 + ((j + 0.5) * ch) / LY)))
        for (let i = 0; i < LX; i++) {
          const x = Math.min(w - 1, Math.max(0, Math.round(x0 + ((i + 0.5) * cw) / LX)))
          const p = (y * w + x) * 4
          ora[j * LX + i] = (data[p] + data[p + 1] + data[p + 2]) / 3
        }
      }
      if (prima) {
        let s = 0
        for (let k = 0; k < ora.length; k++) s += Math.abs(ora[k] - prima[k])
        t.push(tt)
        e.push(s / ora.length)
      }
      prima = ora
    },
  }
}

// serie { t, e } → finestre [{ da, a, cicliMin, bracciateMin, nitidezza, netto }]
export function ritmoDa(serie) {
  const { t, e } = serie || {}
  if (!t || t.length < 30) return []
  const dt = 1 / 30
  const out = []
  const fine = t[t.length - 1]
  for (let a = t[0]; a + FINESTRA_S <= fine + 1e-6; a += PASSO_S) {
    const b = a + FINESTRA_S
    const idx = []
    for (let i = 0; i < t.length; i++) if (t[i] >= a && t[i] < b) idx.push(i)
    // troppi buchi (nuotatore perso o non analizzato): niente
    if (idx.length < FINESTRA_S * 30 * 0.8) continue
    let buco = t[idx[0]] - a > 0.3 || b - t[idx[idx.length - 1]] > 0.3
    for (let k = 1; k < idx.length; k++) if (t[idx[k]] - t[idx[k - 1]] > 0.3) { buco = true; break }
    if (buco) continue
    // ricampiona a 30 Hz
    const n = Math.round(FINESTRA_S / dt)
    const x = new Float64Array(n)
    let k = 0
    for (let i = 0; i < n; i++) {
      const ti = a + i * dt
      while (k + 1 < idx.length - 1 && t[idx[k + 1]] < ti) k++
      const t0 = t[idx[k]], t1 = t[idx[Math.min(k + 1, idx.length - 1)]]
      const f = t1 > t0 ? Math.min(1, Math.max(0, (ti - t0) / (t1 - t0))) : 0
      x[i] = e[idx[k]] * (1 - f) + e[idx[Math.min(k + 1, idx.length - 1)]] * f
    }
    // via la tendenza lenta (media mobile di 0,5 s) e la media, poi finestra di Hann
    const m = 7
    const y = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      let s = 0, c = 0
      for (let d = -m; d <= m; d++) if (i + d >= 0 && i + d < n) { s += x[i + d]; c++ }
      y[i] = x[i] - s / c
    }
    let mu = 0
    for (let i = 0; i < n; i++) mu += y[i]
    mu /= n
    for (let i = 0; i < n; i++) y[i] = (y[i] - mu) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)))
    const fr = [], P = []
    for (let f = FREQ_MIN; f <= FREQ_MAX + 1e-9; f += FREQ_PASSO) {
      let re = 0, im = 0
      for (let i = 0; i < n; i++) { const ph = 2 * Math.PI * f * i * dt; re += y[i] * Math.cos(ph); im += y[i] * Math.sin(ph) }
      fr.push(f)
      P.push(re * re + im * im)
    }
    let kp = 0
    for (let i = 1; i < P.length; i++) if (P[i] > P[kp]) kp = i
    const ord = [...P].sort((p, q) => p - q)
    const mediana = ord[ord.length >> 1] || 1e-12
    const nitidezza = P[kp] / mediana
    const bordo = kp <= 1 || kp >= P.length - 2 // picco sul bordo: non è un ritmo
    out.push({
      da: a, a: b, bracciateMin: fr[kp] * 60, cicliMin: (fr[kp] * 60) / 2, nitidezza,
      netto: nitidezza >= NITIDEZZA_MIN && !bordo,
    })
  }
  return out
}

// Cosa mostrare al secondo tt: la finestra netta che contiene tt (la più centrata), altrimenti null
export function ritmoAl(finestre, tt) {
  let best = null
  for (const w of finestre || []) {
    if (!w.netto || tt < w.da - 0.5 || tt > w.a + 0.5) continue
    const dist = Math.abs(tt - (w.da + w.a) / 2)
    if (!best || dist < best.dist) best = { w, dist }
  }
  return best ? { cicliMin: best.w.cicliMin, bracciateMin: best.w.bracciateMin, nitidezza: best.w.nitidezza } : null
}
