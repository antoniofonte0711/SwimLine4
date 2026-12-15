import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { abbinaTempiAtleta, letturaRiga } from '../lib/pianoSquadra'
import { caselleDiRiga } from '../lib/varianti'
import { tempoInSecondi } from '../lib/tempo'
import { coloreLavoro } from '../lib/lavori'

// Coach: tutta la squadra insieme. Un blocco per ogni lavoro del piano (es. "6 × 50 stile libero"),
// dentro ogni atleta con il suo MIGLIOR tempo; toccando l'atleta si aprono tutti i suoi passaggi.
export default function RisultatiSquadra({ piano, atleti, giorno }) {
  const [tempi, setTempi] = useState([])
  const [aperti, setAperti] = useState({}) // "riga-atleta" -> true
  const [caricato, setCaricato] = useState(false)
  const righe = piano?.righe || []
  const idAtleti = atleti.map((a) => a.id).join(',')

  useEffect(() => {
    let attivo = true
    setCaricato(false)
    if (!atleti.length) { setTempi([]); setCaricato(true); return }
    supabase.from('allenamenti').select('*').in('atleta_id', atleti.map((a) => a.id)).eq('data_allenamento', giorno).order('created_at')
      .then(({ data }) => { if (attivo) { setTempi(data || []); setCaricato(true) } })
    return () => { attivo = false }
  }, [idAtleti, giorno]) // eslint-disable-line react-hooks/exhaustive-deps

  // per ogni atleta: i passaggi di ogni riga del piano
  const perAtleta = useMemo(() => {
    const m = {}
    atleti.forEach((a) => {
      const mie = tempi.filter((t) => t.atleta_id === a.id)
      const abb = abbinaTempiAtleta(righe, mie)
      m[a.id] = righe.map((r, i) => (letturaRiga(r, abb[i]).valori || []).map((x) => x || ''))
    })
    return m
  }, [tempi, atleti, piano]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!caricato) return <p className="text-center text-slate-500 py-6">Carico…</p>
  if (!righe.length) return <p className="text-sm text-slate-500 bg-white rounded-3xl p-5 text-center shadow-card">Nessun allenamento scritto in questo giorno.</p>

  return (
    <div className="space-y-3">
      {righe.map((r, i) => {
        const n = caselleDiRiga(r).length || Number(r.ripetizioni) || 1
        const con = atleti.map((a) => {
          const v = perAtleta[a.id]?.[i] || []
          const secondi = v.map((x) => tempoInSecondi(x)).filter((x) => Number.isFinite(x) && x > 0)
          const migliore = secondi.length ? Math.min(...secondi) : null
          return { a, v, migliore, bestTesto: migliore == null ? '' : v.find((x) => tempoInSecondi(x) === migliore) }
        })
        const conTempi = con.filter((x) => x.v.some(Boolean)).sort((x, y) => (x.migliore ?? 1e9) - (y.migliore ?? 1e9))
        const senza = con.filter((x) => !x.v.some(Boolean))
        return (
          <div key={i} className="bg-white rounded-3xl p-4 shadow-card">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${coloreLavoro(r.tipo_lavoro)}`}>{r.tipo_lavoro}</span>
              <p className="font-bold">{n} × {r.distanza} <span className="font-semibold text-slate-500">{r.stile}</span></p>
            </div>
            {conTempi.length === 0 && <p className="text-sm text-slate-400">Nessun tempo scritto.</p>}
            <ul className="divide-y divide-slate-100">
              {conTempi.map(({ a, v, bestTesto }) => {
                const k = `${i}-${a.id}`
                return (
                  <li key={a.id}>
                    <button type="button" onClick={() => setAperti((o) => ({ ...o, [k]: !o[k] }))} aria-expanded={!!aperti[k]}
                      className="w-full flex items-center justify-between gap-3 py-2.5 min-h-[44px] text-left">
                      <span className="font-semibold text-sm truncate">{a.cognome} {a.nome}</span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className="text-xs text-slate-400">migliore</span>
                        <span className="font-bold text-blue-600 tabular-nums">{bestTesto}</span>
                        <span className={`text-slate-400 transition ${aperti[k] ? 'rotate-90' : ''}`} aria-hidden="true">›</span>
                      </span>
                    </button>
                    {aperti[k] && (
                      <div className="flex flex-wrap gap-1.5 pb-3">
                        {Array.from({ length: Math.max(n, v.length) }, (_, j) => (
                          <span key={j} className={`text-xs font-semibold px-2 py-1 rounded-lg tabular-nums ${v[j] ? 'bg-blue-50 text-blue-700' : 'bg-slate-50 text-slate-300'}`}>
                            {j + 1}ª {v[j] || '–'}
                          </span>
                        ))}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            {senza.length > 0 && conTempi.length > 0 && (
              <p className="text-xs text-slate-400 mt-2">Senza tempi: {senza.map((x) => x.a.nome).join(', ')}</p>
            )}
          </div>
        )
      })}
    </div>
  )
}
