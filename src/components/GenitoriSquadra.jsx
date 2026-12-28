import { useCallback, useEffect, useState } from 'react'
import DalPiano from './DalPiano'
import { useRegole } from '../lib/regole'
import { supabase } from '../lib/supabaseClient'

// Il coach controlla quali genitori seguono i suoi atleti (anche chi non è più in squadra) e li può scollegare
export default function GenitoriSquadra({ squadra, versione }) {
  const { puo } = useRegole()
  const [righe, setRighe] = useState(null)
  const [errore, setErrore] = useState('')

  const carica = useCallback(async () => {
    const { data, error } = await supabase.rpc('genitori_della_squadra', { p_squadra: squadra.id })
    if (error) return setErrore('Non riesco a leggere i genitori collegati.')
    setErrore('')
    setRighe(data || [])
  }, [squadra.id])

  useEffect(() => { carica() }, [carica, versione])

  async function scollega(r) {
    if (!window.confirm(`${r.genitore} non vedrà più le gare e le presenze di ${r.atleta}. Continuare?`)) return
    const { error } = await supabase.from('genitori_figli').delete().eq('id', r.id)
    if (error) return setErrore('Non sono riuscito a scollegarlo: ' + error.message)
    carica()
  }

  if (!puo('p_genitori')) return <DalPiano piano="Base">L'accesso per i genitori: vedono gare e presenze dei figli.</DalPiano>
  if (!errore && !righe?.length) return null
  return (
    <div className="bg-white rounded-3xl p-5 shadow-card mb-3">
      <p className="font-bold">Genitori collegati</p>
      <p className="text-xs text-slate-500 mb-1">Chi vede le gare e le presenze di un atleta. Se non è un suo genitore, scollegalo.</p>
      {errore && <p className="text-sm text-white bg-red-600 rounded-lg px-3 py-2 mt-2">{errore}</p>}
      {righe?.map((r, i) => (
        <div key={r.id} className={`flex items-center justify-between gap-3 py-3 ${i ? 'border-t border-gray-100' : ''}`}>
          <div className="min-w-0">
            <p className="font-semibold truncate">{r.genitore || 'Senza nome'}</p>
            <p className="text-xs text-slate-500">
              {r.stato === 'in_attesa' ? 'Ha chiesto di seguire' : 'Segue'} {r.atleta}
              {!r.in_squadra && <span className="font-bold text-amber-700"> · non è in questa squadra</span>}
            </p>
          </div>
          <button type="button" onClick={() => scollega(r)} className="text-sm font-semibold text-red-600 px-3 min-h-[44px] shrink-0">Scollega</button>
        </div>
      ))}
    </div>
  )
}
