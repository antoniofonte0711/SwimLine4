import { useEffect, useRef } from 'react'
import { gradi, LANCETTE, nuovoOrologio } from '../lib/orologio'
import { usePreferenze } from '../lib/preferenze'

// Il disegno dell'orologio, per il pallino in alto accanto alla calcolatrice
export function IconaOrologio({ className = 'w-5 h-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="m8 8 8 8M16 8l-8 8M12 5.6v.01M18.4 12h.01M12 18.4v.01M5.6 12h.01" />
    </svg>
  )
}

// Un azzurro pieno, senza sfumatura: lo stesso colore riempie anche le fasce ai lati che il telefono lascia fuori
const AZZURRO = '#0b5fe0'

// In orizzontale l'iPhone lascia ai lati due fasce col colore di fondo della pagina (chiaro): finché l'orologio è
// aperto si colora di azzurro il fondo e si chiede al telefono di usare tutto lo schermo. Alla chiusura torna com'era.
function tuttoAzzurro() {
  const fondi = [document.documentElement, document.body].map((el) => [el, el.style.backgroundColor])
  fondi.forEach(([el]) => { el.style.backgroundColor = AZZURRO })
  const meta = [['meta[name="viewport"]', (v) => `${v}, viewport-fit=cover`], ['meta[name="theme-color"]', () => AZZURRO]]
    .flatMap(([cerca, nuovo]) => {
      const el = document.querySelector(cerca)
      if (!el) return []
      const prima = el.getAttribute('content')
      el.setAttribute('content', nuovo(prima))
      return [[el, prima]]
    })
  return () => {
    fondi.forEach(([el, prima]) => { el.style.backgroundColor = prima })
    meta.forEach(([el, prima]) => el.setAttribute('content', prima))
  }
}

const TACCHE = Array.from({ length: 60 }, (_, i) => i)
const NUMERI = [0, 10, 20, 30, 40, 50]

// L'orologio da vasca, uguale a quello appeso in piscina: quadrato bianco col bordo blu, tacche a cuneo ogni
// 5 secondi e quattro lancette a 15 secondi una dall'altra. Solo l'orologio: niente tasti né tempi.
// Segna i secondi dell'ora vera, quindi non va fatto partire. Colori fissi anche col tema scuro.
export default function OrologioVasca({ onChiudi }) {
  const lancette = useRef([])
  const chiudi = useRef(null)
  const [pref] = usePreferenze()

  useEffect(() => {
    const orologio = nuovoOrologio()
    let giro
    const muovi = () => {
      const ms = orologio.adesso()
      LANCETTE.forEach((l, i) => lancette.current[i]?.setAttribute('transform', `rotate(${gradi(ms, l.avanti)} 200 200)`))
      giro = requestAnimationFrame(muovi)
    }
    const torna = () => { if (document.visibilityState === 'visible') orologio.rileggi() }
    muovi()
    document.addEventListener('visibilitychange', torna)
    return () => {
      cancelAnimationFrame(giro)
      document.removeEventListener('visibilitychange', torna)
    }
  }, [])

  // lo schermo resta acceso; se si cambia app il telefono toglie il blocco, quindi al ritorno si richiede
  useEffect(() => {
    let blocco
    let aperto = true
    const chiedi = () => {
      if (!pref.schermoAcceso || document.visibilityState !== 'visible') return
      navigator.wakeLock?.request('screen').then((b) => { if (aperto) blocco = b; else b.release() }).catch(() => {})
    }
    chiedi()
    document.addEventListener('visibilitychange', chiedi)
    return () => {
      aperto = false
      document.removeEventListener('visibilitychange', chiedi)
      blocco?.release?.()
    }
  }, [pref.schermoAcceso])

  useEffect(tuttoAzzurro, [])

  useEffect(() => {
    const prima = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    chiudi.current?.focus()
    const giu = (e) => { if (e.key === 'Escape') onChiudi() }
    window.addEventListener('keydown', giu)
    return () => {
      document.body.style.overflow = prima
      window.removeEventListener('keydown', giu)
    }
  }, [onChiudi])

  return (
    <div role="dialog" aria-modal="true" aria-label="Orologio da vasca"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0b5fe0]">
      <svg viewBox="0 0 400 400" role="img" aria-label="Orologio con quattro lancette, una ogni 15 secondi"
        className="w-[min(96vw,96dvh)] h-[min(96vw,96dvh)] landscape:w-[min(96dvh,calc(100vw-9rem))] landscape:h-[min(96dvh,calc(100vw-9rem))]">
        <rect width="400" height="400" rx="5" fill="#00007a" />
        <rect x="9" y="9" width="382" height="382" rx="2" fill="#f7f7f7" />
        {TACCHE.map((i) => (
          <path key={i} transform={`rotate(${i * 6} 200 200)`} d={i % 5 ? 'M199 17h2v26h-2z' : 'M194 17h12L200 50Z'} fill="#111111" />
        ))}
        {NUMERI.map((n) => {
          const a = n * Math.PI / 30
          return (
            <text key={n} x={200 + 128 * Math.sin(a)} y={201 - 128 * Math.cos(a)} fontSize="35" fontWeight="600" fill="#111111"
              textAnchor="middle" dominantBaseline="central" fontFamily="Helvetica, Arial, sans-serif" letterSpacing="0">{n}</text>
          )
        })}
        <image href="/logo/swimline4-scritta.png" x="166" y="119" width="68" height="17" />
        {LANCETTE.map((l, i) => (
          <g key={l.colore} ref={(e) => { lancette.current[i] = e }} data-lancetta={l.avanti}>
            <path d="M200 200L188.5 188.5L198 41h4L211.5 188.5Z" fill={l.colore} />
          </g>
        ))}
      </svg>
      <button ref={chiudi} type="button" onClick={onChiudi} aria-label="Chiudi l'orologio"
        className="absolute right-[max(env(safe-area-inset-right),1rem)] top-[max(env(safe-area-inset-top),0.75rem)] w-11 h-11 rounded-full bg-[rgba(255,255,255,0.16)] ring-1 ring-inset ring-[rgba(255,255,255,0.25)] text-[#ffffff] flex items-center justify-center active:scale-95 transition-transform">
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>
  )
}
