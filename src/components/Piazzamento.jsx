import { testoPartenza, testoPiazzamento } from '../lib/piazzamento'

// Serie e corsia (lista di partenza), poi posto in batteria e in classifica (risultati ufficiali)
export default function Piazzamento({ g }) {
  const partenza = testoPartenza(g)
  const righe = testoPiazzamento(g?.piazzamento)
  if (!righe.length && !partenza.length) return null
  return (
    <p className="text-xs font-semibold text-blue-700 mt-2">
      {partenza.map((r, i) => <span key={r} className={`block ${i ? 'text-slate-500' : ''}`}>{i ? '' : '🏊 '}{r}</span>)}
      {righe.map((r) => <span key={r} className="block">🏁 {r}</span>)}
    </p>
  )
}
