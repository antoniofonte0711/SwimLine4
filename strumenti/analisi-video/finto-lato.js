// Video finto di due vasche (25 + 25) ripreso da BORDO VASCA, di lato e dall'alto in prospettiva, con la verità nota.
// Telefono fermo che vede tutta la corsia; bip del "Via" a 2 s; partenza dall'acqua spingendo dal muro.
// Nessun dato reale. Uso: app col finto database, pagina /analisi-video, poi in console:
//   const m = await import('/strumenti/analisi-video/finto-lato.js'); await m.carica(); await m.segnaTutto()

const W = 1280, H = 720
const V = 1.5 // m/s
const TESTA_PARTE = 0.5, TESTA_ARRIVA = 24.4 // dove sta la testa ai due muri (la mano tocca il muro davanti)
const via = 2, movimento = 2.7
const muro1 = movimento + (TESTA_ARRIVA - TESTA_PARTE) / V
const muro2 = muro1 + (TESTA_ARRIVA - TESTA_PARTE) / V
export const VERITA = {
  via, movimento,
  muri: [muro1, muro2],
  uscite: [{ t: movimento + 4, d: TESTA_PARTE + 4 * V }, { t: muro1 + 4, d: TESTA_ARRIVA - 4 * V }],
  bracciate: [7.2, 8.5, 9.9, 11, 12.6, 13.9, 15, 16.4, 17.6, 23.4, 24.9, 26.1, 27.7, 29, 30.2, 31.8, 33.1],
  velocita: V,
  durata: muro2 + 2.5,
}

// Prospettiva: y = metri di traverso (0 = corda dietro, 2,5 = corda davanti, il telefono sta oltre la corda davanti)
const ORIZZONTE = 150, C = 470, K0 = 46
const prof = (y) => 1 + 0.12 * (2.5 - y)
const LONTANO = -9, VICINO = 3.2 // bordi della vasca, in metri di traverso
export const punto = (d, y) => {
  const z = prof(y)
  return { x: W / 2 + (K0 / z) * (d - 12.5), y: ORIZZONTE + C / z, k: K0 / z }
}

export function testa(t) {
  if (t < movimento) return { d: TESTA_PARTE, verso: 1 }
  if (t < muro1) return { d: TESTA_PARTE + (t - movimento) * V, verso: 1 }
  if (t < muro2) return { d: TESTA_ARRIVA - (t - muro1) * V, verso: -1 }
  return { d: TESTA_PARTE, verso: -1 }
}
const sottAcqua = (t) => (t >= movimento && t < VERITA.uscite[0].t) || (t >= muro1 && t < VERITA.uscite[1].t)

// rumore riproducibile
function generatore(seme) {
  let s = seme >>> 0 || 1
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

function corda(ctx, y, t) {
  for (let d = 0.06; d < 25; d += 0.13) {
    const p = punto(d, y)
    const colore = d < 5 || d >= 20 ? (Math.floor(d / 0.13) % 2 ? '#d62828' : '#f4f4f4') : (Math.floor(d / 0.13) % 2 ? '#1d4ed8' : '#f4f4f4')
    const su = Math.sin(d * 2.7 + t * 3) * 1.2
    ctx.fillStyle = colore
    ctx.beginPath()
    ctx.ellipse(p.x, p.y + su, p.k * 0.06, p.k * 0.07, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

function sfondo(ctx, t, rnd) {
  // tribuna e muro lontano
  const acqua0 = punto(0, LONTANO).y, acqua1 = punto(0, VICINO).y
  const g = ctx.createLinearGradient(0, 0, 0, acqua0)
  g.addColorStop(0, '#cfd6dd')
  g.addColorStop(1, '#9aa7b3')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, acqua0)
  for (let i = 0; i < 9; i++) { ctx.fillStyle = i % 2 ? '#8796a3' : '#a3b0bb'; ctx.fillRect(0, 60 + i * 26, W, 13) }
  ctx.fillStyle = '#e8edf1'
  ctx.fillRect(0, acqua0 - 22, W, 22)
  // acqua
  const a = ctx.createLinearGradient(0, acqua0, 0, acqua1)
  a.addColorStop(0, '#2b7fb8')
  a.addColorStop(1, '#1f9ad1')
  ctx.fillStyle = a
  ctx.fillRect(0, acqua0, W, acqua1 - acqua0)
  // riga scura sul fondo in mezzo alla corsia (si vede spostata dall'acqua)
  const r0 = punto(2, 1.25), r1 = punto(23, 1.25)
  ctx.strokeStyle = 'rgba(10, 30, 70, 0.45)'; ctx.lineWidth = 9
  ctx.beginPath(); ctx.moveTo(r0.x, r0.y + 14); ctx.lineTo(r1.x, r1.y + 14); ctx.stroke()
  for (const d of [2, 23]) {
    const p = punto(d, 0.7), q = punto(d, 1.8)
    ctx.beginPath(); ctx.moveTo(p.x, p.y + 14); ctx.lineTo(q.x, q.y + 14); ctx.stroke()
  }
  // onde e riflessi
  ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = 2
  for (let i = 0; i < 28; i++) {
    const y = acqua0 + 6 + i * 11
    ctx.beginPath()
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, y + Math.sin(x * 0.02 + t * 2 + i) * 3)
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  for (let i = 0; i < 70; i++) ctx.fillRect(rnd() * W, acqua0 + rnd() * (acqua1 - acqua0), 4, 1.5)
  // pareti di fondo ai due lati (muri delle testate)
  for (const d of [0, 25]) {
    const p = punto(d, LONTANO), q = punto(d, VICINO)
    const fuori = d === 0 ? -400 : W + 400
    ctx.fillStyle = '#dfe6ea'
    ctx.beginPath()
    ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.lineTo(fuori, q.y); ctx.lineTo(fuori, p.y); ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#7b8a95'; ctx.lineWidth = 3
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke()
  }
  // corde: corsia lontana, la nostra (dietro e davanti)
  for (const y of [-7.5, -5, -2.5, 0, 2.5]) corda(ctx, y, t)
  // bordo vasca vicino al telefono
  const b = acqua1
  ctx.fillStyle = '#c9ccc8'
  ctx.fillRect(0, b, W, H - b)
  ctx.fillStyle = '#eef0ec'
  ctx.fillRect(0, b, W, 12)
  ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = 1
  for (let x = 0; x < W; x += 60) { ctx.beginPath(); ctx.moveTo(x, b + 12); ctx.lineTo(x - 30, H); ctx.stroke() }
}

// Nuotatore visto di lato: testa e schiena fuori dall'acqua, braccio che recupera sopra l'acqua
function nuotatore(ctx, d, verso, y, t, { sotto, bracciate, cuffia, inizioNuoto, fermo }, rnd) {
  const p = punto(d, y)
  const k = p.k
  const sx = (m) => p.x - verso * m * k // m metri dietro la testa
  const sotto2 = sotto ? 13 : 0
  ctx.save()
  ctx.globalAlpha = sotto ? 0.5 : 1
  // gambe che battono
  const batti = fermo ? 0 : Math.sin(t * 14) * k * 0.08
  ctx.strokeStyle = '#d9a184'; ctx.lineCap = 'round'; ctx.lineWidth = k * 0.13
  ctx.beginPath(); ctx.moveTo(sx(1.0), p.y + sotto2); ctx.lineTo(sx(1.75), p.y + sotto2 + batti); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(sx(1.0), p.y + sotto2); ctx.lineTo(sx(1.75), p.y + sotto2 - batti); ctx.stroke()
  // corpo
  ctx.fillStyle = '#e0aa8c'
  ctx.beginPath(); ctx.ellipse(sx(0.6), p.y + sotto2, k * 0.48, k * 0.12, 0, 0, Math.PI * 2); ctx.fill()
  // costume
  ctx.fillStyle = '#111827'
  ctx.beginPath(); ctx.ellipse(sx(0.95), p.y + sotto2, k * 0.14, k * 0.11, 0, 0, Math.PI * 2); ctx.fill()
  // testa con cuffia
  ctx.fillStyle = cuffia
  ctx.beginPath(); ctx.arc(sx(0.02), p.y + sotto2 - k * 0.03, k * 0.11, 0, Math.PI * 2); ctx.fill()
  // braccia
  ctx.strokeStyle = '#e0aa8c'; ctx.lineWidth = k * 0.08
  const spalla = { x: sx(0.25), y: p.y + sotto2 - k * 0.04 }
  const L = k * 0.68
  if (sotto || fermo) {
    // in subacquea braccia distese davanti
    ctx.beginPath(); ctx.moveTo(spalla.x, spalla.y); ctx.lineTo(spalla.x + verso * L * 1.05, spalla.y + 2); ctx.stroke()
  } else {
    const dopo = bracciate.find((b) => b > t)
    const prima = Math.max(inizioNuoto, ...bracciate.filter((b) => b <= t))
    const quota = dopo ? Math.min(1, (t - prima) / (dopo - prima)) : 1
    // braccio che recupera: da dietro, sopra l'acqua, fino a entrare davanti
    const ang = Math.PI * (1 - quota)
    const mano = { x: spalla.x + verso * Math.cos(ang) * L, y: spalla.y - Math.sin(ang) * L * 0.85 }
    ctx.beginPath(); ctx.moveTo(spalla.x, spalla.y); ctx.lineTo(mano.x, mano.y); ctx.stroke()
    // l'altro braccio tira sott'acqua
    ctx.globalAlpha = 0.45
    const ang2 = Math.PI * quota * 0.9
    ctx.beginPath(); ctx.moveTo(spalla.x, spalla.y); ctx.lineTo(spalla.x + verso * Math.cos(ang2) * L, spalla.y + Math.sin(ang2) * L * 0.5); ctx.stroke()
    ctx.globalAlpha = 1
    // schizzo quando entra la mano, e schiuma dei piedi
    const entrata = bracciate.find((b) => t >= b && t < b + 0.3)
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    if (entrata !== undefined) {
      const ex = spalla.x + verso * L
      for (let i = 0; i < 40; i++) ctx.fillRect(ex + (rnd() - 0.5) * k * 0.5, spalla.y - rnd() * k * 0.35 * (1 - (t - entrata) / 0.3), 3, 3)
    }
    for (let i = 0; i < 30; i++) ctx.fillRect(sx(1.6) + (rnd() - 0.5) * k * 0.5, p.y - rnd() * k * 0.12, 3, 2)
  }
  ctx.restore()
  if (sotto) {
    // bollicine sopra il nuotatore in subacquea
    ctx.fillStyle = 'rgba(255,255,255,0.55)'
    for (let i = 0; i < 12; i++) ctx.fillRect(sx(1.7 * rnd()), p.y - 2 + (rnd() - 0.5) * 6, 2, 2)
  }
}

export function disegna(ctx, t, rnd = generatore(Math.floor(t * 30) + 7)) {
  sfondo(ctx, t, rnd)
  // un altro nuotatore nella corsia lontana, nell'altro verso
  const dAltro = 22 - 1.25 * t
  if (dAltro > 0.5) {
    const ritmo = Array.from({ length: 40 }, (_, i) => 0.3 + i * 0.75)
    nuotatore(ctx, dAltro, -1, -1.25, t, { sotto: false, bracciate: ritmo, cuffia: '#dc2626', inizioNuoto: 0 }, rnd)
  }
  const { d, verso } = testa(t)
  nuotatore(ctx, d, verso, 1.25, t, {
    sotto: sottAcqua(t), bracciate: VERITA.bracciate, cuffia: '#facc15',
    inizioNuoto: t < muro1 ? VERITA.uscite[0].t : VERITA.uscite[1].t, fermo: t < movimento || t >= muro2,
  }, rnd)
}

export async function registra(avanzamento = () => {}) {
  const tela = document.createElement('canvas')
  tela.width = W
  tela.height = H
  const ctx = tela.getContext('2d')
  disegna(ctx, 0)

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
  const reg = new MediaRecorder(flusso, { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 8_000_000 })
  const pezzi = []
  reg.ondataavailable = (e) => { if (e.data.size) pezzi.push(e.data) }
  const fine = new Promise((ok) => { reg.onstop = ok })
  reg.start(500)
  const t0 = performance.now()
  await new Promise((ok) => {
    const passo = () => {
      const t = (performance.now() - t0) / 1000
      if (t >= VERITA.durata) { ok(); return }
      disegna(ctx, t)
      avanzamento(t / VERITA.durata)
      setTimeout(passo, 20)
    }
    passo()
  })
  reg.stop()
  await fine
  await audio.close()
  return new File(pezzi, 'finto-lato-due-vasche.webm', { type: 'video/webm' })
}

// Segna tutto usando i VERI tasti della pagina, con i riferimenti toccati dove sono davvero
export async function segnaTutto() {
  const attesa = (ms = 120) => new Promise((ok) => setTimeout(ok, ms))
  const tasto = (nome) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(nome))
  const video = document.querySelector('video')
  const vaiA = async (t) => { video.currentTime = t; await new Promise((ok) => { video.onseeked = ok }); await attesa() }
  const tocca = async ({ x, y }) => {
    const strato = document.querySelector('[aria-label="Tocca il nuotatore da seguire"]')
    const b = video.getBoundingClientRect()
    const k = Math.min(b.width / video.videoWidth, b.height / video.videoHeight)
    strato.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: b.left + (b.width - video.videoWidth * k) / 2 + x * k, clientY: b.top + (b.height - video.videoHeight * k) / 2 + y * k }))
    await attesa(250)
  }
  tasto('Vasche').click()
  await attesa(500)
  for (const [d, lato] of [[0, 0], [5, 0], [12.5, 0], [20, 0], [25, 0], [0, 1], [25, 1]]) await tocca(punto(d, lato ? 2.5 : 0))
  const momenti = [
    ['Via', VERITA.via], ['Si muove', VERITA.movimento],
    ...VERITA.bracciate.map((t) => ['Bracciata', t]), ...VERITA.muri.map((t) => ['Tocca il muro', t]),
  ].sort((a, b) => a[1] - b[1])
  for (const [nome, t] of momenti) { await vaiA(t); tasto(nome).click(); await attesa() }
  for (const u of VERITA.uscite) {
    await vaiA(u.t)
    tasto('Esce').click()
    await attesa(250)
    await tocca(punto(u.d, 1.25))
  }
}

// Punto da toccare per "Calcola la velocità" (il nuotatore al secondo t)
export const nuotatoreAl = (t) => punto(testa(t).d - testa(t).verso * 0.6, 1.25)

// Registra il video e lo mette nel selettore della pagina, come se lo avesse scelto il coach
export async function carica() {
  const file = await registra((p) => { window.__finto = p })
  const campo = document.querySelector('input[type=file]')
  const dt = new DataTransfer()
  dt.items.add(file)
  campo.files = dt.files
  campo.dispatchEvent(new Event('change', { bubbles: true }))
  window.__fintoFile = file
  return file.size
}
