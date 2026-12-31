import { parzialiGara } from '../lib/parzialiGara'

function Tabella({ righe, con100 }) {
  return (
    <table className="w-full text-sm text-right tabular-nums">
      <thead>
        <tr className="text-xs text-slate-500">
          <th scope="col" className="text-left font-semibold py-1">Metri</th>
          <th scope="col" className="font-semibold py-1">Passaggio</th>
          <th scope="col" className="font-semibold py-1">Ogni 50</th>
          {con100 && <th scope="col" className="font-semibold py-1">Ogni 100</th>}
        </tr>
      </thead>
      <tbody>
        {righe.map((r) => (
          <tr key={r.a} className="border-t border-gray-100">
            <th scope="row" className="text-left font-semibold text-slate-600 py-1">{r.a}</th>
            <td className="text-slate-600 py-1">{r.passaggio}</td>
            <td className="font-bold text-blue-700 py-1">{r.p50 || '–'}</td>
            {con100 && <td className="font-bold text-abisso py-1">{r.a % 100 ? '' : r.p100 || '–'}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// Passaggio, parziale dei 50 e parziale dei 100 di una gara (dai 100 m in su).
// Nelle gare lunghe (800, 1500) si vedono subito i 100 e la tabella ogni 50 si apre toccando.
// elenco: se la tabella non c'è (es. 50 m), scrive i passaggi in fila
export default function ParzialiGara({ g, elenco = false }) {
  const righe = parzialiGara(g)
  if (!righe.length) {
    return elenco && g.passaggi?.length > 0
      ? <p className="text-xs text-slate-500 mt-2">Passaggi: {g.passaggi.map((p) => p || '–').join(' · ')}</p> : null
  }
  const d = Number(g.distanza)
  if (d <= 400) return <div className="mt-2"><Tabella righe={righe} con100={d >= 200} /></div>
  const cento = righe.filter((r) => r.p100)
  return (
    <div className="mt-2">
      {cento.length > 0 && (
        <>
          <p className="text-xs font-bold text-slate-500 mb-1">Ogni 100 m</p>
          <ul className="flex flex-wrap gap-1.5">
            {cento.map((r) => (
              <li key={r.a} className="text-xs bg-blue-50 rounded-lg px-2 py-1 whitespace-nowrap">
                <span className="text-slate-600">{r.a - 100}–{r.a}</span> <b className="text-blue-700 tabular-nums">{r.p100}</b>
              </li>
            ))}
          </ul>
        </>
      )}
      <details className="mt-1">
        <summary className="min-h-[44px] py-3 text-sm font-bold text-blue-700 cursor-pointer">Parziali ogni 50 m</summary>
        <Tabella righe={righe} con100 />
      </details>
    </div>
  )
}
