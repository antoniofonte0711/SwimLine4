// Segue il nuotatore in tutto il video con SAM 2: dal fotogramma dove il coach l'ha indicato fino alla fine,
// poi all'indietro fino all'inizio. Un fotogramma ogni 0,3 s: tra uno e l'altro la posizione
// si interpola (guidaDa). Il video resta nel browser.
import { InseguitoreSam, LATO, pelleNelRiquadro, riquadroMaschera } from './inseguitore'

// 3,3 fotogrammi al secondo: sul 50 m di prova tiene quanto 5 al secondo (96% dei riquadri uguali al riferimento) in un terzo di tempo in meno
export const PASSO_S = 0.3

function una(el, evento) {
  return new Promise((ok, ko) => {
    const via = () => { el.removeEventListener(evento, si); el.removeEventListener('error', no) }
    const si = () => { via(); ok() }
    const no = () => { via(); ko(new Error('video')) }
    el.addEventListener(evento, si)
    el.addEventListener('error', no)
  })
}

async function apriVideo(url) {
  const v = document.createElement('video')
  v.muted = true
  v.playsInline = true
  v.preload = 'auto'
  // dentro la pagina (invisibile), come in estrazione.js: su iPhone e iPad un video staccato non si carica
  v.setAttribute('aria-hidden', 'true')
  v.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none;z-index:-1'
  document.body.appendChild(v)
  v.src = url
  await una(v, 'loadedmetadata')
  return v
}

// fotogramma al tempo t → (1,3,LATO,LATO) RGB 0..255
function lettore(v) {
  const tela = document.createElement('canvas')
  tela.width = tela.height = LATO
  const c = tela.getContext('2d', { willReadFrequently: true })
  return async (t) => {
    if (Math.abs(v.currentTime - t) > 1e-3) {
      v.currentTime = t
      await una(v, 'seeked')
    }
    c.drawImage(v, 0, 0, LATO, LATO)
    const d = c.getImageData(0, 0, LATO, LATO).data
    const n = LATO * LATO
    const out = new Float32Array(3 * n)
    for (let p = 0, q = 0; p < n; p++, q += 4) {
      out[p] = d[q]
      out[n + p] = d[q + 1]
      out[2 * n + p] = d[q + 2]
    }
    return out
  }
}

// modello: da caricaModello(); prompt: { box: [x1,y1,x2,y2] } oppure { punto: [x,y] } in pixel del video
// Ritorna la traccia [{ t, x, y, box, area, punteggio }] (x null dove il nuotatore non c'è), in ordine di tempo.
export async function seguiNuotatore(url, { t0, prompt, modello, onAvanzamento, annullato = () => false, prof = null }) {
  const v = await apriVideo(url)
  try {
    const w = v.videoWidth, h = v.videoHeight, durata = v.duration
    const leggi = lettore(v)
    const kx = LATO / w, ky = LATO / h
    const p = prompt.box
      ? [prompt.box[0] * kx, prompt.box[1] * ky, prompt.box[2] * kx, prompt.box[3] * ky]
      : [prompt.punto[0] * kx, prompt.punto[1] * ky]
    const fine = Math.max(0, durata - 0.05)
    const avanti = [], indietro = []
    for (let t = t0; t <= fine + 1e-6; t += PASSO_S) avanti.push(+t.toFixed(3))
    for (let t = t0 - PASSO_S; t >= -1e-6; t -= PASSO_S) indietro.push(Math.max(0, +t.toFixed(3)))
    let totale = avanti.length + indietro.length
    let fatti = 0
    const traccia = []
    for (const [tempi, primo] of [[avanti, true], [indietro, false]]) {
      if (!tempi.length) continue
      const ins = new InseguitoreSam(modello.sessioni, modello.costanti, modello.tensore)
      ins.prof = prof
      if (!primo) {
        // all'indietro si riparte dal fotogramma indicato dal coach
        await ins.inizia(await ins.codifica(await leggi(t0)), p)
      }
      let persi = 0
      for (let j = 0; j < tempi.length; j++) {
        if (annullato()) return null
        const t = tempi[j]
        const tl = performance.now()
        const img = await leggi(t)
        if (prof) prof.lettura = (prof.lettura || 0) + performance.now() - tl
        const F = await ins.codifica(img)
        const r = primo && j === 0 ? await ins.inizia(F, p) : await ins.passo(F)
        const q = r.punteggio > 0 ? riquadroMaschera(r.low, LATO / 4, w, h) : null
        traccia.push(q ? { t, ...q, punteggio: r.punteggio, pelle: pelleNelRiquadro(img, q.box, w, h) } : { t, x: null, y: null, box: null, area: 0, punteggio: r.punteggio })
        fatti++
        // all'indietro, dopo 6 fotogrammi di fila senza nuotatore (prima del tuffo non c'è in acqua) ci si ferma
        persi = q ? 0 : persi + 1
        if (!primo && persi >= 6) { totale -= tempi.length - j - 1; break }
        onAvanzamento?.(Math.min(1, fatti / totale))
      }
    }
    traccia.sort((a, b) => a.t - b.t)
    return { traccia, w, h, durata }
  } finally {
    v.pause()
    v.removeAttribute('src')
    v.load()
    v.remove()
  }
}
