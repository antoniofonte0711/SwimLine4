import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import PianiSwimline from '../components/PianiSwimline'
import SchermataPubblica from '../components/SchermataPubblica'

export default function Piani() {
  const navigate = useNavigate()
  const { user } = useAuth()
  return (
    <SchermataPubblica titolo="I piani" sotto="Si parte gratis. L'Avanzato ha tutto, senza limiti." larghezza="max-w-6xl">
      {/* il Free non passa dalla call: ci si registra e si comincia */}
      <PianiSwimline utente={user} scegli={(id) => navigate(id !== 'free' ? `/prenota?piano=${id}` : user ? '/dashboard' : '/registrati?coach=gratis')} />
    </SchermataPubblica>
  )
}
