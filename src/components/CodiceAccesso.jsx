import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { provaCodice } from '../lib/dueFattori'
import { Marchio } from './Logo'

// Dopo la password, a chi ha attivato il codice dal telefono (vedi AuthContext): finché non lo scrive non si va avanti
export default function CodiceAccesso() {
  const [codice, setCodice] = useState('')
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)

  async function entra(e) {
    e.preventDefault()
    setErrore('')
    setInvio(true)
    try {
      // se è giusto la sessione cambia da sola e questa schermata sparisce
      if (!(await provaCodice(codice))) setErrore('Codice sbagliato o scaduto: scrivi quello che vedi adesso nell\'app.')
    } catch {
      setErrore('Non riesco a controllare il codice. Riprova tra un minuto.')
    }
    setInvio(false)
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#0a3fbf] px-4 py-8">
      <form onSubmit={entra} className="w-full max-w-sm bg-white text-abisso rounded-[28px] shadow-[0_24px_60px_rgba(4,26,77,0.35)] p-7">
        <Marchio className="w-14 h-14 mx-auto mb-4" />
        <h1 className="font-display text-2xl font-extrabold text-center">Codice dal telefono</h1>
        <p className="text-sm text-slate-600 text-center mt-1 mb-5">Apri l’app dei codici e scrivi le 6 cifre di SwimLine4.</p>
        <label className="block text-sm font-bold text-slate-600" htmlFor="codice-accesso">Codice</label>
        <input id="codice-accesso" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={codice}
          onChange={(e) => { setErrore(''); setCodice(e.target.value) }}
          className="mt-1 w-full min-h-[56px] border border-slate-300 rounded-2xl text-center text-3xl font-extrabold tracking-[0.3em] focus:outline-none focus:ring-2 focus:ring-blue-400" />
        {errore && <p role="alert" className="mt-3 text-sm text-white bg-red-600 rounded-xl px-3 py-2">{errore}</p>}
        <button type="submit" disabled={invio || codice.replace(/\D/g, '').length !== 6} className="mt-4 w-full min-h-[52px] rounded-2xl bg-blue-600 text-white font-extrabold text-lg disabled:opacity-50">{invio ? 'Controllo…' : 'Entra'}</button>
        <button type="button" onClick={() => supabase.auth.signOut({ scope: 'local' })} className="mt-2 w-full min-h-[44px] text-sm font-bold text-slate-600">Esci</button>
      </form>
    </main>
  )
}
