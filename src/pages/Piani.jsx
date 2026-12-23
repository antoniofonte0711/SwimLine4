import { useNavigate } from 'react-router-dom'
import PianiSwimline from '../components/PianiSwimline'
import SchermataPubblica from '../components/SchermataPubblica'

export default function Piani() {
  const navigate = useNavigate()
  return (
    <SchermataPubblica titolo="I piani" sotto="Si parte gratis. L'Avanzato ha tutto, senza limiti." larghezza="max-w-6xl">
      <PianiSwimline scegli={(id) => navigate(`/prenota?piano=${id}`)} />
    </SchermataPubblica>
  )
}
