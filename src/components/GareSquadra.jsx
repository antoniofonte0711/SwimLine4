import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { dataLocale } from '../lib/lavori'
import { quando } from '../lib/fin/calendario'

// Gare che non arrivano dalla FIN (per ora UISP, migrazione 67): si mostrano soltanto, senza risposte
// né caricamento automatico. Se la tabella non c'è ancora nella banca dati non compare niente.
function useGareSquadra(squadraId, giorno) {
  const [lista, setLista] = useState([])
  useEffect(() => {
    let attivo = true
    let q = supabase.from('gare_squadra').select('id, data, ente, nome, luogo, nota').eq('squadra_id', squadraId)
    q = giorno ? q.eq('data', giorno) : q.gte('data', dataLocale())
    q.order('data').then(({ data }) => { if (attivo) setLista(data || []) })
    return () => { attivo = false }
  }, [squadraId, giorno])
  return lista
}

function Riga({ g }) {
  return (
    <div className="border-t border-slate-100 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-bold text-abisso min-w-0">{g.nome}</p>
        <p className="shrink-0 text-sm font-semibold text-blue-700 first-letter:uppercase">{quando(g.data)}</p>
      </div>
      <p className="text-xs text-slate-500 mt-0.5">{g.luogo || 'Sede da definire'}</p>
      {g.nota && <p className="text-xs rounded-lg px-2.5 py-1.5 mt-2 text-amber-800 bg-amber-50">{g.nota}</p>}
    </div>
  )
}

// Gare › Gare FIN, in fondo a "Gare in arrivo"
export default function GareSquadra({ squadraId }) {
  const lista = useGareSquadra(squadraId)
  if (!lista.length) return null
  return (
    <div className="border-t border-slate-100 pt-3">
      <p className="text-xs font-bold tracking-widest text-slate-500 uppercase mb-1">Gare non FIN</p>
      {lista.map((g) => <Riga key={g.id} g={g} />)}
    </div>
  )
}

// Oggi del coach: le gare non FIN del giorno scelto
export function GareSquadraDelGiorno({ squadra, giorno }) {
  const lista = useGareSquadra(squadra.id, giorno)
  if (!lista.length) return null
  return (
    <section className="bg-white rounded-3xl p-5 mb-3 shadow-card" aria-label="Gare non FIN di questo giorno">
      <p className="text-xs font-bold tracking-widest text-slate-500 uppercase mb-1">Gare non FIN in questo giorno</p>
      {lista.map((g) => <Riga key={g.id} g={g} />)}
    </section>
  )
}
