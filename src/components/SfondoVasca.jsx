import { memo, useLayoutEffect, useRef, useState } from 'react'
import AddobbiNatale from './AddobbiNatale'
import VascaViva from './VascaViva'
import { sfondoDiProva } from '../lib/sfondoDiProva'

// Sfondo della schermata d'ingresso: una vasca vista dall'alto.
// Acqua profonda, riflessi di luce che si muovono sul fondo, le linee nere sul fondo e le corde delle 4 corsie
// (il "4" di SwimLine4): rosse vicino ai bordi, bianche e blu al centro.
// Le corsie si allargano o stringono con lo schermo, così le 4 corde si vedono sempre (anche sul telefono in verticale).
//
// Perché non vada a scatti sui telefoni:
// - la vasca è grande quanto lo schermo (non quanto la pagina) e resta ferma mentre il modulo scorre;
// - i riflessi sono immagini calcolate una volta sola, poi si spostano soltanto;
// - si muovono solo elementi interi (mai pezzi dentro un disegno);
// - l'altezza è quella dello schermo pieno: la barra del browser che compare e sparisce non la ridisegna.

const PASSO = 22

// riflessi: rumore trasformato in sottili reticoli luminosi
const riflesso = (frequenza, seme, rgb, picco) => {
  const [r, g, b] = rgb
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="700" height="700" viewBox="0 0 1400 1400">
<filter id="f" x="0" y="0" width="100%" height="100%">
<feTurbulence type="fractalNoise" baseFrequency="${frequenza}" numOctaves="2" seed="${seme}"/>
<feColorMatrix type="matrix" values="0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  0 0 0 -2.6 1.55"/>
<feComponentTransfer><feFuncA type="table" tableValues="0 0 0 0 ${picco[0]} ${picco[1]} ${picco[0]} 0 0 0"/></feComponentTransfer>
</filter><rect width="1400" height="1400" filter="url(#f)"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}
const RIFLESSO_1 = riflesso('0.011 0.016', 7, [1, 1, 1], [0.05, 0.7])
const RIFLESSO_2 = riflesso('0.014 0.01', 23, [0.8, 0.95, 1], [0.04, 0.55])

// Larghezza visibile della vasca (su 1000) per uno schermo largo w e alto h
// (misura zero, es. scheda nascosta: 0/0 darebbe NaN e le corde sparirebbero)
function largaVisibile(w, h) {
  if (!w || !h) return 1000
  return Math.min(1000, Math.max(300, (w / h) * 1000))
}

function Corda({ x }) {
  const n = Math.ceil(1000 / PASSO) + 2
  return Array.from({ length: n }, (_, k) => {
    const y = k * PASSO - PASSO
    const vicinoBordo = y < 110 || y > 890
    const colore = vicinoBordo ? '#e5402a' : k % 2 ? '#ffffff' : '#2f6df2'
    return <ellipse key={k} cx={x} cy={y} rx="7" ry="9" fill={colore} opacity={vicinoBordo ? 0.95 : 0.85} />
  })
}

const Strato = ({ className = '', children }) => (
  <svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" className={`absolute inset-0 w-full h-full ${className}`}>
    {children}
  </svg>
)

function VascaDisegnata() {
  const vasca = useRef(null)
  const [visibile, setVisibile] = useState(1000)
  useLayoutEffect(() => {
    const el = vasca.current
    const misura = () => setVisibile(largaVisibile(el.clientWidth, el.clientHeight))
    misura()
    const occhio = new ResizeObserver(misura)
    occhio.observe(el)
    return () => occhio.disconnect()
  }, [])

  // 5 corsie larghe uguali dentro la parte visibile: le 4 corde stanno tra una corsia e l'altra
  const corsia = visibile / 5
  const inizio = 500 - visibile / 2
  const corde = [1, 2, 3, 4].map((k) => inizio + k * corsia)
  const centri = [0, 1, 2, 3, 4].map((k) => inizio + (k + 0.5) * corsia)
  const t = Math.min(40, corsia * 0.35)

  return (
    <div ref={vasca} aria-hidden="true" className="fixed inset-x-0 top-0 h-screen overflow-hidden pointer-events-none">
      <Strato>
        <defs>
          <linearGradient id="acqua" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0a3fbf" />
            <stop offset="0.55" stopColor="#0b5fe0" />
            <stop offset="1" stopColor="#1aa3e8" />
          </linearGradient>
        </defs>
        <rect width="1000" height="1000" fill="url(#acqua)" />
        {/* linee sul fondo, al centro di ogni corsia, con la "T" alle estremità */}
        {centri.map((x) => (
          <g key={x} fill="#06286f" opacity="0.32">
            <rect x={x - 9} y="120" width="18" height="760" rx="4" />
            <rect x={x - t} y="112" width={t * 2} height="16" rx="4" />
            <rect x={x - t} y="872" width={t * 2} height="16" rx="4" />
          </g>
        ))}
      </Strato>

      <div className="riflessi-vasca opacity-50" style={{ backgroundImage: RIFLESSO_1 }} />
      <div className="riflessi-vasca riflessi-vasca-2 opacity-40" style={{ backgroundImage: RIFLESSO_2 }} />

      <Strato className="corde-vasca">
        <defs>
          <radialGradient id="luce" cx="0.5" cy="0.38" r="0.6">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
        </defs>
        {corde.map((x, i) => <Corda key={i} x={x} />)}
        <rect width="1000" height="1000" fill="url(#luce)" />
      </Strato>
      {/* velo scuro al centro: il testo resta leggibile */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(4,26,77,0.55)_0%,rgba(4,26,77,0.15)_55%,transparent_80%)]" />
    </div>
  )
}

function SfondoVasca() {
  const [prova] = useState(sfondoDiProva)
  return (
    <>
      {prova ? <VascaViva scena={prova} riserva={<VascaDisegnata />} /> : <VascaDisegnata />}
      {/* a Natale gli addobbi: sopra l'acqua, sotto la scheda (che viene dopo nella pagina) */}
      <AddobbiNatale davanti />
    </>
  )
}

// memo: scrivendo nel modulo la vasca non si ridisegna
export default memo(SfondoVasca)
