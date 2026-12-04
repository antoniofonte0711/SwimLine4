import { useEffect, useRef, useState } from 'react'
import { INIZIO, premi, schermo } from '../lib/calcolatrice'
import { Marchio } from './Logo'

// L'ultimo conto resta sul telefono, come sulla calcolatrice (non va nella banca dati)
const MEMORIA = 'swimline4-calcolatrice'
const leggiMemoria = () => {
  try {
    const m = JSON.parse(localStorage.getItem(MEMORIA) || 'null')
    return m && Array.isArray(m.pezzi) && typeof m.testo === 'string' ? { ...INIZIO, ...m } : INIZIO
  } catch { return INIZIO }
}

// Il disegno della calcolatrice, per il pallino in alto accanto al "?"
export function IconaCalcolatrice({ className = 'w-5 h-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="2.5" width="14" height="19" rx="2.5" />
      <rect x="8" y="5.5" width="8" height="3.5" rx="0.8" />
      <path d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01" strokeWidth="2.6" />
    </svg>
  )
}

// Tasti della calcolatrice in vasca: numeri di vetro sull'acqua, funzioni color schiuma, segni bianchi col simbolo blu.
// Solo colori scritti in esadecimale: il tema scuro dell'app rimappa bg-white e text-blue-600, qui non deve cambiare niente.
const TASTO = {
  numero: 'bg-[rgba(255,255,255,0.14)] text-[#ffffff] ring-1 ring-inset ring-[rgba(255,255,255,0.18)] active:bg-[rgba(255,255,255,0.3)]',
  funzione: 'bg-[#e8f1ff] text-[#083a9e] active:bg-[#ffffff]',
  segno: 'bg-[#ffffff] text-[#0b4fd9] active:bg-[#bfdbfe]',
  uguale: 'bg-[linear-gradient(180deg,#3b82f6,#0b4fd9)] text-[#ffffff] ring-1 ring-inset ring-[rgba(255,255,255,0.35)] active:brightness-125',
}

// acceso: il segno appena premuto si colora di blu con il bordo bianco, finché non scrivi il numero dopo
function Tasto({ tipo = 'numero', onClick, etichetta, largo = false, acceso = false, children }) {
  const tocca = () => {
    try { navigator.vibrate?.(8) } catch { /* telefoni senza vibrazione */ }
    onClick()
  }
  return (
    <button type="button" onClick={tocca} aria-label={etichetta} aria-pressed={tipo === 'segno' ? acceso : undefined}
      className={`${acceso ? 'bg-[#0b4fd9] text-[#ffffff] ring-[3px] ring-inset ring-[#ffffff]' : TASTO[tipo]} ${largo ? 'col-span-2 justify-start pl-[11%]' : 'aspect-square justify-center'} rounded-full flex items-center select-none touch-manipulation transition-[background-color,color,transform,filter] duration-150 active:scale-95 font-display text-[34px] font-medium`}>
      {children}
    </button>
  )
}

const Cancella = () => (
  <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M9 5h11v14H9l-6-7z" /><path d="m12 9 5 6m0-6-5 6" strokeLinecap="round" /></svg>
)

// La corda di corsia tra lo schermo e i tasti: rossa vicino ai bordi, bianca e blu al centro (come nella vasca d'ingresso)
function Corda() {
  const n = 26
  return (
    // l'ondeggiare è sul contenitore (il telefono lo sposta e basta), non dentro il disegno
    <div className="corda-vasca my-3 will-change-transform" aria-hidden="true">
      <svg viewBox={`0 0 ${n * 14} 14`} className="w-full h-3.5" preserveAspectRatio="none">
        <line x1="0" y1="7" x2={n * 14} y2="7" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
        {Array.from({ length: n }, (_, k) => {
          const bordo = k < 3 || k >= n - 3
          return <ellipse key={k} cx={k * 14 + 7} cy="7" rx="6" ry="5" fill={bordo ? '#e5402a' : k % 2 ? '#ffffff' : '#2f6df2'} opacity={bordo ? 0.95 : 0.9} />
        })}
      </svg>
    </div>
  )
}

// La calcolatrice dei tempi: una calcolatrice normale (+ − × ÷ = %) che mostra i numeri come tempi.
// Scrivi 69 e vedi 1'09"00; 30,5 + 30,8 + 30,8 + 31 = 2'03"10. Per coach, atleta e genitore.
// Vestita da SwimLine4: acqua della vasca con i riflessi che si muovono, corda di corsia, numeri col carattere dei titoli.
export default function Calcolatrice({ onChiudi }) {
  const [stato, setStato] = useState(leggiMemoria)
  const dito = useRef(null) // dove è partito il dito sullo schermo (strisciare = cancella una cifra)
  const chiudi = useRef(null)
  const tocca = (tasto) => setStato((s) => premi(s, tasto))

  useEffect(() => { localStorage.setItem(MEMORIA, JSON.stringify(stato)) }, [stato])

  // anche dalla tastiera del computer: numeri, virgola, ' per i minuti, + - * /, Invio = , Esc chiude
  useEffect(() => {
    chiudi.current?.focus()
    const TASTI = { ',': ',', '.': ',', "'": '′', ':': '′', '+': '+', '-': '−', '*': '×', x: '×', '/': '÷', '%': '%', '=': '=', Enter: '=', Backspace: '⌫', Delete: 'AC' }
    const giu = (e) => {
      if (e.key === 'Escape') return onChiudi()
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const t = /^\d$/.test(e.key) ? e.key : TASTI[e.key]
      if (!t) return
      e.preventDefault()
      setStato((s) => premi(s, t))
    }
    window.addEventListener('keydown', giu)
    return () => window.removeEventListener('keydown', giu)
  }, [onChiudi])

  const { grande, sopra, acceso } = schermo(stato)
  const inCorso = Boolean(stato.testo || stato.fisso) // mentre scrivi, al posto di AC c'è ⌫ (come sul telefono)
  const vuota = !inCorso && !stato.pezzi.length && !stato.risultato && !stato.errore
  const misura = grande.length > 11 ? 'text-[44px]' : grande.length > 9 ? 'text-[54px]' : grande.length > 7 ? 'text-[66px]' : 'text-[80px]'
  const inizioDito = (e) => { dito.current = e.clientX }
  const fineDito = (e) => {
    if (dito.current !== null && Math.abs(e.clientX - dito.current) > 40) tocca('⌫')
    dito.current = null
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end [@media(min-width:640px)_and_(pointer:fine)]:items-center justify-center bg-[rgba(4,26,77,0.55)]" onClick={onChiudi}>
      {/* a tutto schermo su telefoni e tablet (anche quelli larghi); riquadro arrotondato solo sul computer col mouse */}
      <div role="dialog" aria-modal="true" aria-label="Calcolatrice dei tempi"
        className="relative overflow-hidden w-full [@media(min-width:640px)_and_(pointer:fine)]:max-w-[400px] h-[100dvh] max-h-[100dvh] [@media(min-width:640px)_and_(pointer:fine)]:h-[800px] [@media(min-width:640px)_and_(pointer:fine)]:max-h-[92vh] text-[#ffffff] [@media(min-width:640px)_and_(pointer:fine)]:rounded-[40px] flex flex-col px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-flottante bg-[linear-gradient(180deg,#1aa3e8_0%,#0b5fe0_28%,#0a3fbf_55%,#06286f_100%)]"
        onClick={(e) => e.stopPropagation()}>
        {/* l'acqua: riflessi di luce che scorrono piano, come sul fondo della vasca.
            Per non far scattare i telefoni: i riflessi si disegnano UNA volta in un foglio a parte,
            poi il telefono fa solo scivolare il foglio (niente ricalcolo a ogni passo, niente sfocature). */}
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="riflessi-vasca absolute -left-[150px] -top-[150px] w-[calc(100%+300px)] h-[calc(100%+300px)] opacity-[0.45]">
            <svg className="w-full h-full" viewBox="0 0 700 1100" preserveAspectRatio="none">
              <defs>
                <filter id="calc-riflessi" x="0" y="0" width="100%" height="100%">
                  <feTurbulence type="fractalNoise" baseFrequency="0.018 0.026" numOctaves="2" seed="7" result="r" />
                  <feColorMatrix in="r" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -2.6 1.55" />
                  <feComponentTransfer><feFuncA type="table" tableValues="0 0 0 0 0.05 0.7 0.05 0 0 0" /></feComponentTransfer>
                </filter>
                <linearGradient id="calc-sfuma" x1="0" y1="150" x2="0" y2="950" gradientUnits="userSpaceOnUse">
                  <stop offset="0" stopColor="#fff" stopOpacity="1" />
                  <stop offset="0.55" stopColor="#fff" stopOpacity="0.35" />
                  <stop offset="1" stopColor="#fff" stopOpacity="0" />
                </linearGradient>
                <mask id="calc-maschera"><rect width="700" height="1100" fill="url(#calc-sfuma)" /></mask>
              </defs>
              <rect width="700" height="1100" filter="url(#calc-riflessi)" mask="url(#calc-maschera)" />
            </svg>
          </div>
          {/* la linea nera sul fondo della corsia, con la "T" in cima (ferma) */}
          <svg className="absolute inset-0 w-full h-full" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">
            <g fill="#06286f" opacity="0.28">
              <rect x="192" y="108" width="16" height="400" rx="4" />
              <rect x="160" y="100" width="80" height="14" rx="4" />
            </g>
          </svg>
        </div>

        <div className="relative w-full max-w-[400px] mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Marchio className="w-9 h-9 shadow-[0_4px_12px_rgba(4,26,77,0.35)]" />
            <div className="leading-tight min-w-0">
              <p className="font-display text-[17px] font-bold">Calcolatrice tempi</p>
              <p className="text-[12px] font-semibold text-[rgba(255,255,255,0.75)]">SwimLine4</p>
            </div>
          </div>
          <button ref={chiudi} type="button" onClick={onChiudi} aria-label="Chiudi la calcolatrice"
            className="w-11 h-11 shrink-0 rounded-full bg-[rgba(255,255,255,0.16)] ring-1 ring-inset ring-[rgba(255,255,255,0.25)] text-[#ffffff] flex items-center justify-center active:scale-95 transition-transform">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>

        {/* lo schermo: in chiaro il conto, sotto il tempo grande; si striscia col dito per cancellare l'ultima cifra */}
        <div className="relative w-full max-w-[400px] mx-auto flex-1 min-h-0 flex flex-col justify-end text-right select-none touch-pan-y"
          onPointerDown={inizioDito} onPointerUp={fineDito} onPointerCancel={() => { dito.current = null }}>
          {vuota ? (
            <p className="text-[15px] font-medium text-[rgba(255,255,255,0.85)] leading-snug [text-shadow:0_1px_8px_rgba(4,26,77,0.5)]">
              Scrivi 69 e vedi 1'09"00.<br />Con <b className="font-bold text-[#ffffff]">min</b> scrivi i minuti: 1 min 5,3 = 1'05"30.
            </p>
          ) : (
            <p className="text-[22px] font-semibold text-[rgba(255,255,255,0.8)] tabular-nums leading-tight break-words [text-shadow:0_1px_8px_rgba(4,26,77,0.5)]">{sopra}</p>
          )}
          <p aria-live="polite" className={`${misura} font-display font-bold leading-[1.05] tabular-nums truncate [text-shadow:0_4px_24px_rgba(4,26,77,0.45)]`}>{grande}</p>
        </div>

        <div className="relative w-full max-w-[400px] mx-auto"><Corda /></div>

        {/* i tasti, disposti come la calcolatrice del telefono; "min" al posto di +/− per scrivere i minuti */}
        <div className="relative grid grid-cols-4 gap-[14px] w-full max-w-[400px] mx-auto">
          {inCorso
            ? <Tasto tipo="funzione" onClick={() => tocca('⌫')} etichetta="Cancella una cifra"><Cancella /></Tasto>
            : <Tasto tipo="funzione" onClick={() => tocca('AC')} etichetta="Cancella tutto"><span className="text-[28px] font-bold">AC</span></Tasto>}
          <Tasto tipo="funzione" onClick={() => tocca('′')} etichetta="Minuti"><span className="text-[24px] font-bold">min</span></Tasto>
          <Tasto tipo="funzione" onClick={() => tocca('%')} etichetta="Percentuale"><span className="text-[30px] font-bold">%</span></Tasto>
          <Tasto tipo="segno" acceso={acceso === '÷'} onClick={() => tocca('÷')} etichetta="Diviso"><span className="text-[42px] font-bold">÷</span></Tasto>
          {['7', '8', '9'].map((n) => <Tasto key={n} onClick={() => tocca(n)}>{n}</Tasto>)}
          <Tasto tipo="segno" acceso={acceso === '×'} onClick={() => tocca('×')} etichetta="Per"><span className="text-[42px] font-bold">×</span></Tasto>
          {['4', '5', '6'].map((n) => <Tasto key={n} onClick={() => tocca(n)}>{n}</Tasto>)}
          <Tasto tipo="segno" acceso={acceso === '−'} onClick={() => tocca('−')} etichetta="Meno"><span className="text-[42px] font-bold">−</span></Tasto>
          {['1', '2', '3'].map((n) => <Tasto key={n} onClick={() => tocca(n)}>{n}</Tasto>)}
          <Tasto tipo="segno" acceso={acceso === '+'} onClick={() => tocca('+')} etichetta="Più"><span className="text-[42px] font-bold">+</span></Tasto>
          <Tasto largo onClick={() => tocca('0')}>0</Tasto>
          <Tasto onClick={() => tocca(',')} etichetta="Virgola">,</Tasto>
          <Tasto tipo="uguale" onClick={() => tocca('=')} etichetta="Uguale"><span className="text-[42px] font-bold">=</span></Tasto>
        </div>
      </div>
    </div>
  )
}
