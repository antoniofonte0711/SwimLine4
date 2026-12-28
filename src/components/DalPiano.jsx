import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

// Al posto di una funzione che il piano della squadra non comprende (interruttori p_ di lib/regole.js).
// Solo il coach vede il collegamento ai piani: atleti e genitori non possono farci niente.
// limite: la funzione c'è, ma con un tetto
export default function DalPiano({ piano, limite, children, className = 'mb-3' }) {
  const { ruolo } = useAuth()
  return (
    <p className={`rounded-2xl bg-schiuma px-4 py-3 text-sm text-slate-600 ${className}`}>
      {children} {limite ? `Per averne di più serve il piano ${piano}.` : `Compreso dal piano ${piano} in su.`}
      {ruolo === 'coach' && <> <Link to="/piani" className="font-bold text-blue-700 underline">Vedi i piani</Link></>}
    </p>
  )
}

// Quanto indietro si vede con il piano della squadra; niente se si vede tutto
export function FinoAQui({ dal, className }) {
  if (!dal) return null
  const giorno = new Date(dal + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })
  return <DalPiano piano={dal.endsWith('-09-01') ? 'Intermedio' : 'Base'} limite className={className}>Qui vedi dal {giorno}: quello di prima resta salvato.</DalPiano>
}
