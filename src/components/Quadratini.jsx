import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { coloreLavoro } from '../lib/lavori'
import { etichettePerData } from '../lib/etichetteGiorno'

const VUOTO = {}

// Le etichette della squadra tra due date. Senza squadraId (chi non è il coach) non legge nulla.
export function useEtichette(squadraId, da, a) {
  const [dati, setDati] = useState(VUOTO)
  useEffect(() => {
    if (!squadraId) return setDati(VUOTO)
    let attivo = true
    async function carica() {
      const [{ data: piani }, { data: atleti }] = await Promise.all([
        // tutte le colonne: finché "categorie" non c'è ancora nella banca dati la lettura non si rompe
        supabase.from('allenamenti_squadra').select('*').eq('squadra_id', squadraId).gte('data', da).lte('data', a),
        supabase.from('profiles').select('id').in('role', ['atleta', 'admin']).eq('squadra_id', squadraId).is('eliminato_il', null),
      ])
      const ids = (atleti || []).map((x) => x.id)
      const { data: gare } = ids.length
        ? await supabase.from('gare').select('data_gara').in('atleta_id', ids).gte('data_gara', da).lte('data_gara', a)
        : { data: [] }
      if (attivo) setDati(etichettePerData(piani || [], gare || []))
    }
    carica()
    return () => { attivo = false }
  }, [squadraId, da, a])
  return dati
}

// I quadratini sotto il numero del giorno: al massimo "max", poi "+n". La bozza è tratteggiata.
// suBlu: il giorno scelto nella striscia ha il fondo blu
export default function Quadratini({ lista = [], max = 1, suBlu = false }) {
  if (!lista.length) return null
  const altri = lista.length - max
  return (
    <span className="w-full flex flex-col items-center gap-0.5" aria-hidden="true">
      {lista.slice(0, max).map((x) => (
        <span key={x.testo}
          className={`block max-w-full min-w-[30px] px-0.5 rounded-[5px] text-[10px] leading-4 font-bold text-center whitespace-nowrap overflow-hidden ${
            x.bozza ? 'border border-dashed border-slate-400 bg-white text-slate-600'
              : `${x.tipo ? coloreLavoro(x.tipo) : 'bg-abisso text-white'} ${suBlu ? 'ring-1 ring-white' : ''}`
          }`}>{x.testo}</span>
      ))}
      {altri > 0 && <span className={`text-[10px] leading-3 font-bold ${suBlu ? 'text-white' : 'text-slate-500'}`}>+{altri}</span>}
    </span>
  )
}
