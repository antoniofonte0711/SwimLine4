// Legge il foglio fotografato direttamente nel telefono: la foto non viene mandata né salvata da nessuna parte.
// Modelli PP-OCRv6 (Apache 2.0) in /modelli/lettura/, motore onnxruntime-web: vedi strumenti/lettura-foto/LEGGIMI.md
import { apriCache, scaricaConCache } from '../modelliTelefono'
import { decodifica, aLato, inRighe, righeVuote, senzaNumerini, trovaScritte } from './righe'

const BASE = '/modelli/lettura/'
const LATO = 960      // la foto intera, per trovare le scritte
const LATO_FOTO = 2000 // la foto da cui si ritagliano le scritte
const ALTEZZA = 48    // altezza di una scritta per il modello che legge

let promessa = null
const carica = (onAvanzamento) => (promessa ||= apri(onAvanzamento).catch((e) => { promessa = null; throw e }))

async function apri(onAvanzamento) {
  const ort = await import('onnxruntime-web/wasm')
  ort.env.wasm.numThreads = globalThis.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 4) : 1
  ort.env.wasm.proxy = true // i calcoli in un worker: la pagina resta reattiva
  const risposta = await fetch(BASE + 'indice.json', { cache: 'no-cache' })
  if (!risposta.ok) throw new Error('Lettore non trovato')
  const indice = await risposta.json()
  const cache = await apriCache('swimline4-lettura', indice.versione)
  let letti = 0
  const avanza = (n) => { letti += n; onAvanzamento?.(Math.min(1, letti / indice.byte)) }
  const sessione = async (f) => ort.InferenceSession.create(new Uint8Array(await scaricaConCache(cache, BASE + f, avanza)), { executionProviders: ['wasm'] })
  const trova = await sessione('trova.onnx')
  const leggi = await sessione('leggi.onnx')
  const usa = async (s, dati, forma) => (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', dati, forma) }))[s.outputNames[0]]
  return { trova: (d, f) => usa(trova, d, f), leggi: (d, f) => usa(leggi, d, f), segni: indice.segni }
}

function tela(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d', { willReadFrequently: true })
  x.imageSmoothingQuality = 'high'
  return [c, x]
}

// Pixel della tela nell'ordine che vogliono i modelli: canali separati, blu-verde-rosso
function tensore(x, w, h, media, scarto) {
  const p = x.getImageData(0, 0, w, h).data
  const n = w * h
  const out = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = (p[i * 4 + 2 - c] / 255 - media[c]) / scarto[c]
  return out
}

async function apriFoto(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode() // <img> raddrizza da sé le foto scattate col telefono girato
    // anche le foto piccole (arrivate da una chat) si portano a quella misura: si leggono meglio
    const k = Math.min(3, LATO_FOTO / Math.max(img.naturalWidth, img.naturalHeight))
    const [c, x] = tela(Math.max(1, Math.round(img.naturalWidth * k)), Math.max(1, Math.round(img.naturalHeight * k)))
    x.drawImage(img, 0, 0, c.width, c.height)
    return c
  } finally { URL.revokeObjectURL(url) }
}

// Da un file immagine alle righe scritte: [{ testo, sicurezza, vuotaDopo, lato, y, alta }]. onFase({ fase: 'scarico' | 'leggo', quanto: 0..1 })
// griglia: ogni riga porta anche i suoi pezzi con il posto sul foglio [{ testo, sicurezza, cx, cy, w, h }], compresi i numerini
// piccoli che nel testo non entrano (in un calendario sono i giorni)
export async function leggiFoto(file, onFase = () => {}, { griglia = false } = {}) {
  const foto = await apriFoto(file)
  onFase({ fase: 'scarico', quanto: 0 })
  const m = await carica((quanto) => onFase({ fase: 'scarico', quanto }))
  onFase({ fase: 'leggo', quanto: 0 })

  const k = Math.min(1, LATO / Math.max(foto.width, foto.height))
  const [W, H] = [foto.width, foto.height].map((v) => Math.max(32, Math.round((v * k) / 32) * 32))
  const [piccola, px] = tela(W, H)
  px.drawImage(foto, 0, 0, W, H)
  const mappa = await m.trova(tensore(px, W, H, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]), [1, 3, H, W])
  piccola.width = 0
  // i rettangoli tornano nelle misure della foto (W e H sono arrotondati: le due scale differiscono di poco)
  const [sx, sy] = [foto.width / W, foto.height / H]
  const scritte = trovaScritte(mappa.data, W, H).map((r) => ({ ...r, cx: r.cx * sx, cy: r.cy * sy, w: r.w * sx, h: r.h * sy }))
  const vere = new Set(senzaNumerini(scritte))
  const righe = inRighe(griglia ? scritte : [...vere])

  const vuote = righeVuote(righe)
  const lato = aLato(righe)
  const tutte = righe.flat().length
  let fatte = 0
  const lette = []
  for (const [n, riga] of righe.entries()) {
    const pezzi = []
    for (const r of riga) {
      const s = ALTEZZA / r.h
      const w = Math.max(16, Math.min(3200, Math.round(r.w * s)))
      const [, x] = tela(w, ALTEZZA)
      x.translate(w / 2, ALTEZZA / 2)
      x.scale(s, s)
      x.rotate(-r.ang)
      x.drawImage(foto, -r.cx, -r.cy)
      x.setTransform(1, 0, 0, 1, 0, 0)
      const o = await m.leggi(tensore(x, w, ALTEZZA, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]), [1, 3, ALTEZZA, w])
      pezzi.push({ ...decodifica(o.data, o.dims[1], o.dims[2], m.segni), vera: vere.has(r), cx: r.cx, cy: r.cy, w: r.w, h: r.h })
      onFase({ fase: 'leggo', quanto: ++fatte / tutte })
    }
    const scritti = pezzi.filter((p) => p.testo)
    const veri = scritti.filter((p) => p.vera)
    const testo = veri.map((p) => p.testo).join(' ')
    if (testo || (griglia && scritti.length)) lette.push({ testo, ...(griglia && { pezzi: scritti }), vuotaDopo: !!vuote[n], lato: !!lato[n], y: riga.reduce((s, r) => s + r.cy, 0) / riga.length, alta: Math.max(...riga.map((r) => r.h)), sicurezza: Math.min(...veri.map((p) => p.sicurezza)) })
  }
  return lette
}
