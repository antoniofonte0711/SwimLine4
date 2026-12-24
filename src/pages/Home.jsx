import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import SfondoVasca from '../components/SfondoVasca'
import { LogoCompleto, Scritta } from '../components/Logo'
import { sfondoDiProva } from '../lib/sfondoDiProva'

// Cosa fa l'app, in una riga per chi la usa
const PER_CHI = [
  ['Coach', 'Prepari l\'allenamento: la difficoltà la calcola l\'app.'],
  ['Atleta', 'Tempi, record e progressi sempre in tasca.'],
  ['Genitore', 'Segui i progressi di tuo figlio e incoraggialo.'],
]

// Schermata d'ingresso: nome, a chi serve, Registrati e Accedi, su una vasca vista dall'alto.
// Chi ha già una sessione attiva entra direttamente nell'app (Home con il calendario).
export default function Home() {
  const { user, loading } = useAuth()
  const [nuovoSfondo] = useState(sfondoDiProva)

  if (loading) return <div className="min-h-screen bg-[#0a3fbf]" />
  if (user) return <Navigate to="/dashboard" replace />

  return (
    <div className="min-h-screen relative overflow-hidden bg-[#0a3fbf] flex flex-col items-center justify-center px-6 text-white">
      <SfondoVasca />

      <div className="relative text-center mb-8">
        {/* con i nuovi sfondi basta la scritta: il riquadro con la vasca farebbe una foto dentro la foto */}
        <h1 className="flex justify-center">
          {nuovoSfondo ? <Scritta className="h-[min(88px,21vw)] drop-shadow-[0_6px_18px_rgba(2,14,45,0.65)]" /> : <LogoCompleto className="w-[min(340px,85vw)]" />}
        </h1>
        <p className={`text-white/90 mt-4 text-base font-semibold ${nuovoSfondo ? '[text-shadow:0_1px_8px_rgba(2,14,45,0.9),0_0_2px_rgba(2,14,45,0.7)]' : ''}`}>I tuoi tempi, la tua squadra.</p>
      </div>

      <ul className="relative w-full max-w-xs flex flex-col gap-2 mb-8">
        {PER_CHI.map(([chi, cosa]) => (
          <li key={chi} className="bg-[rgba(4,26,77,0.62)] rounded-2xl px-4 py-2.5 text-[14px] leading-snug">
            <b className="text-sky-200">{chi}</b> · {cosa}
          </li>
        ))}
      </ul>

      <div className="relative w-full max-w-xs flex flex-col gap-3">
        <Link to="/registrati"
          className="text-center bg-white text-blue-600 font-display font-extrabold rounded-2xl py-4 text-lg shadow-[0_12px_32px_rgba(4,26,77,0.35)] active:scale-[0.98] transition">
          Registrati
        </Link>
        <Link to="/login"
          className="text-center bg-white/15 backdrop-blur-md border border-white/50 text-white font-display font-extrabold rounded-2xl py-4 text-lg active:scale-[0.98] transition">
          Accedi
        </Link>
      </div>

      {/* per chi vuole portare SwimLine4 nella sua squadra: resta dentro l'app */}
      <div className="relative w-full max-w-xs flex flex-col gap-3 mt-5 pt-5 border-t border-white/30">
        <Link to="/prenota"
          className="text-center bg-[rgba(4,26,77,0.62)] border border-white/50 text-white font-display font-extrabold rounded-2xl py-3 text-base active:scale-[0.98] transition">
          Prenota la tua call
        </Link>
        <Link to="/piani"
          className="text-center bg-[rgba(4,26,77,0.62)] border border-white/50 text-white font-display font-extrabold rounded-2xl py-3 text-base active:scale-[0.98] transition">
          Vedi i piani
        </Link>
      </div>

      <nav className="relative flex gap-2 mt-8 text-sm font-semibold" aria-label="Informazioni">
        <Link to="/guida" className="px-3 min-h-[44px] inline-flex items-center rounded-xl bg-[rgba(4,26,77,0.45)] backdrop-blur-md">Come funziona</Link>
        <Link to="/privacy" className="px-3 min-h-[44px] inline-flex items-center rounded-xl bg-[rgba(4,26,77,0.45)] backdrop-blur-md">Privacy</Link>
      </nav>
    </div>
  )
}
