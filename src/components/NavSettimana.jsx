import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { lunediDi } from '../lib/presenze'
import { addGiorni } from '../lib/pianoSquadra'
import { intervalloSettimana } from '../lib/riepilogo'

export const VISTE_RIEPILOGO = ['Settimana', 'Stagione']

// ?settimana=2026-12-14 arriva dalla card di Oggi (il lunedì si apre la settimana appena finita)
export function useSettimanaScelta() {
  const [params] = useSearchParams()
  return useState(() => {
    const s = params.get('settimana') || ''
    const questa = lunediDi()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) return questa
    const lunedi = lunediDi(new Date(s + 'T12:00:00'))
    return lunedi > questa ? questa : lunedi
  })
}

// Frecce per sfogliare un periodo alla volta (settimana o stagione)
export function Frecce({ titolo, sotto, onPrima, onDopo, ultimo, cosa }) {
  return (
    <nav aria-label={cosa} className="bg-white rounded-3xl p-1 mb-3 flex items-center justify-between lg:max-w-md">
      <button type="button" onClick={onPrima} aria-label={`${cosa} precedente`}
        className="cliccabile w-11 h-11 rounded-full text-slate-500 text-xl font-bold hover:bg-bordo">‹</button>
      <div className="text-center">
        <p className="font-bold text-abisso">{titolo}</p>
        {sotto && <p className="text-xs text-slate-500">{sotto}</p>}
      </div>
      <button type="button" onClick={onDopo} disabled={ultimo} aria-label={`${cosa} successiva`}
        className="cliccabile w-11 h-11 rounded-full text-slate-500 text-xl font-bold hover:bg-bordo disabled:opacity-30">›</button>
    </nav>
  )
}

export default function NavSettimana({ lunedi, onCambia }) {
  const questa = lunediDi()
  const nome = lunedi === questa ? 'Questa settimana' : lunedi === addGiorni(questa, -7) ? 'Settimana scorsa' : null
  return (
    <Frecce cosa="Settimana" titolo={nome || intervalloSettimana(lunedi)} sotto={nome && intervalloSettimana(lunedi)}
      onPrima={() => onCambia(addGiorni(lunedi, -7))} onDopo={() => onCambia(addGiorni(lunedi, 7))} ultimo={lunedi >= questa} />
  )
}
