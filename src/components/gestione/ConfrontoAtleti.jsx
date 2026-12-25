import { useCallback, useEffect, useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { supabase } from '../../lib/supabaseClient'
import { caricaTutto } from '../../lib/caricaTutto'
import { confronto, proveNuotate } from '../../lib/campo'
import { secondiInTempo } from '../../lib/tempo'
import { Scheda, Scheletro, Vuoto } from '../admin/ui'

const COLORI = ['#2563eb', '#dc2626', '#059669', '#9333ea']
const d = (g, opzioni = { day: 'numeric', month: 'short', year: '2-digit' }) => new Date(g + 'T12:00:00').toLocaleDateString('it-IT', opzioni)

// Fino a quattro atleti sulla stessa prova, con i tempi di gara
export default function ConfrontoAtleti({ squadra }) {
  const [gare, setGare] = useState(null)
  const [scelti, setScelti] = useState([])
  const [prova, setProva] = useState('')
  const [errore, setErrore] = useState('')
  const atleti = squadra.persone.filter((p) => p.ruolo !== 'genitore')
  const persone = atleti.map((p) => p.id).join()

  const carica = useCallback(async () => {
    const { data, error } = persone
      ? await caricaTutto(() => supabase.from('gare').select('id, atleta_id, distanza, stile, vasca, tempo, data_gara, da_confermare').in('atleta_id', persone.split(',')))
      : { data: [] }
    if (error) return setErrore('Non riesco a caricare i tempi: riprova tra poco.')
    setGare((data || []).filter((g) => !g.da_confermare))
  }, [persone])
  useEffect(() => { carica() }, [carica])

  if (errore) return <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2">{errore}</p>
  if (!gare) return <Scheletro righe={5} />

  const prove = proveNuotate(gare, scelti)
  const attuale = prove.some((p) => p.chiave === prova) ? prova : prove[0]?.chiave
  const { punti, riepilogo } = confronto(gare, scelti, attuale)
  const nome = (id) => atleti.find((a) => a.id === id)?.nome || ''
  const cambia = (id) => setScelti((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < 4 ? [...s, id] : s))

  return (
    <Scheda titolo="Confronto atleti" nota="Scegli fino a quattro atleti: si confrontano i tempi di gara nella stessa prova e vasca.">
      <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Atleti da confrontare">
        {atleti.map((a) => {
          const i = scelti.indexOf(a.id)
          return (
            <button key={a.id} type="button" aria-pressed={i >= 0} disabled={i < 0 && scelti.length >= 4} onClick={() => cambia(a.id)}
              style={i >= 0 ? { background: COLORI[i] } : undefined}
              className={`min-h-[40px] rounded-full px-3.5 text-sm font-bold disabled:opacity-40 ${i >= 0 ? 'text-white' : 'bg-slate-100 text-slate-700'}`}>{a.nome}</button>
          )
        })}
      </div>
      {!scelti.length ? <Vuoto titolo="Nessun atleta scelto">Tocca i nomi qui sopra.</Vuoto> : !attuale ? <Vuoto titolo="Nessun tempo di gara">Per questi atleti non ci sono ancora tempi.</Vuoto> : (
        <>
          <label className="text-sm font-semibold">Prova{' '}
            <select value={attuale} onChange={(e) => setProva(e.target.value)} className="min-h-[44px] border border-slate-200 bg-bordo rounded-xl px-3 font-semibold">
              {prove.map((p) => <option key={p.chiave} value={p.chiave}>{p.etichetta}</option>)}
            </select>
          </label>
          <div className="h-[340px] mt-3" role="img" aria-label="Andamento dei tempi: più in basso è più veloce">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={punti} margin={{ top: 10, right: 20, bottom: 0, left: 10 }}>
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="data" tickFormatter={(g) => d(g)} tick={{ fontSize: 12 }} />
                <YAxis domain={['auto', 'auto']} tickFormatter={secondiInTempo} tick={{ fontSize: 12 }} width={70} />
                <Tooltip formatter={(v, id) => [secondiInTempo(v), nome(id)]} labelFormatter={(g) => d(g)} />
                {scelti.map((id, i) => <Line key={id} dataKey={id} stroke={COLORI[i]} strokeWidth={2.5} dot={{ r: 4 }} connectNulls isAnimationActive={false} />)}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[15px] mt-3">
              <thead><tr className="text-left text-xs uppercase tracking-wide text-slate-500"><th className="py-2">Atleta</th><th>Gare</th><th>Primo tempo</th><th>Ultimo</th><th>Migliore</th><th>Migliorato di</th></tr></thead>
              <tbody>
                {riepilogo.map((r, i) => (
                  <tr key={r.id} className="border-t border-slate-100 tabular-nums">
                    <td className="py-2 font-bold"><span className="inline-block w-2.5 h-2.5 rounded-full mr-2" style={{ background: COLORI[i] }} />{nome(r.id)}</td>
                    <td>{r.gare || '—'}</td>
                    <td>{r.gare ? secondiInTempo(r.primo) : '—'}</td>
                    <td>{r.gare ? secondiInTempo(r.ultimo) : '—'}</td>
                    <td className="font-bold">{r.gare ? secondiInTempo(r.migliore) : '—'}</td>
                    <td>{r.gare > 1 && r.primo > r.migliore ? secondiInTempo(r.primo - r.migliore) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Scheda>
  )
}
