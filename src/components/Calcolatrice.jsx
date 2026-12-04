import { useEffect, useRef, useState } from 'react'
import { INIZIO, premi, schermo } from '../lib/calcolatrice'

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

// Colori dei tasti, come la calcolatrice del telefono: numeri grigio scuro, funzioni grigio chiaro, segni arancioni
const TASTO = {
  numero: 'bg-[#333333] text-white active:bg-[#737373]',
  funzione: 'bg-[#a5a5a5] text-black active:bg-[#d9d9d9]',
  segno: 'bg-[#ff9f0a] text-white active:bg-[#fcc78d]',
}

// Il carattere delle calcolatrici dei telefoni: sottile e pulito (quello di sistema, su iPhone è quello di Apple)
const CARATTERE = { fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Helvetica, Arial, sans-serif' }

// acceso: il segno appena premuto diventa bianco con la scritta arancione, come sulla calcolatrice
function Tasto({ tipo = 'numero', onClick, etichetta, largo = false, acceso = false, children }) {
  const tocca = () => {
    try { navigator.vibrate?.(8) } catch { /* telefoni senza vibrazione */ }
    onClick()
  }
  return (
    <button type="button" onClick={tocca} aria-label={etichetta} aria-pressed={tipo === 'segno' ? acceso : undefined}
      className={`${acceso ? 'bg-white text-[#ff9f0a]' : TASTO[tipo]} ${largo ? 'col-span-2 justify-start pl-[11%]' : 'aspect-square justify-center'} rounded-full flex items-center select-none touch-manipulation transition-colors duration-200 active:duration-0 text-[36px] font-normal`}>
      {children}
    </button>
  )
}

const Cancella = () => (
  <svg viewBox="0 0 24 24" className="w-8 h-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M9 5h11v14H9l-6-7z" /><path d="m12 9 5 6m0-6-5 6" strokeLinecap="round" /></svg>
)

// La calcolatrice dei tempi: una calcolatrice normale (+ − × ÷ = %) che mostra i numeri come tempi.
// Scrivi 69 e vedi 1'09"00; 30,5 + 30,8 + 30,8 + 31 = 2'03"10. Per coach, atleta e genitore.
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
  const misura = grande.length > 11 ? 'text-[46px]' : grande.length > 9 ? 'text-[56px]' : grande.length > 7 ? 'text-[68px]' : 'text-[84px]'
  const inizioDito = (e) => { dito.current = e.clientX }
  const fineDito = (e) => {
    if (dito.current !== null && Math.abs(e.clientX - dito.current) > 40) tocca('⌫')
    dito.current = null
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/50" onClick={onChiudi}>
      <div role="dialog" aria-modal="true" aria-label="Calcolatrice dei tempi"
        style={CARATTERE}
        className="w-full sm:max-w-[400px] h-[100dvh] max-h-[100dvh] sm:h-[800px] sm:max-h-[92vh] bg-black text-white sm:rounded-[40px] flex flex-col px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-end">
          <button ref={chiudi} type="button" onClick={onChiudi} aria-label="Chiudi la calcolatrice"
            className="w-11 h-11 rounded-full bg-[#1c1c1e] text-[#d1d1d6] flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>

        {/* lo schermo: in grigio il conto, sotto il numero grande; si striscia col dito per cancellare l'ultima cifra */}
        <div className="flex-1 min-h-0 flex flex-col justify-end text-right select-none touch-pan-y pb-2"
          onPointerDown={inizioDito} onPointerUp={fineDito} onPointerCancel={() => { dito.current = null }}>
          {vuota ? (
            <p className="text-[15px] text-[#8e8e93] leading-snug">
              Scrivi 69 e vedi 1'09"00.<br />Con <b className="text-[#d1d1d6] font-semibold">min</b> scrivi i minuti: 1 min 5,3 = 1'05"30.
            </p>
          ) : (
            <p className="text-[24px] font-light text-[#8e8e93] tabular-nums leading-tight break-words">{sopra}</p>
          )}
          <p aria-live="polite" className={`${misura} font-extralight leading-[1.05] tracking-[-0.02em] tabular-nums truncate`}>{grande}</p>
        </div>

        {/* i tasti, come la calcolatrice del telefono; "min" al posto di +/− per scrivere i minuti */}
        <div className="grid grid-cols-4 gap-[14px] w-full max-w-[360px] mx-auto">
          {inCorso
            ? <Tasto tipo="funzione" onClick={() => tocca('⌫')} etichetta="Cancella una cifra"><Cancella /></Tasto>
            : <Tasto tipo="funzione" onClick={() => tocca('AC')} etichetta="Cancella tutto"><span className="text-[32px]">AC</span></Tasto>}
          <Tasto tipo="funzione" onClick={() => tocca('′')} etichetta="Minuti"><span className="text-[26px] font-medium">min</span></Tasto>
          <Tasto tipo="funzione" onClick={() => tocca('%')} etichetta="Percentuale">%</Tasto>
          <Tasto tipo="segno" acceso={acceso === '÷'} onClick={() => tocca('÷')} etichetta="Diviso"><span className="text-[44px]">÷</span></Tasto>
          {['7', '8', '9'].map((n) => <Tasto key={n} onClick={() => tocca(n)}>{n}</Tasto>)}
          <Tasto tipo="segno" acceso={acceso === '×'} onClick={() => tocca('×')} etichetta="Per"><span className="text-[44px]">×</span></Tasto>
          {['4', '5', '6'].map((n) => <Tasto key={n} onClick={() => tocca(n)}>{n}</Tasto>)}
          <Tasto tipo="segno" acceso={acceso === '−'} onClick={() => tocca('−')} etichetta="Meno"><span className="text-[44px]">−</span></Tasto>
          {['1', '2', '3'].map((n) => <Tasto key={n} onClick={() => tocca(n)}>{n}</Tasto>)}
          <Tasto tipo="segno" acceso={acceso === '+'} onClick={() => tocca('+')} etichetta="Più"><span className="text-[44px]">+</span></Tasto>
          <Tasto largo onClick={() => tocca('0')}>0</Tasto>
          <Tasto onClick={() => tocca(',')} etichetta="Virgola">,</Tasto>
          <Tasto tipo="segno" onClick={() => tocca('=')} etichetta="Uguale"><span className="text-[44px]">=</span></Tasto>
        </div>
      </div>
    </div>
  )
}
