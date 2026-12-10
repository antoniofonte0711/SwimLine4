import { useEffect, useRef, useState } from 'react'
import { creaVasca } from '../lib/vascaViva'

// colore che si vede per un istante, mentre la vasca si disegna
const ATTESA = {
  alto: 'linear-gradient(160deg, #1673bd 0%, #0a4a96 55%, #052d6b 100%)',
  sotto: 'linear-gradient(180deg, #0a4686 0%, #052f6c 47%, #031c48 100%)',
}

// una tela per scena, riusata passando da una schermata all'altra (ingresso → registrazione): niente stacco
const pronte = {}

function prendi(scena) {
  if (pronte[scena]) return pronte[scena]
  const tela = document.createElement('canvas')
  tela.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'
  const voce = { tela, suGuasto: null, scadenza: 0 }
  voce.vasca = creaVasca(tela, scena, {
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
    // un giro dopo: prima compaiono scritte e pulsanti, poi l'acqua
    const attesa = setTimeout(() => {
      voce = prendi(scena)
      if (!voce || !posto.current) { setGuasta(true); return }
      clearTimeout(voce.scadenza)
      voce.suGuasto = () => setGuasta(true)
      posto.current.appendChild(voce.tela)
      voce.vasca.avvia()
      if (import.meta.env.DEV) window.__vasca = voce.vasca
    }, 0)
    return () => {
      clearTimeout(attesa)
      if (!voce) return
      const v = voce
      v.suGuasto = null
      v.vasca.ferma()
      v.tela.remove()
      // dentro l'app non serve più: dopo un minuto si libera la memoria
      v.scadenza = setTimeout(() => { v.vasca.distruggi(); if (pronte[scena] === v) delete pronte[scena] }, 60000)
    }
  }, [scena])

  if (guasta) return riserva
  return (
    <div aria-hidden="true" className="fixed inset-x-0 top-0 h-screen overflow-hidden pointer-events-none" style={{ background: ATTESA[scena] }}>
      <div ref={posto} className="absolute inset-0" />
    </div>
  )
}
