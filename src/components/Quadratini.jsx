import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { coloreLavoro } from '../lib/lavori'
import { etichettePerData } from '../lib/etichetteGiorno'

const VUOTO = {}

// Giorni con gare del calendario FIN (migrazione 58): 'si' se la squadra partecipa, 'forse' se il coach non ha
// ancora risposto (solo gare del comitato). Se le tabelle non ci sono ancora: nessun giorno.
async function giorniFin(squadraId, da, a) {
  const { data: sq, error } = await supabase.from('squadre').select('regione').eq('id', squadraId).maybeSingle()
  if (error) return {}
  let q = supabase.from('eventi_fin').select('gruppo, data, regione, livello').gte('data', da).lte('data', a)
  q = sq?.regione ? q.or(`regione.is.null,regione.eq.${sq.regione}`) : q.is('regione', null)
  const [{ data: ev }, { data: risp }] = await Promise.all([q, supabase.from('partecipazioni_fin').select('gruppo, partecipa').eq('squadra_id', squadraId)])
  const r = new Map((risp || []).map((x) => [x.gruppo, x.partecipa]))
  const out = {}
  for (const e of ev || []) {
    if (e.regione && e.regione !== sq?.regione) continue
    const p = r.get(e.gruppo)
    if (p === true) out[e.data] = 'si'
    else if (p == null && e.livello !== 'societa' && out[e.data] !== 'si') out[e.data] = 'forse'
  }
  return out
}

// Le etichette della squadra tra due date. Senza squadraId (chi non è il coach) non legge nulla.
export function useEtichette(squadraId, da, a) {
  const [dati, setDati] = useState(VUOTO)
  // quando il coach risponde a una gara FIN (Partecipiamo / No) o sposta un allenamento i quadratini si rileggono
  const [giro, setGiro] = useState(0)
  useEffect(() => {
    const su = () => setGiro((x) => x + 1)
    window.addEventListener('gare-fin-cambiate', su)
    window.addEventListener('allenamenti-cambiati', su)
    return () => {
      window.removeEventListener('gare-fin-cambiate', su)
      window.removeEventListener('allenamenti-cambiati', su)
    }
  }, [])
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
      const [{ data: gare }, fin, { data: altre }] = await Promise.all([
        ids.length ? supabase.from('gare').select('data_gara').in('atleta_id', ids).gte('data_gara', da).lte('data_gara', a) : { data: [] },
        giorniFin(squadraId, da, a),
        // gare non FIN (UISP, migrazione 67)
        supabase.from('gare_squadra').select('data, ente').eq('squadra_id', squadraId).gte('data', da).lte('data', a),
      ])
      if (attivo) setDati(etichettePerData(piani || [], gare || [], fin, altre || []))
    }
    carica()
    return () => { attivo = false }
  }, [squadraId, da, a, giro])
  return dati
}

// I quadratini sotto il numero del giorno: al massimo "max", poi "+n". La bozza è tratteggiata in grigio,
// l'allenamento programmato (che atleti e genitori non vedono ancora) tratteggiato in arancio.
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
              : x.programmato ? 'border border-dashed border-amber-500 bg-amber-50 text-amber-800'
              : `${x.tipo ? coloreLavoro(x.tipo) : 'bg-abisso text-white'} ${suBlu ? 'ring-1 ring-white' : ''}`
          }`}>{x.testo}</span>
      ))}
      {altri > 0 && <span className={`text-[10px] leading-3 font-bold ${suBlu ? 'text-white' : 'text-slate-500'}`}>+{altri}</span>}
    </span>
  )
}
