import { useEffect, useMemo, useState } from 'react'

// Addobbi di Natale "Villaggio in vasca" (scelti da Antonio il 01/12/2026):
// festone a corda di corsia con fiocchi e palline, neve, Babbo Natale nel salvagente tirato da due delfini,
// in fondo villaggio innevato con piscina, pupazzo con cuffia e occhialini, albero e un regalo da aprire.
// Sono solo decorazione: stanno DIETRO i contenuti e non prendono i tocchi (tranne il regalo).

// Accesi da soli dall'8 dicembre al 6 gennaio (Befana) compresi.
// Per provarli fuori stagione: ?natale=1 nell'indirizzo (resta ricordato sul telefono); ?natale=0 li toglie.
export function periodoNatale(d = new Date()) {
  const m = d.getMonth() + 1
  const g = d.getDate()
  return (m === 12 && g >= 8) || (m === 1 && g <= 6)
}

export function useNatale() {
  const [acceso] = useState(() => {
    try {
      const q = new URLSearchParams(window.location.search).get('natale')
      if (q === '1') localStorage.setItem('addobbi-natale', 'si')
      if (q === '0') localStorage.setItem('addobbi-natale', 'no')
      const scelta = localStorage.getItem('addobbi-natale')
      if (scelta === 'si') return true
      if (scelta === 'no') return false
    } catch { /* localStorage non disponibile: si va a calendario */ }
    return periodoNatale()
  })
  return acceso
}

const ROSSO = '#c8102e'
const ROSSO_SCURO = '#a00d25'
const ORO = '#d4a017'
const BLU = '#2f6df2'
const PINO = '#1f5f3a'

// Un tratto di festone (una "campata" tra due fiocchi): 160 x 60
const yCampata = (x) => { const t = x / 160; return 6 + 44 * t * (1 - t) }
const COLORI_PALLINE = [ORO, BLU, '#ffffff', ROSSO]

function Campata({ i }) {
  const galleggianti = []
  for (let x = 6; x < 160; x += 13) galleggianti.push(x)
  return (
    <svg viewBox="0 0 160 60" className="addobbi-campata" aria-hidden="true">
      <path d="M0 6 Q80 50 160 6" fill="none" stroke={PINO} strokeWidth="9" strokeLinecap="round" />
      <path d="M0 6 Q80 50 160 6" fill="none" stroke="#3f8f5a" strokeWidth="12" strokeDasharray="1 4" />
      {galleggianti.map((x, k) => (
        <ellipse key={x} cx={x} cy={yCampata(x)} rx="4.5" ry="3.2" fill={k % 3 ? '#ffffff' : BLU} stroke="#0a1a2f" strokeWidth="0.4" />
      ))}
      {[50, 110].map((x, k) => {
        const y = yCampata(x)
        const n = i * 2 + k
        return (
          <g key={x}>
            <line x1={x} y1={y} x2={x} y2={y + 10} stroke="#8090a8" strokeWidth="0.8" />
            <circle cx={x} cy={y + 17} r="6.5" fill={COLORI_PALLINE[n % 4]} stroke="#0a1a2f" strokeWidth="0.4"
              className="addobbi-brilla" style={{ animationDelay: `${(n * 0.37) % 1.8}s` }} />
            <circle cx={x - 2.3} cy={y + 14.5} r="1.7" fill="#fff" opacity="0.7" />
          </g>
        )
      })}
      {/* fiocco a tutte e due le estremità: quello della campata dopo si disegna sopra, così ogni fiocco resta intero */}
      <Fiocco x={0} />
      <Fiocco x={160} />
    </svg>
  )
}

function Fiocco({ x }) {
  return (
    <g transform={`translate(${x},7)`}>
      <path d="M0 0 Q-11 -8 -12 2 Q-9 7 0 0 Z M0 0 Q11 -8 12 2 Q9 7 0 0 Z" fill={ROSSO} />
      <path d="M-2 1 L-7 16 L-3 14 L-1 17 Z M2 1 L7 16 L3 14 L1 17 Z" fill={ROSSO_SCURO} />
      <circle r="3" fill={ROSSO_SCURO} />
    </g>
  )
}

function Delfino({ x, ritardo }) {
  return (
    <g transform={`translate(${x},30)`}>
      <g className="addobbi-dondola" style={{ animationDelay: `${ritardo}s` }}>
        <path d="M0 12 Q10 0 30 3 Q40 4 46 10 Q40 11 33 13 Q20 18 6 15 L-4 21 L-2 12 L-6 6 Z" fill="#5b8db8" />
        <path d="M20 3 L26 -5 L28 3 Z" fill="#4a7aa3" />
        <path d="M8 13 Q22 16 36 12" fill="none" stroke="#e6f1fb" strokeWidth="2" />
        <circle cx="38" cy="7" r="1.3" fill="#0a1a2f" />
        <path d="M28 2 L33 -5 L36 1 Z" fill={ROSSO} />
      </g>
    </g>
  )
}

function Slitta() {
  return (
    <svg viewBox="0 0 230 80" className="addobbi-slitta" aria-hidden="true">
      <Delfino x={110} ritardo={0} />
      <Delfino x={170} ritardo={0.4} />
      <path d="M58 40 Q90 30 112 40 M150 42 L172 42" fill="none" stroke={ORO} strokeWidth="1.2" />
      <g transform="translate(40,40)">
        <g className="addobbi-dondola" style={{ animationDelay: '0.2s' }}>
          <circle cy="6" r="16" fill="none" stroke="#fff" strokeWidth="8" />
          <circle cy="6" r="16" fill="none" stroke={ROSSO} strokeWidth="8" strokeDasharray="12.6 12.6" />
          <circle cy="-6" r="10" fill={ROSSO} />
          <circle cy="-17" r="6" fill="#f5c9a8" />
          <path d="M-6 -16 Q0 -6 6 -16 Q4 -10 0 -9 Q-4 -10 -6 -16Z" fill="#fff" />
          <path d="M-6 -20 L4 -30 L7 -20 Z" fill={ROSSO} />
          <circle cx="4" cy="-30" r="2" fill="#fff" />
          <rect x="-7" y="-22" width="14" height="3" rx="1.5" fill="#fff" />
        </g>
      </g>
    </svg>
  )
}

function Casa({ x, colore, s = 1 }) {
  return (
    <g transform={`translate(${x},${92 - s * 30}) scale(${s})`}>
      <rect y="16" width="40" height="30" fill={colore} />
      <path d="M-5 18 L20 -4 L45 18 Z" fill="#7a2e1a" />
      <path d="M-6 18 L20 -6 L46 18 L40 18 L20 1 L0 18 Z" fill="#fff" />
      <rect x="6" y="23" width="8" height="8" fill="#f5d77a" className="addobbi-brilla" style={{ animationDelay: `${(x % 7) * 0.2}s` }} />
      <rect x="26" y="23" width="8" height="8" fill="#f5d77a" />
      <rect x="16" y="33" width="8" height="13" rx="4" fill="#3d2a1a" />
    </g>
  )
}

function Abete({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x},${y}) scale(${s})`}>
      <rect x="-3" y="30" width="6" height="8" fill="#5b3a1e" />
      {[[30, 18], [18, 14], [7, 10]].map(([b, w]) => (
        <g key={b}>
          <path d={`M${-w} ${b} L0 ${b - 16} L${w} ${b} Z`} fill={PINO} />
          <path d={`M${-w * 0.5} ${b - 8} L0 ${b - 16} L${w * 0.5} ${b - 8} Z`} fill="#fff" />
        </g>
      ))}
    </g>
  )
}

function Stella({ x, y, r, className }) {
  const punti = Array.from({ length: 10 }, (_, i) => {
    const rr = i % 2 ? r * 0.45 : r
    const a = (Math.PI / 5) * i - Math.PI / 2
    return `${(x + rr * Math.cos(a)).toFixed(1)} ${(y + rr * Math.sin(a)).toFixed(1)}`
  })
  return <path d={`M${punti.join(' L')}Z`} fill={ORO} className={className} />
}

// Sinistra: casette e abeti (si allarga solo dove c'è posto)
function Villaggio() {
  return (
    <svg viewBox="0 0 230 110" className="addobbi-villaggio" aria-hidden="true">
      <Casa x={14} colore="#c0563a" />
      <Abete x={80} y={58} />
      <Casa x={110} colore="#e0a13a" s={0.9} />
      <Abete x={175} y={64} s={0.8} />
      <Abete x={210} y={72} s={0.6} />
    </svg>
  )
}

// Centro: la piscina innevata con le corde di corsia
function Piscina() {
  const pallini = []
  for (let i = 0; i < 4; i++) {
    for (let x = 6; x < 196; x += 7) {
      const colore = i === 0 || i === 3 ? ROSSO : (x / 7 | 0) % 2 ? '#fff' : BLU
      pallini.push(<circle key={`${i}-${x}`} cx={x} cy={6 + i * 7.5} r="1.6" fill={colore} />)
    }
  }
  return (
    <svg viewBox="0 0 200 36" className="addobbi-piscina" aria-hidden="true">
      <rect x="1.5" y="1.5" width="197" height="33" rx="4" fill="#bfdbfe" stroke="#e6f1fb" strokeWidth="3" />
      {pallini}
    </svg>
  )
}

// Destra: pupazzo con cuffia e occhialini, regalo, albero
function Angolo({ aperto }) {
  const palline = [[-14, 86, ROSSO], [12, 80, ORO], [-6, 62, BLU], [10, 56, '#fff'], [-4, 38, ORO], [6, 20, ROSSO], [-20, 94, BLU], [22, 92, '#fff']]
  return (
    <svg viewBox="0 0 170 150" className="addobbi-angolo" aria-hidden="true">
      <g transform="translate(30,62)">
        <circle cy="42" r="17" fill="#fff" stroke="#dde5ec" />
        <circle cy="16" r="12" fill="#fff" stroke="#dde5ec" />
        <path d="M-12 12 Q0 -6 12 12 Z" fill="#2563eb" />
        <rect x="-10" y="12" width="20" height="4" rx="2" fill="#0b4fd9" />
        <circle cx="-4.5" cy="16" r="3" fill="#7fb0ff" stroke="#0a1a2f" />
        <circle cx="4.5" cy="16" r="3" fill="#7fb0ff" stroke="#0a1a2f" />
        <path d="M0 20 L8 22 L0 23 Z" fill="#e8742a" />
        <path d="M-11 27 Q0 31 11 27 L11 31 Q0 35 -11 31 Z" fill={ROSSO} />
        <path d="M-15 38 L-28 28 M15 38 L28 28" stroke="#5b3a1e" strokeWidth="2" />
      </g>
      <g transform="translate(62,110)">
        <rect y="4" width="36" height="30" fill={BLU} />
        <rect x="15" y="4" width="6" height="30" fill={ORO} />
        <g className="addobbi-coperchio" style={{ transform: aperto ? 'translate(-6px,-14px) rotate(-25deg)' : undefined }}>
          <rect x="-3" y="-4" width="42" height="9" fill="#0b4fd9" />
          <rect x="15" y="-4" width="6" height="9" fill={ORO} />
          <path d="M18 -4 Q8 -16 6 -6 Z M18 -4 Q28 -16 30 -6 Z" fill={ORO} />
        </g>
      </g>
      <g transform="translate(130,30)">
        <rect x="-5" y="96" width="10" height="14" fill="#5b3a1e" />
        {[[96, 34], [70, 27], [46, 20], [24, 13]].map(([b, w]) => (
          <path key={b} d={`M${-w} ${b} L0 ${b - 30} L${w} ${b} Z`} fill={PINO} />
        ))}
        {palline.map(([x, y, c], i) => (
          <circle key={i} cx={x} cy={y} r="3.5" fill={c} className="addobbi-brilla" style={{ animationDelay: `${i * 0.25}s` }} />
        ))}
        <Stella x={0} y={-6} r={10} className="addobbi-brilla" />
      </g>
    </svg>
  )
}

// Si mette in ogni schermata; fuori dal periodo di Natale non disegna nulla.
// barra: schermate dell'app con barra laterale (computer) e barra in basso (telefono)
// davanti: schermate d'ingresso con lo sfondo vasca (va messo subito dopo lo sfondo, prima della scheda)
// Senza "davanti" il contenitore della pagina deve avere la classe "isolate".
export default function AddobbiNatale({ barra = false, davanti = false }) {
  const natale = useNatale()
  if (!natale) return null
  return <Decorazioni barra={barra} davanti={davanti} />
}

function Decorazioni({ barra, davanti }) {
  const [aperto, setAperto] = useState(false)
  // posizione, misura e velocità dei fiocchi: decise una volta sola
  const fiocchi = useMemo(() => Array.from({ length: 36 }, () => ({
    left: Math.random() * 100,
    size: 3 + Math.random() * 4,
    opacity: 0.6 + Math.random() * 0.4,
    durata: 8 + Math.random() * 8,
    ritardo: -Math.random() * 14,
  })), [])

  // "Aprimi" sta sopra i contenuti: compare solo arrivati in fondo alla pagina, dove c'è spazio vuoto, così non copre nulla
  const [inFondo, setInFondo] = useState(false)
  useEffect(() => {
    const controlla = () => setInFondo(window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 140)
    controlla()
    window.addEventListener('scroll', controlla, { passive: true })
    window.addEventListener('resize', controlla)
    const t = setInterval(controlla, 1000) // la pagina si allunga quando arrivano i dati
    return () => { window.removeEventListener('scroll', controlla); window.removeEventListener('resize', controlla); clearInterval(t) }
  }, [])

  useEffect(() => {
    if (!aperto) return
    const chiudi = (e) => { if (e.key === 'Escape') setAperto(false) }
    window.addEventListener('keydown', chiudi)
    return () => window.removeEventListener('keydown', chiudi)
  }, [aperto])

  return (
    <>
      <div className={`addobbi ${barra ? 'addobbi-barra' : ''} ${davanti ? 'addobbi-davanti' : ''}`} aria-hidden="true">
        <div className="addobbi-festone">
          {Array.from({ length: 16 }, (_, i) => <Campata key={i} i={i} />)}
        </div>
        <div className="addobbi-volo"><Slitta /></div>
        {fiocchi.map((f, i) => (
          <span key={i} className="addobbi-fiocco"
            style={{ left: `${f.left}%`, width: f.size, height: f.size, opacity: f.opacity, animationDuration: `${f.durata}s`, animationDelay: `${f.ritardo}s` }} />
        ))}
        <div className="addobbi-fondo">
          <svg viewBox="0 0 640 60" preserveAspectRatio="none" className="addobbi-neve">
            <path d="M0 22 Q160 2 320 18 T640 12 V60 H0 Z" fill="#fff" />
          </svg>
          <Villaggio />
          <Piscina />
          <Angolo aperto={aperto} />
        </div>
      </div>

      {/* il regalo: l'unica parte che si tocca */}
      {(inFondo || aperto) && <button type="button" onClick={() => setAperto((a) => !a)} className="addobbi-aprimi">
        {aperto ? 'Chiudi' : 'Aprimi'}
      </button>}

      {aperto && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-6 bg-abisso/30" onClick={() => setAperto(false)}>
          <div role="dialog" aria-label="Auguri" className="bg-white rounded-card border-2 border-[#d4a017] shadow-flottante px-6 py-5 text-center max-w-xs">
            <p className="font-display text-xl font-extrabold text-abisso">Buone feste!</p>
            <p className="text-sm text-slate-500 mt-1">Grazie per ogni vasca di quest'anno. Ci vediamo in acqua.</p>
            <p className="text-xs text-slate-500 mt-3">Tocca per chiudere</p>
          </div>
        </div>
      )}
    </>
  )
}
