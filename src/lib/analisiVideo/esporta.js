// Video con i dati sopra, creato sul dispositivo del coach (niente server). Si riproduce il tratto
// analizzato, si disegna ogni fotogramma con i riquadri su una tela e la si registra.
// Dura quanto il tratto (si registra in tempo reale).
import { disegnaRiquadri } from './overlay'
import { valoriAl } from './serie'

const FORMATI = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']

export const esportazionePossibile = () =>
  typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype

// coda: secondi in più alla fine, fermi sull'ultimo fotogramma (per il riepilogo): disegnaSopra(ctx, area, t, quota 0→1)
export async function esportaVideo({ url, da, a, serie, stile, disegnaSopra, coda = 0, onAvanzamento, annullato = () => false }) {
  const tipo = FORMATI.find((f) => MediaRecorder.isTypeSupported?.(f))
  if (!tipo) throw new Error('formato')
  const v = document.createElement('video')
  v.muted = true
  v.playsInline = true
  v.src = url
  await new Promise((ok, ko) => { v.onloadedmetadata = ok; v.onerror = ko })
  // almeno 1280 di larghezza (i video di WhatsApp sono piccoli e le scritte verrebbero sgranate), al massimo 1920
  const w = Math.max(1280, Math.min(v.videoWidth, 1920))
  const h = Math.round((v.videoHeight * w) / v.videoWidth)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  ctx.imageSmoothingQuality = 'high' // i video piccoli vengono ingranditi: meno scalettature
  const disegna = () => {
    ctx.drawImage(v, 0, 0, w, h)
    if (disegnaSopra) disegnaSopra(ctx, { x: 0, y: 0, w, h }, v.currentTime)
    else disegnaRiquadri(ctx, { x: 0, y: 0, w, h }, valoriAl(serie, v.currentTime, stile))
  }
  v.currentTime = da
  await new Promise((ok) => { v.onseeked = ok })
  disegna()
  const flusso = c.captureStream(30)
  // la qualità cresce con la grandezza del video: circa 8 Mbit/s i video piccoli, 12 il Full HD
  const reg = new MediaRecorder(flusso, { mimeType: tipo, videoBitsPerSecond: Math.max(8_000_000, w * h * 6) })
  const pezzi = []
  reg.ondataavailable = (e) => { if (e.data.size) pezzi.push(e.data) }
  const fermato = new Promise((ok) => { reg.onstop = ok })
  reg.start(250)
  // Si disegna a orologio e non con requestVideoFrameCallback: quello a volte non scatta su un video
  // che non sta in pagina, e il file veniva tutto fermo sul primo fotogramma senza nessun errore.
  const istanti = new Set()
  await new Promise((ok) => {
    let finito = false
    const fine = () => { if (!finito) { finito = true; v.pause(); ok() } }
    const passo = () => {
      if (finito) return
      disegna()
      istanti.add(v.currentTime)
      onAvanzamento?.(Math.min(1, (v.currentTime - da) / Math.max(0.1, a - da)))
      if (v.currentTime >= a || annullato()) { fine(); return }
      setTimeout(passo, 1000 / 30)
    }
    v.onended = fine
    v.play().then(() => passo()).catch(fine)
  })
  // meno di 10 immagini diverse al secondo = video a scatti o fermo: meglio dirlo che consegnarlo
  if (!annullato() && istanti.size < (a - da) * 10) {
    reg.stop()
    throw new Error('scatti')
  }
  // coda ferma sull'ultimo fotogramma: il riepilogo entra con la sua animazione
  if (coda > 0 && disegnaSopra && !annullato()) {
    const fermo = document.createElement('canvas')
    fermo.width = w
    fermo.height = h
    fermo.getContext('2d').drawImage(v, 0, 0, w, h)
    const tFine = v.currentTime
    const t0 = performance.now()
    await new Promise((ok) => {
      const giro = () => {
        const q = (performance.now() - t0) / 1000 / coda
        ctx.drawImage(fermo, 0, 0)
        disegnaSopra(ctx, { x: 0, y: 0, w, h }, tFine, Math.min(1, q * 1.4))
        if (q >= 1 || annullato()) { ok(); return }
        setTimeout(giro, 33)
      }
      giro()
    })
  }
  reg.stop()
  await fermato
  v.removeAttribute('src')
  v.load()
  if (annullato()) return null
  return { blob: new Blob(pezzi, { type: tipo.split(';')[0] }), estensione: tipo.includes('mp4') ? 'mp4' : 'webm' }
}
