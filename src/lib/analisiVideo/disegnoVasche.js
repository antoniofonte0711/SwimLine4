// Disegno della scheda delle vasche: riquadri in alto, linea verde della subacquea sulla corsia e riepilogo
// finale. Un solo disegno per schermo, screenshot e video scaricato. Le animazioni dipendono solo dal tempo
// del video (non dall'orologio): così il video scaricato è uguale a quello che si vede.
import { scriviCronometro } from './vasche'

const DISPLAY = '"Bricolage Grotesque", Figtree, system-ui, sans-serif'
const virgola = (v, n) => (Number.isFinite(v) ? v.toFixed(n).replace('.', ',') : '—')
const tra = (x) => Math.max(0, Math.min(1, x))
const morbido = (x) => { const q = tra(x); return 1 - (1 - q) ** 3 }

const COLORI = { tempo: '#38bdf8', bracciate: '#fbbf24', subacquea: '#4ade80', media: '#60a5fa', massima: '#f472b6' }

function tondo(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function testo(ctx, s, x, y, { dim, peso = 700, colore = '#fff', max, allinea = 'left' }) {
  ctx.font = `${peso} ${dim}px ${DISPLAY}`
  ctx.fillStyle = colore
  ctx.textAlign = allinea
  ctx.fillText(s, x, y, max)
  ctx.textAlign = 'left'
}

// Fondo "vetro": sfumatura scura, bordo sottile, ombra e una barretta colorata in alto
function vetro(ctx, x, y, w, h, u, accento, luce = 0) {
  ctx.save()
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
  ctx.shadowBlur = 14 * u
  ctx.shadowOffsetY = 4 * u
  tondo(ctx, x, y, w, h, 12 * u)
  const g = ctx.createLinearGradient(x, y, x, y + h)
  g.addColorStop(0, 'rgba(18, 36, 64, 0.86)')
  g.addColorStop(1, 'rgba(6, 16, 32, 0.70)')
  ctx.fillStyle = g
  ctx.fill()
  ctx.restore()
  ctx.save()
  tondo(ctx, x, y, w, h, 12 * u)
  ctx.clip()
  // riflesso in alto e bagliore quando un numero cambia
  const r = ctx.createLinearGradient(x, y, x, y + h * 0.5)
  r.addColorStop(0, `rgba(255,255,255,${0.10 + 0.25 * luce})`)
  r.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = r
  ctx.fillRect(x, y, w, h * 0.5)
  const a = ctx.createLinearGradient(x, 0, x + w, 0)
  a.addColorStop(0, accento)
  a.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = a
  ctx.fillRect(x, y, w, 3 * u)
  ctx.restore()
  tondo(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 12 * u)
  ctx.strokeStyle = luce > 0 ? accento : 'rgba(255,255,255,0.12)'
  ctx.globalAlpha = luce > 0 ? 0.4 + 0.6 * luce : 1
  ctx.lineWidth = 1.2 * u
  ctx.stroke()
  ctx.globalAlpha = 1
}

// Numero che "salta" quando cambia: scala 1,18 → 1 in un quarto di secondo
function numero(ctx, s, x, y, dim, salto, max) {
  const k = 1 + 0.18 * (1 - morbido(salto))
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(k, k)
  testo(ctx, s, 0, 0, { dim, peso: 800, max })
  ctx.restore()
}

function riquadro(ctx, x, y, w, h, u, { etichetta, valore, unita, sotto, colore, salto = 1 }) {
  const luce = salto < 1 ? 1 - morbido(salto) : 0
  vetro(ctx, x, y, w, h, u, colore, luce)
  const sx = x + 11 * u
  testo(ctx, etichetta.toUpperCase(), sx, y + 19 * u, { dim: 10 * u, colore: 'rgba(255,255,255,0.7)', max: w - 18 * u })
  numero(ctx, valore, sx, y + 48 * u, 27 * u, salto, w - 40 * u)
  if (unita && valore !== '—') {
    ctx.font = `800 ${27 * u}px ${DISPLAY}`
    const wv = Math.min(ctx.measureText(valore).width, w - 40 * u)
    testo(ctx, unita, sx + wv + 4 * u, y + 48 * u, { dim: 11 * u, colore: 'rgba(255,255,255,0.7)' })
  }
  if (sotto) testo(ctx, sotto, sx, y + 64 * u, { dim: 11 * u, colore, max: w - 18 * u })
}

// Riquadro del tempo: reazione, cronometro che corre e i parziali di ogni vasca (gli ultimi 4).
// Quando finisce una vasca il parziale entra scivolando e il riquadro si illumina.
function riquadroTempo(ctx, x, y, w, u, scheda) {
  const righe = scheda.parziali.slice(-4)
  const ultima = righe[righe.length - 1]
  const dalTocco = ultima ? scheda.t - ultima.fine : Infinity
  const luce = dalTocco < 0.8 ? 1 - morbido(dalTocco / 0.8) : 0
  const h = (78 + righe.length * 17) * u
  vetro(ctx, x, y, w, h, u, COLORI.tempo, luce)
  const sx = x + 11 * u
  const reazione = scheda.reazione === null ? (scheda.daMovimento ? 'DALLA PARTENZA' : 'REAZIONE —') : `REAZIONE ${scriviCronometro(scheda.reazione)}`
  testo(ctx, reazione, sx, y + 19 * u, { dim: 11 * u, colore: '#7dd3fc', max: w - 18 * u })
  testo(ctx, scheda.cronometro === null ? '—' : scriviCronometro(scheda.cronometro), sx, y + 52 * u, { dim: 30 * u, peso: 800, max: w - 18 * u })
  testo(ctx, scheda.arrivato ? 'ARRIVO' : `VASCA ${scheda.vasca}`, sx, y + 69 * u, { dim: 10 * u, colore: 'rgba(255,255,255,0.6)' })
  righe.forEach((p, i) => {
    const entra = morbido((scheda.t - p.fine) / 0.45)
    ctx.save()
    ctx.globalAlpha = entra
    const s = `${p.n}ª  ${p.tempo === null ? '—' : scriviCronometro(p.tempo)}${p.n > 1 && p.totale !== null ? `  (${scriviCronometro(p.totale)})` : ''}`
    testo(ctx, s, sx - (1 - entra) * 24 * u, y + (88 + i * 17) * u, { dim: 12.5 * u, colore: '#fff', max: w - 18 * u })
    ctx.restore()
  })
}

// area = tutto lo spazio disegnabile; margineAlto = fascia occupata in alto dai comandi dello schermo
// velocita = { media, massima, etichettaMedia?, sottoMedia?, sottoMassima? }
export function disegnaRiquadriVasche(ctx, area, scheda, velocita = {}, { margineAlto = 0 } = {}) {
  const stretto = area.w < 640
  const u = stretto ? Math.min(1, area.w / 375) : Math.min(1.5, Math.max(0.85, area.w / 1100))
  const m = 8 * u
  const x0 = area.x + m
  const y0 = area.y + m + margineAlto
  const hQ = 72 * u
  const ultima = scheda.parziali[scheda.parziali.length - 1]
  const saltoBracciata = scheda.ultimaBracciata === null ? 1 : (scheda.t - scheda.ultimaBracciata) / 0.25
  const quadri = [
    scheda.bracciateSegnate === false
      ? { etichetta: 'Bracciate', valore: '—', sotto: 'non segnate', colore: COLORI.bracciate }
      : { etichetta: 'Bracciate', valore: String(scheda.bracciate), sotto: ultima ? `vasca ${ultima.n}: ${ultima.bracciate} tot` : '', colore: COLORI.bracciate, salto: saltoBracciata },
    { etichetta: 'Subacquea', valore: scheda.subacquea ? virgola(scheda.subacquea.metri, 1) : '—', unita: 'm', colore: COLORI.subacquea },
    { etichetta: velocita.etichettaMedia || 'Vel. media', valore: virgola(velocita.media, 2), unita: 'm/s', sotto: velocita.sottoMedia, colore: COLORI.media },
    { etichetta: 'Vel. massima', valore: virgola(velocita.massima, 2), unita: 'm/s', sotto: velocita.sottoMassima, colore: COLORI.massima },
  ]
  ctx.save()
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  if (stretto) {
    // telefono: il tempo a sinistra, gli altri quattro in due colonne a destra
    const wT = (area.w - 3 * m) * 0.4
    const wQ = (area.w - wT - 4 * m) / 2
    riquadroTempo(ctx, x0, y0, wT, u, scheda)
    quadri.forEach((q, i) => riquadro(ctx, x0 + wT + m + (i % 2) * (wQ + m), y0 + Math.floor(i / 2) * (hQ + m), wQ, hQ, u, q))
  } else {
    riquadroTempo(ctx, x0, y0, 190 * u, u, scheda)
    const wQ = 136 * u
    const inizio = area.x + area.w - m - quadri.length * wQ - (quadri.length - 1) * m
    quadri.forEach((q, i) => riquadro(ctx, inizio + i * (wQ + m), y0, wQ, hQ, u, q))
  }
  ctx.restore()
}

// Riquadri dopo l'analisi automatica (nuotatore seguito da SAM 2): velocità istantanea, velocità media e
// subacquea, nello stesso stile della scheda delle vasche. In alto, in fila; su un telefono in verticale
// stretto (meno di 330 px) la velocità sta sopra e gli altri due sotto.
// d = { istantanea, media, fase, affidabilita, subacquea: { metri, secondi, finita, fine } | null, t }
const COLORI_AFF = { alta: '#22c55e', media: '#f59e0b', bassa: '#ef4444' }
export function disegnaRiquadriAnalisi(ctx, area, d = {}, { margineAlto = 0 } = {}) {
  const stretto = area.w < 640
  const u = stretto ? Math.min(1.1, Math.max(0.8, area.w / 375)) : Math.min(1.5, Math.max(0.9, area.w / 1000))
  const m = 8 * u
  const hQ = 72 * u
  const sub = d.subacquea
  const sottoVel = d.fase === 'subacquea' ? 'sott\'acqua' : d.istantanea === null || d.istantanea === undefined ? 'non misurabile qui' : 'adesso'
  const quadri = [
    { etichetta: 'Velocità', valore: virgola(d.istantanea, 2), unita: 'm/s', sotto: sottoVel, colore: COLORI_AFF[d.affidabilita] || COLORI.media },
    { etichetta: 'Vel. media', valore: virgola(d.media, 2), unita: 'm/s', sotto: 'dall\'inizio', colore: COLORI.media },
    sub
      ? { etichetta: 'Subacquea', valore: virgola(sub.metri, 1), unita: 'm', sotto: `${virgola(sub.secondi, 1)} s${sub.finita ? ' · uscito' : ''}`, colore: COLORI.subacquea, salto: sub.finita ? Math.min(1, ((d.t ?? 0) - sub.fine) / 0.25) : 1 }
      : { etichetta: 'Subacquea', valore: '—', unita: 'm', sotto: d.subacqueaAssente || '', colore: COLORI.subacquea },
  ]
  // ritmo di bracciata, solo dove il segnale dal video è netto (cicli al minuto; a stile e dorso un ciclo = due bracciate)
  if (d.ritmoDisponibile) {
    const r = d.ritmo
    quadri.push(r
      ? { etichetta: 'Bracciate', valore: String(Math.round(r.cicliMin)), unita: 'cicli/min', sotto: d.duePerCiclo ? `${2 * Math.round(r.cicliMin)} bracciate/min` : 'ritmo di bracciata', colore: COLORI.media }
      : { etichetta: 'Bracciate', valore: '—', unita: 'cicli/min', sotto: 'ritmo non netto', colore: COLORI.media })
  }
  const nQ = quadri.length
  ctx.save()
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  const y0 = area.y + m + margineAlto
  if (stretto && area.w < 330) {
    const wQ = (area.w - nQ * m) / (nQ - 1)
    riquadro(ctx, area.x + m, y0, area.w - 2 * m, hQ, u, quadri[0])
    quadri.slice(1).forEach((q, i) => riquadro(ctx, area.x + m + i * (wQ + m), y0 + hQ + m, wQ, hQ, u, q))
  } else {
    const wQ = stretto ? (area.w - (nQ + 1) * m) / nQ : 150 * u
    const inizio = stretto ? area.x + m : area.x + area.w - m - nQ * wQ - (nQ - 1) * m
    quadri.forEach((q, i) => riquadro(ctx, inizio + i * (wQ + m), y0, wQ, hQ, u, q))
  }
  ctx.restore()
}

// Segni sulla corsia. punto(d) → { x, y } sullo schermo a d metri dal muro di partenza, o null.
// Linea della subacquea: sfumata, con un alone, un pallino che pulsa sulla testa e l'etichetta dei metri.
export function disegnaCorsia(ctx, punto, scheda) {
  const s = scheda?.subacquea
  if (!s || s.metri <= 0.1) return
  const p = punto(s.muro), q = punto(s.arrivo)
  if (!p || !q) return
  const scarto = 12
  const a = { x: p.x, y: p.y + scarto }, b = { x: q.x, y: q.y + scarto }
  ctx.save()
  ctx.lineCap = 'round'
  const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y)
  g.addColorStop(0, 'rgba(74, 222, 128, 0.15)')
  g.addColorStop(1, 'rgba(74, 222, 128, 1)')
  ctx.shadowColor = 'rgba(74, 222, 128, 0.9)'
  ctx.shadowBlur = 14
  ctx.strokeStyle = g
  ctx.lineWidth = 7
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
  ctx.shadowBlur = 0
  // segno sul muro
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'
  ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(a.x, a.y - 10); ctx.lineTo(a.x, a.y + 10); ctx.stroke()
  // pallino sulla testa: pulsa mentre è sott'acqua, anello che si allarga quando esce
  const t = scheda.t ?? 0
  const r = s.finita ? 6 : 5 + 2 * Math.sin(t * 9)
  ctx.fillStyle = '#ecfccb'
  ctx.shadowColor = '#4ade80'
  ctx.shadowBlur = 16
  ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fill()
  ctx.shadowBlur = 0
  // etichetta a pillola
  const scritta = `${virgola(s.metri, 1)} m`
  ctx.font = `800 17px ${DISPLAY}`
  const wS = ctx.measureText(scritta).width + 18
  tondo(ctx, b.x - wS / 2, b.y + 12, wS, 26, 13)
  ctx.fillStyle = s.finita ? 'rgba(22, 101, 52, 0.92)' : 'rgba(6, 16, 32, 0.82)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.9)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  testo(ctx, scritta, b.x, b.y + 31, { dim: 17, peso: 800, colore: s.finita ? '#bbf7d0' : '#fff', allinea: 'center' })
  ctx.restore()
}

// Riepilogo finale: una scheda al centro con tutti i numeri della prova. quota 0 → 1 = entrata animata.
// riassunto = { titolo, sottotitolo, righe: [[etichetta, valore, nota?]], vasche: [{ n, tempo, bracciate, subacquea, media }], avvisi: [testo] }
export function disegnaRiepilogo(ctx, area, riassunto, quota = 1) {
  const e = morbido(quota)
  const u = Math.min(1.6, Math.max(0.7, area.w / 1000))
  ctx.save()
  ctx.fillStyle = `rgba(3, 8, 18, ${0.62 * e})`
  ctx.fillRect(area.x, area.y, area.w, area.h)
  const w = Math.min(area.w - 24 * u, 620 * u)
  const nV = riassunto.vasche.length
  const h = (150 + riassunto.righe.length * 0 + 34 + nV * 30 + 86 + riassunto.avvisi.length * 17) * u
  const x = area.x + (area.w - w) / 2
  const y = area.y + Math.max(8 * u, (area.h - h) / 2) + (1 - e) * 40 * u
  ctx.globalAlpha = e
  vetro(ctx, x, y, w, h, u, COLORI.tempo)
  const sx = x + 22 * u
  testo(ctx, riassunto.titolo, sx, y + 38 * u, { dim: 22 * u, peso: 800, max: w - 44 * u })
  testo(ctx, riassunto.sottotitolo, sx, y + 60 * u, { dim: 12 * u, colore: 'rgba(255,255,255,0.65)', max: w - 44 * u })
  // numeri principali in fila
  const tessere = riassunto.righe.slice(0, 5)
  const wT = (w - 44 * u - (tessere.length - 1) * 10 * u) / tessere.length
  tessere.forEach(([et, val, colore], i) => {
    const tx = sx + i * (wT + 10 * u), ty = y + 76 * u
    const ritardo = morbido(quota * 1.6 - 0.2 - i * 0.12)
    ctx.save()
    ctx.globalAlpha = e * ritardo
    tondo(ctx, tx, ty + (1 - ritardo) * 12 * u, wT, 62 * u, 10 * u)
    ctx.fillStyle = 'rgba(255,255,255,0.06)'
    ctx.fill()
    testo(ctx, et.toUpperCase(), tx + 10 * u, ty + 20 * u + (1 - ritardo) * 12 * u, { dim: 9.5 * u, colore: colore || 'rgba(255,255,255,0.7)', max: wT - 16 * u })
    testo(ctx, val, tx + 10 * u, ty + 48 * u + (1 - ritardo) * 12 * u, { dim: 21 * u, peso: 800, max: wT - 16 * u })
    ctx.restore()
  })
  // tabella delle vasche
  let ty = y + 166 * u
  const col = [0, 0.16, 0.42, 0.62, 0.82].map((f) => sx + f * (w - 44 * u))
  ;['Vasca', 'Tempo', 'Bracciate', 'Subacquea', 'Media'].forEach((s, i) => testo(ctx, s.toUpperCase(), col[i], ty, { dim: 9.5 * u, colore: 'rgba(255,255,255,0.55)' }))
  riassunto.vasche.forEach((v, i) => {
    ty += 30 * u
    const r = morbido(quota * 1.6 - 0.5 - i * 0.15)
    ctx.save()
    ctx.globalAlpha = e * r
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'
    ctx.beginPath(); ctx.moveTo(sx, ty - 20 * u); ctx.lineTo(x + w - 22 * u, ty - 20 * u); ctx.stroke()
    const valori = [`${v.n}ª`, v.tempo, v.bracciate, v.subacquea, v.media]
    valori.forEach((s, j) => testo(ctx, s, col[j] - (1 - r) * 16 * u, ty, { dim: 14 * u, peso: j === 1 ? 800 : 700 }))
    ctx.restore()
  })
  ty += 34 * u
  riassunto.avvisi.forEach((a) => {
    testo(ctx, a, sx, ty, { dim: 11 * u, colore: '#fbbf24', max: w - 44 * u })
    ty += 17 * u
  })
  testo(ctx, 'SwimLine4 · analisi video', x + w - 22 * u, y + h - 14 * u, { dim: 10 * u, colore: 'rgba(255,255,255,0.4)', allinea: 'right' })
  ctx.restore()
}

// Dalla scheda all'ultimo secondo ai dati del riepilogo
export function riassuntoDa(scheda, { titolo, sottotitolo, massima, media, nuoto = null }) {
  const fmt = (v) => (v === null || v === undefined ? '—' : scriviCronometro(v))
  const vasche = scheda.parziali.map((p) => ({
    n: p.n, tempo: fmt(p.tempo), bracciate: p.bracciate ? String(p.bracciate) : '—',
    subacquea: p.subacquea === null ? '—' : `${virgola(p.subacquea, 1)} m`, media: p.media ? `${virgola(p.media, 2)} m/s` : '—',
  }))
  const ultimo = scheda.parziali[scheda.parziali.length - 1]
  const avvisi = []
  if (scheda.daMovimento) avvisi.push('Tempi presi dal primo movimento: nel video non si sente il "via".')
  if (!scheda.arrivato && scheda.cronometro !== null) avvisi.push(`Il video finisce prima dell'arrivo: la ${scheda.vasca}ª vasca non ha il tempo.`)
  return {
    titolo, sottotitolo, vasche, avvisi,
    righe: [
      ultimo?.totale ? [`Tempo · ${ultimo.n} ${ultimo.n > 1 ? 'vasche' : 'vasca'}`, fmt(ultimo.totale), COLORI.tempo] : ['Tempo', fmt(scheda.cronometro), COLORI.tempo],
      ['Reazione', fmt(scheda.reazione), COLORI.tempo],
      ['Vel. media', media ? `${virgola(media, 2)} m/s` : '—', COLORI.media],
      ...(nuoto ? [['Vel. a nuoto', `${virgola(nuoto, 2)} m/s`, COLORI.media]] : []),
      ['Vel. massima', massima ? `${virgola(massima, 2)} m/s` : '—', COLORI.massima],
    ],
  }
}
