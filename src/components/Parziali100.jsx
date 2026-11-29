import { parziali100 } from '../lib/parziali100'

// Il tempo di ogni 100 m della gara (dai 200 m in su), calcolato dai passaggi
export default function Parziali100({ g }) {
  const lista = parziali100(g)
  if (!lista.length) return null
  return (
    <div className="mt-2">
      <p className="text-xs font-bold text-slate-500 mb-1">Ogni 100 m</p>
      <ul className="flex flex-wrap gap-1.5">
        {lista.map((x) => (
          <li key={x.a} className="text-xs bg-blue-50 rounded-lg px-2 py-1 whitespace-nowrap">
            <span className="text-slate-600">{x.da}–{x.a}</span> <b className="text-blue-700 tabular-nums">{x.tempo}</b>
          </li>
        ))}
      </ul>
    </div>
  )
}
