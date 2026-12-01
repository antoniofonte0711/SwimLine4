import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'

// Quando qualcosa non va: un messaggio già scritto agli amministratori, da mandare subito.
// Finisce nelle Segnalazioni del Pannello admin, con la notifica (migrazione 30).
export default function ScriviSupporto({ messaggio }) {
  const { user } = useAuth()
  const [aperto, setAperto] = useState(false)
  const [testo, setTesto] = useState(messaggio)
  const [invio, setInvio] = useState(false)
  const [inviato, setInviato] = useState(false)
  const [errore, setErrore] = useState('')

  async function invia(e) {
    e.preventDefault()
    if (!testo.trim()) return setErrore('Scrivi cosa non va.')
    setInvio(true)
    setErrore('')
    const { error } = await supabase.from('segnalazioni').insert({
      autore_id: user.id, testo: testo.trim().slice(0, 2000), pagina: window.location.pathname,
      dispositivo: navigator.userAgent.slice(0, 300),
    })
    setInvio(false)
    if (error) return setErrore('Non sono riuscito a inviarlo: ' + error.message)
    setInviato(true)
  }

  if (inviato) {
    return <p role="status" className="text-sm font-semibold text-green-800 bg-green-50 rounded-xl px-3 py-2 mt-2">Messaggio inviato al supporto: gli amministratori lo ricevono subito.</p>
  }
  if (!aperto) {
    return (
      <button type="button" onClick={() => setAperto(true)}
        className="cliccabile w-full min-h-[44px] mt-2 rounded-xl text-sm font-bold text-white bg-blue-600">Scrivi al supporto</button>
    )
  }
  return (
    <form onSubmit={invia} className="mt-2">
      <textarea aria-label="Messaggio al supporto" value={testo} onChange={(e) => setTesto(e.target.value)} rows={4} maxLength={2000}
        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white" />
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mt-2">{errore}</p>}
      <div className="flex gap-2 mt-2">
        <button type="submit" disabled={invio} className="cliccabile flex-1 min-h-[44px] rounded-xl text-sm font-bold text-white bg-blue-600 disabled:opacity-60">{invio ? 'Invio…' : 'Invia al supporto'}</button>
        <button type="button" onClick={() => setAperto(false)} className="cliccabile flex-1 min-h-[44px] rounded-xl text-sm font-bold text-slate-600 bg-bordo">Annulla</button>
      </div>
    </form>
  )
}
