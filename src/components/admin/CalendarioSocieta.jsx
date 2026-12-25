import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { giornoIso, griglia } from '../../lib/meseSocieta'

// Gare e allenamenti pubblicati dei gruppi, mese per mese
export default function CalendarioSocieta({ dati, societaId }) {
  const oggi = new Date()
  const [mese, setMese] = useState([oggi.getFullYear(), oggi.getMonth()])
  const [eventi, setEventi] = useState({ gare: [], allenamenti: [] })
  const [giorno, setGiorno] = useState(giornoIso(oggi.getFullYear(), oggi.getMonth(), oggi.getDate()))
  const [a, m] = mese

  useEffect(() => {
    let vivo = true
    const da = giornoIso(a, m, 1)
    const fine = giornoIso(a, m, new Date(a, m + 1, 0).getDate())
    Promise.all([
      supabase.from('gare_squadra').select('squadra_id, data, nome, ente, luogo').gte('data', da).lte('data', fine),
      supabase.from('allenamenti_squadra').select('squadra_id, data, titolo').eq('pubblicato', true).gte('data', da).lte('data', fine),
    ]).then(([g, al]) => vivo && setEventi({ gare: g.data || [], allenamenti: al.data || [] }))
    return () => { vivo = false }
  }, [a, m])

  const gruppi = new Map(dati.squadre.filter((s) => !societaId || s.societa_id === societaId).map((s) => [s.id, s]))
  const del = (lista, g) => lista.filter((e) => gruppi.has(e.squadra_id) && e.data === g)
  const chi = (id) => {
    const s = gruppi.get(id)
    const so = dati.societa.find((x) => x.id === s?.societa_id)
    return societaId || !so ? s?.nome : `${so.nome} · ${s.nome}`
  }
  const sposta = (d) => { const x = new Date(a, m + d, 1); setMese([x.getFullYear(), x.getMonth()]); setGiorno(giornoIso(x.getFullYear(), x.getMonth(), 1)) }

  return (
    <section aria-label="Calendario" className="bg-white border border-slate-200 rounded-2xl p-5">
      <div className="flex items-center gap-3 mb-3">
        <h2 className="font-display text-[24px] font-extrabold capitalize mr-auto">{new Date(a, m, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })}</h2>
        <button type="button" onClick={() => sposta(-1)} aria-label="Mese prima" className="w-11 h-11 rounded-xl bg-slate-100 text-xl font-bold">‹</button>
        <button type="button" onClick={() => sposta(1)} aria-label="Mese dopo" className="w-11 h-11 rounded-xl bg-slate-100 text-xl font-bold">›</button>
      </div>
      <p className="text-sm text-slate-500 mb-3">Le gare e gli allenamenti pubblicati dei gruppi. Tocca un giorno per i dettagli.</p>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-extrabold uppercase text-slate-500 mb-1">
        {['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'].map((g) => <span key={g}>{g}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {griglia(a, m).map((g, i) => {
          if (!g) return <span key={i} />
          const gare = del(eventi.gare, g)
          const allen = del(eventi.allenamenti, g)
          return (
            <button key={g} type="button" onClick={() => setGiorno(g)} aria-pressed={giorno === g}
              className={`min-h-[68px] rounded-xl p-1.5 text-left flex flex-col gap-1 border ${giorno === g ? 'border-blue-600 bg-schiuma' : 'border-slate-100 hover:bg-slate-50'}`}>
              <b className="text-sm">{Number(g.slice(8))}</b>
              {gare.length > 0 && <span className="rounded-md bg-blue-600 text-white text-[11px] font-bold px-1 truncate w-full">{gare.length === 1 ? gare[0].nome || 'Gara' : `${gare.length} gare`}</span>}
              {allen.length > 0 && <span className="rounded-md bg-emerald-50 text-emerald-800 text-[11px] font-bold px-1 truncate w-full">{allen.length === 1 ? 'Allenamento' : `${allen.length} allenamenti`}</span>}
            </button>
          )
        })}
      </div>
      <div className="mt-4 border-t border-slate-100 pt-3">
        <p className="font-bold first-letter:uppercase">{new Date(giorno + 'T12:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        {del(eventi.gare, giorno).length + del(eventi.allenamenti, giorno).length === 0 && <p className="text-sm text-slate-500">Niente in programma.</p>}
        {del(eventi.gare, giorno).map((e, i) => <p key={'g' + i} className="text-sm mt-1"><b>Gara: {e.nome || e.ente}</b>{e.luogo ? `, ${e.luogo}` : ''} <span className="text-slate-500">{chi(e.squadra_id)}</span></p>)}
        {del(eventi.allenamenti, giorno).map((e, i) => <p key={'a' + i} className="text-sm mt-1">{e.titolo || 'Allenamento'} <span className="text-slate-500">{chi(e.squadra_id)}</span></p>)}
      </div>
    </section>
  )
}
