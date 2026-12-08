// Disegno della scheda delle vasche (schema di Antonio dell'8/12/2026): riquadri in alto, zone dei 5 m e metà
// vasca sulla corsia, linea verde della subacquea. Un solo disegno per schermo, screenshot e video scaricato.
import { scriviCronometro } from './vasche'

const DISPLAY = '"Bricolage Grotesque", Figtree, system-ui, sans-serif'
const virgola = (v, n) => (Number.isFinite(v) ? v.toFixed(n).replace('.', ',') : '—')

function tondo(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function testo(ctx, s, x, y, { dim, peso = 700, colore = '#fff', max }) {
  ctx.font = `${peso} ${dim}px ${DISPLAY}`
  ctx.fillStyle = colore
  ctx.fillText(s, x, y, max)
}

function riquadro(ctx, x, y, w, h, u, etichetta, valore, unita, sotto) {
  tondo(ctx, x, y, w, h, 10 * u)
  ctx.fillStyle = 'rgba(10, 26, 47, 0.78)'
  ctx.fill()
  const sx = x + 10 * u
  testo(ctx, etichetta.toUpperCase(), sx, y + 17 * u, { dim: 10 * u, colore: 'rgba(255,255,255,0.72)', max: w - 16 * u })
  testo(ctx, valore, sx, y + 45 * u, { dim: 26 * u, peso: 800, max: w - 36 * u })
  if (unita && valore !== '—') {
    ctx.font = `800 ${26 * u}px ${DISPLAY}`
    const wv = Math.min(ctx.measureText(valore).width, w - 36 * u)
    testo(ctx, unita, sx + wv + 4 * u, y + 45 * u, { dim: 11 * u, colore: 'rgba(255,255,255,0.72)' })
  }
  if (sotto) testo(ctx, sotto, sx, y + 61 * u, { dim: 11 * u, colore: '#fbbf24', max: w - 16 * u })
}

// Riquadro del tempo: reazione, cronometro che corre e i parziali di ogni vasca (gli ultimi 4)
function riquadroTempo(ctx, x, y, w, u, scheda) {
  const righe = scheda.parziali.slice(-4)
  const h = (74 + righe.length * 16) * u
  tondo(ctx, x, y, w, h, 10 * u)
  ctx.fillStyle = 'rgba(10, 26, 47, 0.78)'
  ctx.fill()
  const sx = x + 10 * u
  testo(ctx, `REAZIONE ${scheda.reazione === null ? '—' : scriviCronometro(scheda.reazione)}`, sx, y + 17 * u, { dim: 11 * u, colore: '#7dd3fc', max: w - 16 * u })
  testo(ctx, scheda.cronometro === null ? '—' : scriviCronometro(scheda.cronometro), sx, y + 49 * u, { dim: 28 * u, peso: 800, max: w - 16 * u })
  testo(ctx, scheda.arrivato ? 'ARRIVO' : `VASCA ${scheda.vasca}`, sx, y + 66 * u, { dim: 10 * u, colore: 'rgba(255,255,255,0.6)' })
  righe.forEach((p, i) => {
    const s = `${p.n}ª  ${p.tempo === null ? '—' : scriviCronometro(p.tempo)}${p.n > 1 && p.totale !== null ? `  (${scriviCronometro(p.totale)})` : ''}`
    testo(ctx, s, sx, y + (84 + i * 16) * u, { dim: 12 * u, colore: '#fff', max: w - 16 * u })
  })
}

// area = tutto lo spazio disegnabile; margineAlto = fascia occupata in alto dai comandi dello schermo
export function disegnaRiquadriVasche(ctx, area, scheda, velocita = {}, { margineAlto = 0 } = {}) {
  const stretto = area.w < 640
  const u = stretto ? Math.min(1, area.w / 375) : Math.min(1.5, Math.max(0.85, area.w / 1100))
  const m = 8 * u
  const x0 = area.x + m
  const y0 = area.y + m + margineAlto
  const hQ = 68 * u
  const ultima = scheda.parziali[scheda.parziali.length - 1]
  const quadri = [
    ['Bracciate', String(scheda.bracciate), '', ultima ? `vasca ${ultima.n}: ${ultima.bracciate} tot` : ''],
    ['Subacquea', scheda.subacquea ? virgola(scheda.subacquea.metri, 1) : '—', 'm', ''],
    ['Vel. media', virgola(velocita.media, 2), 'm/s', ''],
    // sul video finto con camera ferma sbaglia anche di 0,5 m/s: finché un video vero non la conferma è "in prova"
    ['Vel. istantanea', virgola(velocita.istantanea, 2), 'm/s', Number.isFinite(velocita.istantanea) ? 'in prova' : ''],
  ]
  ctx.save()
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  if (stretto) {
    // telefono: il tempo a sinistra, gli altri quattro in due colonne a destra
    const wT = (area.w - 3 * m) * 0.4
    const wQ = (area.w - wT - 4 * m) / 2
    riquadroTempo(ctx, x0, y0, wT, u, scheda)
    quadri.forEach((q, i) => riquadro(ctx, x0 + wT + m + (i % 2) * (wQ + m), y0 + Math.floor(i / 2) * (hQ + m), wQ, hQ, u, ...q))
  } else {
    riquadroTempo(ctx, x0, y0, 180 * u, u, scheda)
    const wQ = 132 * u
    const inizio = area.x + area.w - m - quadri.length * wQ - (quadri.length - 1) * m
    quadri.forEach((q, i) => riquadro(ctx, inizio + i * (wQ + m), y0, wQ, hQ, u, ...q))
  }
  ctx.restore()
}

// Segni sulla corsia. punto(d) → { x, y } sullo schermo a d metri dal muro di partenza, o null.
export function disegnaCorsia(ctx, punto, scheda, vasca = 25) {
  const linea = (da, a, colore, spessore, scarto = 0) => {
    const p = punto(da), q = punto(a)
    if (!p || !q) return null
    ctx.beginPath()
    ctx.moveTo(p.x, p.y + scarto)
    ctx.lineTo(q.x, q.y + scarto)
    ctx.strokeStyle = colore
    ctx.lineWidth = spessore
    ctx.stroke()
    return { x: q.x, y: q.y + scarto }
  }
  const tacca = (p, alta, colore) => {
    if (!p) return
    ctx.beginPath()
    ctx.moveTo(p.x, p.y - alta)
    ctx.lineTo(p.x, p.y + alta)
    ctx.strokeStyle = colore
    ctx.lineWidth = 3
    ctx.stroke()
  }
  ctx.save()
  ctx.lineCap = 'round'
  // primi 5 m da ogni muro e metà vasca (rettangoli arancioni dello schema)
  linea(0, 5, 'rgba(249, 115, 22, 0.85)', 4)
  linea(vasca - 5, vasca, 'rgba(249, 115, 22, 0.85)', 4)
  tacca(punto(vasca / 2), 14, '#f97316')
  const s = scheda?.subacquea
  if (s && s.metri > 0.1) {
    const fine = linea(s.muro, s.arrivo, '#22c55e', 7, 12)
    const inizio = punto(s.muro)
    if (inizio) tacca({ x: inizio.x, y: inizio.y + 12 }, 10, '#0a1a2f')
    if (fine) {
      tacca(fine, 14, '#0a1a2f')
      ctx.font = `800 16px ${DISPLAY}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.lineWidth = 4
      ctx.strokeStyle = 'rgba(10, 26, 47, 0.85)'
      const scritta = `${virgola(s.metri, 1)} m`
      ctx.strokeText(scritta, fine.x, fine.y + 16)
      ctx.fillStyle = s.finita ? '#4ade80' : '#fff'
      ctx.fillText(scritta, fine.x, fine.y + 16)
    }
  }
  ctx.restore()
}
