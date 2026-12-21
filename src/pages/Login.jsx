import { useState } from 'react'
import { useNavigate, Link, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabaseClient'
import SfondoVasca from '../components/SfondoVasca'
import Icona from '../components/Icona'
import InputPassword from '../components/InputPassword'
import ControllaEmail from '../components/ControllaEmail'
import { erroreAuth } from '../lib/erroriAuth'
import { registraErrore } from '../lib/registroErrori'
import { Marchio, Scritta } from '../components/Logo'
import ConEmoji from '../components/ConEmoji'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // arrivo da un link email scaduto o già usato (vedi AuthContext)
  const [error, setError] = useState(() => (new URLSearchParams(window.location.search).get('link') === 'scaduto'
    ? 'Il link dell\'email è scaduto o è già stato usato. Se stavi confermando l\'iscrizione, scrivi email e password e premi "Accedi": se serve te ne mandiamo un altro. Per la password, scrivi la tua email e premi "Password dimenticata", poi apri l\'email più recente.'
    : ''))
  const [ok, setOk] = useState('')
  const [invio, setInvio] = useState(false)
  const [recupero, setRecupero] = useState('') // email partita ('recovery' o 'signup'): schermata "Controlla la tua email"
  const navigate = useNavigate()
  const { user, loading } = useAuth()

  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setOk('')
    setInvio(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    // password giusta ma email mai confermata: si rimanda subito il messaggio
    if (error?.code === 'email_not_confirmed') {
      const { error: errInvio } = await supabase.auth.resend({ type: 'signup', email })
      setInvio(false)
      if (errInvio) return setError(erroreAuth(error))
      return setRecupero('signup')
    }
    setInvio(false)
    if (error) setError(erroreAuth(error))
    else navigate('/dashboard')
  }

  async function handleResetPassword() {
    setOk('')
    if (!email) {
      setError('Inserisci la tua email qui sopra, poi premi di nuovo su "Password dimenticata".')
      return
    }
    setError('')
    setInvio(true)
    // il link dell'email porta alla pagina dove si sceglie la nuova password (oppure si scrive il codice qui)
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/nuova-password` })
    setInvio(false)
    if (error) {
      if (/sending|not authorized|smtp/i.test(error.message || '')) registraErrore(error, 'Password dimenticata: email non inviata')
      setError(erroreAuth(error))
    } else setRecupero('recovery')
  }

  // già collegato (es. l'app sulla Home che si apre qui): dritto nel proprio account
  if (!loading && user && !recupero) return <Navigate to="/dashboard" replace />

  if (recupero) {
    return (
      <div className="min-h-screen relative overflow-hidden flex items-center justify-center bg-[#0a3fbf] px-4 py-8">
        <SfondoVasca />
        <div className="w-full max-w-sm relative bg-white rounded-[28px] shadow-[0_24px_60px_rgba(4,26,77,0.35)] p-7">
          <ControllaEmail email={email} tipo={recupero} onFatto={() => navigate(recupero === 'recovery' ? '/nuova-password' : '/dashboard')} onIndietro={() => setRecupero('')} />
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen relative overflow-hidden flex items-center justify-center bg-[#0a3fbf] px-4 py-8">
      <SfondoVasca />
      <form onSubmit={handleLogin} className="su-acqua w-full max-w-sm relative px-1 py-2">
        <div className="flex justify-center mb-4">
          <Marchio className="w-16 h-16 shadow-md" />
        </div>
        <h1 className="flex justify-center mb-2"><Scritta className="h-14 drop-shadow-[0_6px_18px_rgba(2,14,45,0.65)]" /></h1>
        <p className="text-base font-semibold text-white/90 text-center mb-6">Bentornato, accedi al tuo account</p>

        <label className="block text-sm font-bold text-white mb-1"><ConEmoji>Email</ConEmoji></label>
        <input
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full min-h-[46px] border border-white/70 bg-white rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white transition mb-4"
          required
        />

        <label className="block text-sm font-bold text-white mb-1"><ConEmoji>Password</ConEmoji></label>
        <InputPassword
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full min-h-[46px] border border-white/70 bg-white rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white transition mb-2"
        />

        <button
          type="button"
          onClick={handleResetPassword}
          disabled={invio}
          className="min-h-[44px] text-sm font-semibold text-sky-200 underline mb-2 block transition disabled:opacity-60"
        >
          Password dimenticata?
        </button>

        {error && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mb-4">{error}</p>}
        {ok && <p role="status" className="text-sm text-green-800 bg-green-50 border border-green-200 rounded-xl px-3 py-2 mb-4">{ok}</p>}

        <button
          type="submit"
          disabled={invio}
          className="w-full min-h-[52px] bg-blue-600 text-white font-display font-extrabold text-lg rounded-2xl hover:bg-blue-700 active:scale-[0.98] transition disabled:opacity-60"
        >
          {invio ? 'Entro…' : 'Accedi'}
        </button>

        <p className="text-sm text-white/90 text-center mt-5">
          Non hai un account?{' '}
          <Link to="/registrati" className="text-sky-200 font-bold underline">Registrati</Link>
        </p>
        <p className="text-sm text-white/90 text-center mt-2">
          Prima volta? <Link to="/guida" className="text-sky-200 font-bold underline">Leggi la guida</Link>
        </p>
      </form>
    </div>
  )
}