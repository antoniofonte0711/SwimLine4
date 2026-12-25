import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import Icona from './Icona'

// Migrazione 90: il coach vede il codice da dare a chi deve entrare. Quello della società è uguale
// per tutte le sue squadre e lo cambia solo l'admin; la squadra senza società ne ha uno suo.
export default function CodiceSquadra({ squadra }) {
  const [codice, setCodice] = useState('')
  const [msg, setMsg] = useState('')
  const [conferma, setConferma] = useState(false)

  useEffect(() => {
    let attivo = true
    setCodice('')
    supabase.rpc('codice_ingresso_squadra', { p_squadra: squadra.id }).then(({ data }) => { if (attivo) setCodice(data || '') })
    return () => { attivo = false }
  }, [squadra.id])

  if (!codice) return null

  async function copia() {
    try {
      await navigator.clipboard.writeText(codice)
      setMsg('Codice copiato.')
    } catch {
      setMsg('Non riesco a copiarlo: tienilo premuto e copialo a mano.')
    }
  }

  async function cambia() {
    const { data, error } = await supabase.rpc('nuovo_codice_ingresso', { p_squadra: squadra.id })
    setConferma(false)
    if (error || !data) return setMsg('Non riesco a cambiare il codice: riprova tra poco.')
    setCodice(data)
    setMsg('Codice cambiato: quello di prima non vale più.')
  }

  return (
    <section className="bg-white rounded-3xl p-5 shadow-card mb-3" aria-label="Codice squadra">
      <p className="font-bold mb-1 flex items-center gap-2"><Icona nome="gruppo" className="w-5 h-5 text-blue-600" />Codice squadra</p>
      <p className="text-xs text-slate-500 mb-3">{squadra.societa_id ? 'È il codice della società. ' : ''}Dallo solo a chi deve entrare: scrive il codice, sceglie la squadra e poi approvi tu.</p>
      <p className="font-display text-2xl font-extrabold tracking-widest text-abisso text-center bg-schiuma rounded-2xl py-3 mb-3 select-all">{codice}</p>
      <div className="flex gap-2">
        <button type="button" onClick={copia} className="flex-1 min-h-[46px] rounded-2xl font-bold text-white bg-blue-600">Copia codice</button>
        {!squadra.societa_id && <button type="button" onClick={conferma ? cambia : () => setConferma(true)} className="flex-1 min-h-[46px] rounded-2xl font-bold text-blue-700 bg-schiuma">
          {conferma ? 'Sì, cambialo' : 'Cambia codice'}
        </button>}
      </div>
      {msg && <p role="status" className="text-sm text-slate-600 mt-2">{msg}</p>}
    </section>
  )
}
