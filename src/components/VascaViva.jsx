import { useEffect, useRef, useState } from 'react'

// colore che si vede per un istante, mentre la vasca si disegna
const ATTESA = {
  alto: 'linear-gradient(160deg, #1673bd 0%, #0a4a96 55%, #052d6b 100%)',
}
// per la vasca sott'acqua: la stessa scena ferma, in immagine (vedi index.css)
const FERMA = { sotto: 'vasca-ferma-sotto' }
const CORNICE = 'fixed inset-x-0 top-0 h-screen overflow-hidden pointer-events-none'

// il disegno della vasca si scarica a parte, solo da chi apre le schermate d'ingresso (chi è già dentro l'app non lo scarica)
let modulo = null
const carica = () => (modulo ??= import('../lib/vascaViva'))

// una tela per scena, riusata passando da una schermata all'altra (ingresso → registrazione): niente stacco
const pronte = {}

function prendi(creaVasca, scena) {
  if (pronte[scena]) return pronte[scena]
  const tela = document.createElement('canvas')
  tela.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'
  const voce = { tela, suGuasto: null, scadenza: 0 }
  // il tuffo d'entrata si vede una volta sola per visita
  let tuffo = false
  if (scena === 'sotto') {
    try {
      tuffo = !sessionStorage.getItem('vasca-tuffo')
      sessionStorage.setItem('vasca-tuffo', '1')
    } catch { /* senza memoria della scheda: niente tuffo */ }
  }
  voce.vasca = creaVasca(tela, scena, {
    tuffo,
    suGuasto: () => { if (pronte[scena] === voce) delete pronte[scena]; voce.suGuasto?.() },
  })
  if (!voce.vasca) return null
  pronte[scena] = voce
  return voce
}

// Sfondo animato. Se il telefono non lo sa disegnare mostra "riserva" (la vasca disegnata di sempre).
export default function VascaViva({ scena, riserva }) {
  const posto = useRef(null)
  const [guasta, setGuasta] = useState(false)

  useEffect(() => {
    let voce = null
    let spento = false
    carica().then(({ creaVasca }) => {
      if (spento) return
      voce = prendi(creaVasca, scena)
      if (!voce || !posto.current) { setGuasta(true); return }
      clearTimeout(voce.scadenza)
      voce.suGuasto = () => setGuasta(true)
      posto.current.appendChild(voce.tela)
      voce.vasca.avvia()
      if (import.meta.env.DEV) window.__vasca = voce.vasca
    }).catch(() => {
      modulo = null // la prossima volta si riprova a scaricarlo
      if (!spento) setGuasta(true)
    })
    return () => {
      spento = true
      if (!voce) return
      const v = voce
      v.suGuasto = null
      v.vasca.ferma()
      v.tela.remove()
      // dentro l'app non serve più: dopo un minuto si libera la memoria
      v.scadenza = setTimeout(() => { v.vasca.distruggi(); if (pronte[scena] === v) delete pronte[scena] }, 60000)
    }
  }, [scena])

  // se l'animazione non parte resta l'immagine ferma (o, per la vasca dall'alto, lo sfondo di sempre)
  if (guasta) return FERMA[scena] ? <div aria-hidden="true" className={`${CORNICE} ${FERMA[scena]}`} /> : riserva
  return (
    <div aria-hidden="true" className={`${CORNICE} ${FERMA[scena] ?? ''}`} style={FERMA[scena] ? undefined : { background: ATTESA[scena] }}>
      <div ref={posto} className="absolute inset-0" />
    </div>
  )
}
