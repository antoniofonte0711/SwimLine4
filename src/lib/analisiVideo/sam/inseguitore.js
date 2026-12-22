// Inseguimento del nuotatore con SAM 2.1 tiny (Meta, licenza Apache 2.0) nel browser.
// I 4 modelli ONNX (encoder, decoder, memenc, memattn) e costanti.json si ricavano dai pesi ufficiali con
// strumenti/sam2/esporta.py. Qui c'è la stessa logica della "modalità video" di SAM 2: il primo fotogramma
// (indicato dal coach con un rettangolo) e gli ultimi 6 restano in memoria, insieme ai "puntatori" degli
// ultimi 16; a ogni fotogramma la memoria guida la maschera del nuotatore.
// Differenza voluta da SAM 2: i fotogrammi in cui il nuotatore non c'è (sott'acqua, dietro un palo) NON
// entrano in memoria, così dopo la virata o un ostacolo lo si ritrova (sul video di prova senza questo lo
// perdeva per 10 secondi).

export const LATO = 512 // lato dell'immagine data al modello (il fotogramma viene stirato a quadrato)
const G = LATO / 16 // lato della griglia delle caratteristiche (32)
const GG = G * G
const N_MEM = 7 // fotogramma iniziale + 6 precedenti
const MAX_PUNTATORI = 16

// (1,C,G,G) → (G·G,1,C)
function appiattisci(x, C) {
  const out = new Float32Array(GG * C)
  for (let c = 0; c < C; c++) {
    const base = c * GG
    for (let p = 0; p < GG; p++) out[p * C + c] = x[base + p]
  }
  return out
}

// (G·G,1,256) → (1,256,G,G)
function aImmagine(x) {
  const out = new Float32Array(GG * 256)
  for (let p = 0; p < GG; p++) {
    const base = p * 256
    for (let c = 0; c < 256; c++) out[c * GG + p] = x[base + c]
  }
  return out
}

function unisci(parti) {
  let n = 0
  for (const p of parti) n += p.length
  const out = new Float32Array(n)
  let o = 0
  for (const p of parti) { out.set(p, o); o += p.length }
  return out
}

export function creaCostanti(c) {
  const tpos = c.maskmem_tpos_enc.map((r) => Float32Array.from(r))
  const tw = c.tpos_w.map((r) => Float32Array.from(r)) // (64,256)
  const tb = Float32Array.from(c.tpos_b)
  const dt = new Float32Array(128)
  for (let j = 0; j < 128; j++) dt[j] = 10000 ** ((2 * Math.floor(j / 2)) / 128)
  // posizione nel tempo di un puntatore distante d fotogrammi (sinusoidi + proiezione lineare)
  const cachePos = new Map()
  const posPuntatore = (d) => {
    if (cachePos.has(d)) return cachePos.get(d)
    const x = d / (MAX_PUNTATORI - 1)
    const pe = new Float32Array(256)
    for (let j = 0; j < 128; j++) { pe[j] = Math.sin(x / dt[j]); pe[128 + j] = Math.cos(x / dt[j]) }
    const out = new Float32Array(64)
    for (let i = 0; i < 64; i++) {
      let s = tb[i]
      const w = tw[i]
      for (let j = 0; j < 256; j++) s += w[j] * pe[j]
      out[i] = s
    }
    cachePos.set(d, out)
    return out
  }
  return { noMem: Float32Array.from(c.no_mem_embed), noPtr: Float32Array.from(c.no_obj_ptr), tpos, posPuntatore }
}

// Riquadro, baricentro e area della maschera (logit 128×128 nello spazio LATO×LATO), in pixel del video
export function riquadroMaschera(low, n, w, h) {
  let x1 = n, y1 = n, x2 = -1, y2 = -1, sx = 0, sy = 0, a = 0
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (low[y * n + x] > 0) {
        if (x < x1) x1 = x
        if (x > x2) x2 = x
        if (y < y1) y1 = y
        if (y > y2) y2 = y
        sx += x; sy += y; a++
      }
    }
  }
  if (!a) return null
  const kx = w / n, ky = h / n
  return {
    box: [x1 * kx, y1 * ky, (x2 + 1) * kx, (y2 + 1) * ky],
    x: (sx / a + 0.5) * kx,
    y: (sy / a + 0.5) * ky,
    area: a / (n * n),
  }
}

// sessioni: { encoder, decoder, memenc, memattn } con run(feeds) → Promise<{nome: {data, dims}}>
// tensore(tipo, dati, forma): costruttore dei tensori (ort.Tensor)
// misura dei tempi (solo per le prove): se prof è un oggetto, ci si somma il tempo di ogni passaggio
async function misura(prof, nome, f) {
  if (!prof) return f()
  const t = performance.now()
  const r = await f()
  prof[nome] = (prof[nome] || 0) + performance.now() - t
  return r
}

export class InseguitoreSam {
  constructor(sessioni, costanti, tensore) {
    this.s = sessioni
    this.k = costanti
    // sempre una copia: con i calcoli nel worker (proxy) i dati passati a run() vengono trasferiti e qui
    // resterebbero vuoti
    this.T = (dati, forma, tipo = 'float32') => tensore(tipo, dati.slice(), forma)
    this.cond = null
    this.mem = new Map()
    this.i = 0
    this.prof = null
  }

  // img: Float32Array (1,3,LATO,LATO) RGB 0..255
  async codifica(img) {
    const o = await misura(this.prof, 'encoder', () => this.s.encoder.run({ image: this.T(img, [1, 3, LATO, LATO]) }))
    return { f0: o.f0.data, f1: o.f1.data, f2: o.f2.data, pos: o.pos.data }
  }

  async teste(emb, F, coords, labels, n, multi) {
    const o = await misura(this.prof, 'decoder', () => this.s.decoder.run({
      emb: this.T(emb, [1, 256, G, G]), f0: this.T(F.f0, [1, 32, 4 * G, 4 * G]), f1: this.T(F.f1, [1, 64, 2 * G, 2 * G]),
      coords: this.T(coords, [1, n, 2]), labels: this.T(labels, [1, n], 'int32'),
    }))
    const iou = o.iou.data
    let k = 0
    if (multi) { k = 1; for (let j = 2; j < 4; j++) if (iou[j] > iou[k]) k = j }
    const lm = LATO / 4
    const low = o.masks.data.slice(k * lm * lm, (k + 1) * lm * lm)
    const punteggio = o.obj.data[0]
    const c = punteggio > 0 ? o.ptrs.data.slice(k * 256, (k + 1) * 256) : this.k.noPtr
    return { low, ptr: Float32Array.from(c), punteggio, iou: iou[k] }
  }

  async memorizza(F, low, punteggio) {
    const lm = LATO / 4
    const o = await misura(this.prof, 'memenc', () => this.s.memenc.run({ f2: this.T(F.f2, [1, 256, G, G]), low: this.T(low, [1, 1, lm, lm]), obj: this.T(Float32Array.of(punteggio), [1, 1]) }))
    return { feat: appiattisci(o.feat.data, 64), pos: appiattisci(o.pos.data, 64) }
  }

  // primo fotogramma: rettangolo [x1,y1,x2,y2] nello spazio LATO×LATO (oppure un punto [x,y])
  async inizia(F, prompt) {
    const emb = new Float32Array(F.f2)
    for (let c = 0; c < 256; c++) {
      const v = this.k.noMem[c]
      for (let p = 0; p < GG; p++) emb[c * GG + p] += v
    }
    const r = prompt.length === 4
      ? await this.teste(emb, F, Float32Array.from(prompt), Int32Array.of(2, 3), 2, false)
      : await this.teste(emb, F, Float32Array.from(prompt), Int32Array.of(1), 1, true)
    const m = await this.memorizza(F, r.low, r.punteggio)
    this.cond = { ...m, ptr: r.ptr, i: 0 }
    for (let p = 0; p < GG * 64; p++) this.cond.pos[p] += this.k.tpos[6][p % 64]
    this.mem = new Map()
    this.i = 0
    return r
  }

  async passo(F) {
    const i = this.i + 1
    const sp = [this.cond.feat], spp = [this.cond.pos]
    for (let tp = 1; tp < N_MEM; tp++) {
      const rel = N_MEM - tp
      const prev = this.mem.get(i - rel)
      if (!prev) continue
      sp.push(prev.feat)
      const pos = new Float32Array(prev.pos)
      const tpos = this.k.tpos[rel - 1]
      for (let p = 0; p < pos.length; p++) pos[p] += tpos[p % 64]
      spp.push(pos)
    }
    const dist = [i - this.cond.i]
    const ptrs = [this.cond.ptr]
    for (let d = 1; d < MAX_PUNTATORI; d++) {
      const m = this.mem.get(i - d)
      if (m) { dist.push(d); ptrs.push(m.ptr) }
    }
    const P = unisci(ptrs) // (n·4,1,64): ogni puntatore da 256 diventa 4 gettoni da 64
    const PP = new Float32Array(P.length)
    dist.forEach((d, j) => {
      const pp = this.k.posPuntatore(d)
      for (let q = 0; q < 4; q++) PP.set(pp, (j * 4 + q) * 64)
    })
    const ns = sp.length * GG, np = P.length / 64
    const o = await misura(this.prof, 'memattn', () => this.s.memattn.run({
      curr: this.T(appiattisci(F.f2, 256), [GG, 1, 256]), curr_pos: this.T(appiattisci(F.pos, 256), [GG, 1, 256]),
      mem_sp: this.T(unisci(sp), [ns, 1, 64]), pos_sp: this.T(unisci(spp), [ns, 1, 64]),
      mem_ptr: this.T(P, [np, 1, 64]), pos_ptr: this.T(PP, [np, 1, 64]),
    }))
    const emb = aImmagine(o.out.data)
    const r = await this.teste(emb, F, new Float32Array(2), Int32Array.of(-1), 1, true)
    if (r.punteggio > 0) {
      const m = await this.memorizza(F, r.low, r.punteggio)
      this.mem.set(i, { ...m, ptr: r.ptr })
      this.mem.delete(i - MAX_PUNTATORI)
      this.i = i
    }
    return r
  }
}

// Posizione del nuotatore al tempo t dalla traccia (punti ogni 0,2 s): interpolazione lineare tra i due
// punti vicini; null se lì il nuotatore non c'è o i punti sono troppo lontani.
export function guidaDa(traccia, distanzaMax = 0.5) {
  const pt = traccia.filter((r) => r.x != null)
  return (t) => {
    if (!pt.length || t < pt[0].t - 0.05 || t > pt[pt.length - 1].t + 0.05) return null
    let lo = 0, hi = pt.length - 1
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1
      if (pt[m].t <= t) lo = m
      else hi = m
    }
    const a = pt[lo], b = pt[hi]
    if (b.t - a.t > distanzaMax) return Math.abs(t - a.t) < 0.05 ? a : Math.abs(t - b.t) < 0.05 ? b : null
    const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0
    return { x: a.x + k * (b.x - a.x), y: a.y + k * (b.y - a.y) }
  }
}

// Primo momento in cui il nuotatore è sicuramente in acqua: sagoma distesa (larga almeno 2,5 volte l'altezza)
// per 3 punti di fila. Prima (in piedi sul blocco, in volo) il motore dei galleggianti sbaglia: vicino ai
// blocchi la prospettiva cambia troppo. null se non succede mai (es. ripresa dalla testata).
export function inizioInAcqua(traccia, rapporto = 2.5, diFila = 3) {
  let n = 0
  for (let i = 0; i < traccia.length; i++) {
    const b = traccia[i].box
    if (b && (b[2] - b[0]) >= rapporto * (b[3] - b[1])) {
      n++
      if (n >= diFila) return traccia[i - diFila + 1].t
    } else n = 0
  }
  return null
}

// Quota di pixel "pelle" dentro il riquadro del nuotatore (img: RGB a piani 0..255 di LATO×LATO, box in pixel del video).
// Fuori dall'acqua si vedono testa e braccia (parecchia pelle), sott'acqua quasi niente: serve a capire quando è in subacquea.
export function pelleNelRiquadro(img, box, w, h) {
  if (!box) return null
  const n = LATO * LATO
  const x1 = Math.max(0, Math.floor((box[0] * LATO) / w)), x2 = Math.min(LATO, Math.ceil((box[2] * LATO) / w))
  const y1 = Math.max(0, Math.floor((box[1] * LATO) / h)), y2 = Math.min(LATO, Math.ceil((box[3] * LATO) / h))
  let pelle = 0, tot = 0
  for (let y = y1; y < y2; y++) {
    for (let x = x1; x < x2; x++) {
      const p = y * LATO + x
      const r = img[p], g = img[n + p], b = img[2 * n + p]
      if (r > 90 && r > g * 1.08 && r > b * 1.15) pelle++
      tot++
    }
  }
  return tot ? pelle / tot : null
}
