import { useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import Icona from './Icona'

const CAMPO = 'w-full min-h-[46px] border bg-white rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400'

// Si entra col codice (migrazione 90): si scrive il codice, se è giusto si apre il menù delle squadre.
// onScelta riceve { codice, squadraId, nome } oppure null. scuro: sopra lo sfondo blu della registrazione.
export default function CampoCodice({ onScelta, soloConCoach = false, scuro = false }) {
  const [codice, setCodice] = useState('')
  const [trovato, setTrovato] = useState(null) // { nome, squadre }
  const [squadraId, setSquadraId] = useState('')
  const [errore, setErrore] = useState('')
  const ultimo = useRef('')

  function scegli(id, dati, cod) {
    setSquadraId(id)
    const s = dati?.squadre.find((x) => x.id === id)
    onScelta(s ? { codice: cod, squadraId: id, nome: s.nome } : null)
  }

  async function scrivi(valore) {
    const testo = valore.toUpperCase()
    setCodice(testo)
    setErrore('')
    setTrovato(null)
    scegli('', null)
    const pulito = testo.replace(/[^A-Z0-9]/g, '')
    ultimo.current = pulito
    if (pulito.length < 8) return
    const { data, error } = await supabase.rpc('controlla_codice', { p_codice: pulito })
    if (ultimo.current !== pulito) return
    if (error) return setErrore('Non riesco a controllare il codice: riprova tra poco.')
    const squadre = (data?.squadre || []).filter((s) => !soloConCoach || s.con_coach)
    if (!squadre.length) return setErrore(data ? 'Non ci sono ancora squadre in cui entrare.' : 'Codice non valido: controllalo con il tuo coach.')
    const dati = { nome: data.nome, squadre }
    setTrovato(dati)
    // una sola squadra: è già scelta
    if (squadre.length === 1) scegli(squadre[0].id, dati, pulito)
  }

  const etichetta = `block text-sm font-bold mb-1 ${scuro ? 'text-white' : 'text-abisso'}`
  return (
    <div>
      <label htmlFor="codice-ingresso" className={etichetta}>Codice della società o della squadra</label>
      <input id="codice-ingresso" value={codice} onChange={(e) => scrivi(e.target.value)} maxLength={12}
        autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck="false" placeholder="Es. K7MP-2QXD"
        className={`${CAMPO} tracking-widest mb-2 ${scuro ? 'border-white/70' : 'border-slate-200'}`} />
      {errore && <p role="alert" className="text-sm font-semibold text-white bg-red-600 rounded-xl px-3 py-2 mb-2">{errore}</p>}
      {trovato && (
        <>
          <p role="status" className="senza-ombra flex items-center gap-2 rounded-2xl bg-green-50 text-green-800 px-3.5 py-2 mb-3 text-sm font-bold">
            <Icona nome="spunta" className="w-5 h-5 shrink-0" />Codice corretto: {trovato.nome}
          </p>
          <label htmlFor="squadra-codice" className={etichetta}>In quale squadra entri?</label>
          <select id="squadra-codice" value={squadraId} onChange={(e) => scegli(e.target.value, trovato, ultimo.current)}
            className={`${CAMPO} mb-1 ${scuro ? 'border-white/70' : 'border-slate-200'}`}>
            <option value="" disabled>Scegli la squadra</option>
            {trovato.squadre.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
        </>
      )}
    </div>
  )
}
