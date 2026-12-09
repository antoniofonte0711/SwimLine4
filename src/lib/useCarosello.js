// Scorrimento "a pagine" come nelle app dei registri: tre pannelli affiancati (prima, ora, dopo).
// Il dito trascina i pannelli in modo continuo; al rilascio si ferma sul pannello più vicino
// (o su quello successivo se il gesto è stato veloce) con una frenata morbida.
// La pagina nuova viene "confermata" (onCambio) solo a fine animazione, e i pannelli tornano al centro
// senza che si veda nulla.
import { useCallback, useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'

const DURATA = 300
const CURVA = 'cubic-bezier(0.22, 1, 0.36, 1)'
const riduciMovimento = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function useCarosello(onCambio) {
  const pista = useRef(null)
  const cb = useRef(onCambio)
  useEffect(() => { cb.current = onCambio })
  const s = useRef({ giu: false, x0: 0, y0: 0, t0: 0, dx: 0, larg: 0, orizz: null, mosso: false, occupato: false, ultimo: 0 })

  const metti = (px, anima) => {
    const el = pista.current
    if (!el) return
    el.style.transition = anima ? `transform ${riduciMovimento() ? 0 : DURATA}ms ${CURVA}` : 'none'
    el.style.transform = `translate3d(calc(-100% + ${px}px),0,0)`
  }

  // dir: +1 pagina dopo, -1 pagina prima, 0 resta dov'è
  const concludi = useCallback((dir) => {
    const el = pista.current
    const st = s.current
    if (!el) return
    st.occupato = true
    let fatto = false
    let timer
    const fine = () => {
      if (fatto) return
      fatto = true
      el.removeEventListener('transitionend', alFine)
      clearTimeout(timer)
      if (dir) flushSync(() => cb.current(dir))
      metti(0, false)
      st.occupato = false
    }
    const alFine = (e) => { if (e.target === el && e.propertyName === 'transform') fine() }
    el.addEventListener('transitionend', alFine)
    timer = setTimeout(fine, (riduciMovimento() ? 0 : DURATA) + 80)
    metti(dir ? -dir * st.larg : 0, true)
  }, [])

  const vai = useCallback((dir) => {
    const st = s.current
    if (st.occupato || !pista.current) return
    st.larg = pista.current.parentElement.clientWidth
    concludi(dir)
  }, [concludi])

  const gestori = {
    onPointerDown(e) {
      const st = s.current
      if (st.occupato || (e.pointerType === 'mouse' && e.button !== 0)) return
      st.giu = true
      st.x0 = e.clientX
      st.y0 = e.clientY
      st.t0 = e.timeStamp
      st.dx = 0
      st.larg = e.currentTarget.parentElement.clientWidth
      st.orizz = null
      st.mosso = false
    },
    onPointerMove(e) {
      const st = s.current
      if (!st.giu) return
      const dx = e.clientX - st.x0
      const dy = e.clientY - st.y0
      if (st.orizz === null) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        st.orizz = Math.abs(dx) > Math.abs(dy)
        if (st.orizz) {
          st.mosso = true
          try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* non importante */ }
        }
      }
      if (!st.orizz) return
      st.dx = dx
      metti(Math.max(-st.larg, Math.min(st.larg, dx)), false)
    },
    onPointerUp(e) {
      const st = s.current
      if (!st.giu) return
      st.giu = false
      if (!st.mosso) return
      st.ultimo = Date.now()
      const v = st.dx / Math.max(1, e.timeStamp - st.t0) // px per millisecondo
      const lungo = Math.abs(st.dx) > st.larg * 0.3
      const veloce = Math.abs(v) > 0.5 && Math.abs(st.dx) > 24
      concludi(lungo || veloce ? (st.dx < 0 ? 1 : -1) : 0)
    },
    onPointerCancel() {
      const st = s.current
      if (!st.giu) return
      st.giu = false
      if (st.mosso) concludi(0)
    },
    // dopo un trascinamento il rilascio non deve contare come tocco su un giorno
    onClickCapture(e) {
      if (Date.now() - s.current.ultimo < 350) { e.stopPropagation(); e.preventDefault() }
    },
  }

  return { pista, gestori, vai }
}

// Stile della pista: parte dal pannello centrale. Il movimento lo gestisce l'hook sul DOM, non React.
export const STILE_PISTA = { display: 'flex', transform: 'translate3d(-100%,0,0)', willChange: 'transform', touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none' }
