// Video finto di due vasche (25 + 25) per provare la scheda delle vasche, con la verità nota.
// Camera ferma che vede tutta la corsia; bip del "Via" a 2 s. Nessun dato reale.
// Uso: app col finto database, pagina /analisi-video, poi in console:
//   (await import('/strumenti/analisi-video/finto-vasche.js')).carica()
import { creaScena } from '../../src/lib/analisiVideo/sintetico.js'

const V = 1.5 // m/s
const PARTE = 0.4, ARRIVA = 24.6 // dove sta il centro del nuotatore ai due muri
const via = 2, movimento = 2.7
const muro1 = movimento + (ARRIVA - PARTE) / V
const muro2 = muro1 + (ARRIVA - PARTE) / V
export const VERITA = {
  via, movimento,
  muri: [muro1, muro2],
  uscite: [{ t: movimento + 4, d: PARTE + 4 * V }, { t: muro1 + 4, d: ARRIVA - 4 * V }],
  bracciate: [7.2, 8.5, 9.9, 11, 12.6, 13.9, 15, 16.4, 17.6, 23.4, 24.9, 26.1, 27.7, 29, 30.2, 31.8, 33.1],
  velocita: V,
  durata: muro2 + 2,
}

export const scena = () => creaScena({
  w: 640, h: 360, camera: 'ferma', disegno: 'stefano', zoom: 0.37, prospettiva: 0, partenza: PARTE,
  velocita: (t) => (t < movimento || t >= muro2 ? 0 : t < muro1 ? V : -V),
  subacquee: [[movimento, VERITA.uscite[0].t], [muro1, VERITA.uscite[1].t]],
  bracciate: VERITA.bracciate,
})

export async function registra(avanzamento = () => {}) {
  const s = scena()
  const tela = document.createElement('canvas')
  tela.width = s.w
  tela.height = s.h
  const ctx = tela.getContext('2d')
  const disegna = (t) => ctx.putImageData(new ImageData(s.fotogramma(t).data, s.w, s.h), 0, 0)
  disegna(0)

  const audio = new AudioContext()
  await audio.resume()
  const uscita = audio.createMediaStreamDestination()
  const nota = audio.createOscillator()
  const volume = audio.createGain()
  nota.frequency.value = 900
  volume.gain.value = 0
  nota.connect(volume).connect(uscita)
  nota.start()
  volume.gain.setValueAtTime(0.4, audio.currentTime + via)
  volume.gain.setValueAtTime(0, audio.currentTime + via + 0.3)

  const flusso = new MediaStream([...tela.captureStream(30).getVideoTracks(), ...uscita.stream.getAudioTracks()])
  const reg = new MediaRecorder(flusso, { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 5_000_000 })
  const pezzi = []
  reg.ondataavailable = (e) => { if (e.data.size) pezzi.push(e.data) }
  const fine = new Promise((ok) => { reg.onstop = ok })
  reg.start(500)
  const t0 = performance.now()
  await new Promise((ok) => {
    const passo = () => {
      const t = (performance.now() - t0) / 1000
      if (t >= VERITA.durata) { ok(); return }
      disegna(t)
      avanzamento(t / VERITA.durata)
      setTimeout(passo, 25)
    }
    passo()
  })
  reg.stop()
  await fine
  await audio.close()
  return new File(pezzi, 'finto-due-vasche.webm', { type: 'video/webm' })
}

// Segna tutto da solo usando i VERI tasti della pagina (riferimenti toccati in modo perfetto): per controllare
// che la scheda mostri la verità. Il video dev'essere già aperto.
export async function segnaTutto() {
  const attesa = (ms = 120) => new Promise((ok) => setTimeout(ok, ms))
  const tasto = (nome) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(nome))
  const video = document.querySelector('video')
  const vaiA = async (t) => { video.currentTime = t; await new Promise((ok) => { video.onseeked = ok }); await attesa() }
  const tocca = async (x, y) => {
    const strato = document.querySelector('[aria-label="Tocca il nuotatore da seguire"]')
    const b = video.getBoundingClientRect()
    const k = Math.min(b.width / video.videoWidth, b.height / video.videoHeight)
    strato.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: b.left + (b.width - video.videoWidth * k) / 2 + x * k, clientY: b.top + (b.height - video.videoHeight * k) / 2 + y * k }))
    await attesa(250)
  }
  const s = scena()
  const colonna = (d, f) => s.w / 2 + f.k * (d - 12.5)
  tasto('Vasche').click()
  await attesa(500)
  for (const [d, lato] of [[0, 0], [5, 0], [12.5, 0], [20, 0], [25, 0], [0, 1], [25, 1]]) {
    const f = s.file[lato ? 2 : 1]
    await tocca(colonna(d, f), f.y)
  }
  const momenti = [
    ['Via', VERITA.via], ['Si muove', VERITA.movimento],
    ...VERITA.bracciate.map((t) => ['Bracciata', t]), ...VERITA.muri.map((t) => ['Tocca il muro', t]),
  ].sort((a, b) => a[1] - b[1])
  for (const [nome, t] of momenti) { await vaiA(t); tasto(nome).click(); await attesa() }
  for (const u of VERITA.uscite) {
    await vaiA(u.t)
    tasto('Esce').click()
    await attesa(250)
    await tocca(s.w / 2 + s.kNuotatore * (u.d - 12.5), s.yNuotatore)
  }
}

// Registra il video e lo mette nel selettore della pagina, come se lo avesse scelto il coach
export async function carica() {
  const file = await registra((p) => { window.__finto = p })
  const campo = document.querySelector('input[type=file]')
  const dt = new DataTransfer()
  dt.items.add(file)
  campo.files = dt.files
  campo.dispatchEvent(new Event('change', { bubbles: true }))
  window.__fintoFile = file
  window.__finto = 1
  return file.size
}
