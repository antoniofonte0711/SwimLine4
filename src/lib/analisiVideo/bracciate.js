// Ritmo delle bracciate dall'analisi video, senza sensori.
// Idea: si ritaglia una finestra fissa centrata sul nuotatore (la posizione viene dall'inseguimento SAM 2) e
// a ogni fotogramma si conta quanta pelle si vede nella metà alta (il braccio che recupera fuori dall'acqua).
// Quel valore sale e scende una volta per ciclo: la frequenza dominante è il numero di cicli al secondo.
// Controllato sul 50 m a stile libero di prova contando a mano i cicli tra 28 e 34 s (62 al minuto).
// Provato solo a stile libero, da bordo vasca. Si dà un numero solo dove il picco è netto; altrove niente.
const LX = 64, LY = 26 // risoluzione del ritaglio confrontato
const FRAZ_L = 0.234, FRAZ_A = 0.167 // ritaglio: quota di larghezza e altezza del fotogramma
const FINESTRA_S = 5
const PASSO_S = 1
const CAMPIONI_MIN = 12 // al secondo (con la lettura a salti si scende a 15)
const FREQ_MIN = 0.4, FREQ_MAX = 2.5, FREQ_PASSO = 0.025 // cicli al secondo
const ACCORDO = 4 // cicli/min di scarto ammesso tra due finestre vicine
const CICLO_MIN = 0.55, CICLO_MAX = 1.6 // fuori di qui non è un ritmo di nuotata
export const NITIDEZZA_MIN = 8 // picco / mediana dello spettro: sotto questo il ritmo non è chiaro

// Raccoglie, fotogramma per fotogramma, la quota di pelle nella metà alta del ritaglio centrato sul nuotatore.
export function creaRitmo() {
  const t = [], e = []
  return {
    serie: { t, e },
    // img: { w, h, data RGBA }, centro: { x, y } in pixel dell'immagine (null se il nuotatore non si vede)
    aggiungi(img, tt, centro) {
      if (!centro) return
      const { w, h, data } = img
      const cw = FRAZ_L * w, ch = FRAZ_A * h
      const x0 = centro.x - cw / 2, y0 = centro.y - ch / 2
      let pelle = 0
      for (let j = 0; j < LY / 2; j++) {
        const y = Math.min(h - 1, Math.max(0, Math.round(y0 + ((j + 0.5) * ch) / LY)))
        for (let i = 0; i < LX; i++) {
          const x = Math.min(w - 1, Math.max(0, Math.round(x0 + ((i + 0.5) * cw) / LX)))
          const p = (y * w + x) * 4
          const r = data[p], g = data[p + 1], b = data[p + 2]
          if (r > 90 && r > g * 1.08 && r > b * 1.15) pelle++
        }
      }
      t.push(tt)
      e.push((100 * pelle) / ((LY / 2) * LX))
    },
  }
}

// serie { t, e } → finestre [{ da, a, cicliMin, nitidezza, netto }]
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
    if (idx.length < FINESTRA_S * CAMPIONI_MIN) continue // bastano 12 al secondo: il ritmo è lento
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
    // via la tendenza lenta (media mobile di 1 s) e la media, poi finestra di Hann
    const m = 15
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
    const fuori = fr[kp] < CICLO_MIN - 1e-9 || fr[kp] > CICLO_MAX + 1e-9
    out.push({ da: a, a: b, cicliMin: fr[kp] * 60, nitidezza, netto: nitidezza >= NITIDEZZA_MIN && !fuori })
  }
  // un picco isolato può venire anche dal caso: vale solo se la finestra accanto dice lo stesso ritmo
  const conferma = out.map((w) => w.netto && out.some((v) => v !== w && v.netto && Math.abs(v.da - w.da) <= PASSO_S + 0.01 && Math.abs(v.cicliMin - w.cicliMin) <= ACCORDO))
  return out.map((w, i) => ({ ...w, netto: conferma[i] }))
}

// Cosa mostrare al secondo tt: la finestra netta che contiene tt (la più centrata), altrimenti null
export function ritmoAl(finestre, tt) {
  let best = null
  for (const w of finestre || []) {
    if (!w.netto || tt < w.da - 0.5 || tt > w.a + 0.5) continue
    const dist = Math.abs(tt - (w.da + w.a) / 2)
    if (!best || dist < best.dist) best = { w, dist }
  }
  return best ? { cicliMin: best.w.cicliMin, nitidezza: best.w.nitidezza } : null
}
