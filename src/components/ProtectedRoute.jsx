import { Navigate, useLocation } from 'react-router-dom'
import AccettaPrivacy from './AccettaPrivacy'
import { useAuth } from '../context/AuthContext'
import { percorsoConsentito } from '../lib/permessi'
import { percorsoAttivo, useRegole } from '../lib/regole'

export default function ProtectedRoute({ children, requireAdmin = false, requireCoach = false }) {
  const { user, loading, isAdmin, isCoach, ruolo, mancaPrivacy } = useAuth()
  const { pathname } = useLocation()
  const { puo, pronto } = useRegole()

  if (loading) return <div className="p-6 text-center text-slate-500">Caricamento...</div>

  if (!user) return <Navigate to="/" replace /> // chi non è dentro parte dalla pagina Registrati / Accedi
  if (mancaPrivacy) return <AccettaPrivacy />
  if (requireAdmin && !isAdmin) return <Navigate to="/dashboard" replace />
  if (requireCoach && !isCoach) return <Navigate to="/dashboard" replace />
  if (!percorsoConsentito(ruolo, pathname)) return <Navigate to="/funzioni" replace />
  // Sezioni spente dal Pannello di controllo (per la squadra o per tutta l'app)
  if (pronto && !percorsoAttivo(pathname, ruolo, puo)) return <Navigate to="/funzioni" replace />

  return children
}
