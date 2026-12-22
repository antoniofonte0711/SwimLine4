// Conti della lettura di una foto, senza browser: dove sono le scritte, in che ordine, che cosa dicono.

// Contorno convesso (Andrew) di una lista di punti [x, y]
function contorno(p) {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const giro = (lista) => {
    const h = []
    for (const q of lista) {
      while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0]) <= 0) h.pop()
      h.push(q)
    }
    h.pop()
    return h
  }
  return [...giro(p), ...giro([...p].reverse())]
}

// Il rettangolo più piccolo (anche storto) attorno ai punti: { cx, cy, w, h, ang }, w lungo la scritta, ang tra -45 e 45 gradi
export function rettangolo(punti) {
  const c = contorno(punti)
  if (c.length < 3) return null
  let meglio = null
  c.forEach((a, i) => {
    const b = c[(i + 1) % c.length]
    let ang = Math.atan2(b[1] - a[1], b[0] - a[0])
    while (ang > Math.PI / 4) ang -= Math.PI / 2
    while (ang <= -Math.PI / 4) ang += Math.PI / 2
    const [co, si] = [Math.cos(ang), Math.sin(ang)]
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const [x, y] of c) {
      const u = x * co + y * si
      const v = y * co - x * si
      x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v)
    }
    const area = (x1 - x0) * (y1 - y0)
    if (!meglio || area < meglio.area) {
      const [u, v] = [(x0 + x1) / 2, (y0 + y1) / 2]
      meglio = { area, cx: u * co - v * si, cy: u * si + v * co, w: x1 - x0, h: y1 - y0, ang }
    }
  })
  const { area: _, ...r } = meglio
  return r
}

// Dalla mappa "qui c'è una scritta" (0..1) ai rettangoli, un po' allargati perché la mappa segue solo il centro delle lettere
export function trovaScritte(mappa, W, H, soglia = 0.2, minimo = 30) {
  const visto = new Uint8Array(W * H)
  const trovate = []
  for (let s = 0; s < W * H; s++) {
    if (visto[s] || mappa[s] <= soglia) continue
    const pila = [s]
    visto[s] = 1
    const punti = []
    let n = 0
    while (pila.length) {
      const k = pila.pop()
      const x = k % W
      const y = (k - x) / W
      n++
      let bordo = false
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const [a, b] = [x + dx, y + dy]
        if (a < 0 || b < 0 || a >= W || b >= H) { bordo = true; continue }
        const j = b * W + a
        if (mappa[j] <= soglia) bordo = true
        else if (!visto[j]) { visto[j] = 1; pila.push(j) }
      }
      if (bordo) punti.push([x, y])
    }
    const r = n >= minimo && rettangolo(punti)
    if (!r) continue
    const d = (r.w * r.h * 1.6) / (2 * (r.w + r.h) || 1)
    trovate.push({ ...r, w: r.w + 2 * d, h: r.h + 2 * d })
  }
  return trovate
}

// Le scritte alla stessa altezza sono la stessa riga del foglio, dall'alto in basso e da sinistra a destra.
// Se il foglio è fotografato un po' storto, si confronta l'altezza lungo la pendenza media delle scritte.
export function inRighe(scritte) {
  const lunghe = scritte.filter((s) => s.w > 2 * s.h).map((s) => s.ang).sort((a, b) => a - b)
  const ang = lunghe[lunghe.length >> 1] || 0
  const quota = (s) => s.cy * Math.cos(ang) - s.cx * Math.sin(ang)
  const righe = []
  for (const s of [...scritte].sort((a, b) => quota(a) - quota(b))) {
    const u = righe.at(-1)?.at(-1)
    if (u && Math.abs(quota(u) - quota(s)) < Math.min(s.h, u.h) * 0.45) righe.at(-1).push(s)
    else righe.push([s])
  }
  return righe.map((r) => r.sort((a, b) => a.cx - b.cx))
}

// I numerini stampati a margine del quaderno e i ghirigori: molto più bassi delle scritte vere e corti
export function senzaNumerini(scritte) {
  const alte = scritte.map((s) => s.h).sort((a, b) => a - b)
  const tipica = alte[alte.length >> 1]
  return scritte.filter((s) => s.h >= tipica * 0.6 || s.w >= s.h * 1.8)
}

// Quali righe sono appunti scritti di fianco: cominciano oltre metà del foglio scritto, non sotto le altre
export function aLato(righe) {
  const sinistra = righe.map((r) => Math.min(...r.map((s) => s.cx - s.w / 2)))
  const destra = Math.max(...righe.flat().map((s) => s.cx + s.w / 2))
  const solita = [...sinistra].sort((a, b) => a - b)[sinistra.length >> 1]
  return sinistra.map((x) => x > solita + (destra - solita) * 0.45)
}

// Dopo quali righe il coach ha lasciato una riga vuota (lì finisce, per esempio, il "Riscaldamento" scritto come titolo)
export function righeVuote(righe) {
  const alto = righe.map((r) => r.reduce((s, x) => s + x.cy, 0) / r.length)
  const passi = alto.slice(1).map((y, i) => y - alto[i])
  const tipico = [...passi].sort((a, b) => a - b)[(passi.length - 1) >> 1]
  return passi.map((p) => p > tipico * 1.6)
}

// Dalle probabilità del modello (passi x simboli) al testo, tenendo solo i segni che servono (segni = [[indice, carattere]])
export function decodifica(dati, passi, simboli, segni) {
  let testo = ''
  let prima = 0
  let somma = 0
  let n = 0
  for (let t = 0; t < passi; t++) {
    let k = 0
    let c = ''
    let p = dati[t * simboli]
    for (const [i, car] of segni) {
      const v = dati[t * simboli + i]
      if (v > p) { p = v; k = i; c = car }
    }
    if (k && k !== prima) { testo += c; somma += p; n++ }
    prima = k
  }
  return { testo: testo.trim(), sicurezza: n ? somma / n : 0 }
}
