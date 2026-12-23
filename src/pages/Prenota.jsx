import { useSearchParams } from 'react-router-dom'
import PrenotaCall from '../components/PrenotaCall'
import SchermataPubblica from '../components/SchermataPubblica'
import { PIANI } from '../lib/presentazione'

export default function Prenota() {
  const [parametri] = useSearchParams()
  // /prenota?piano=base: il piano scelto nella schermata "Piani"
  const piano = PIANI.find((p) => p.id === parametri.get('piano'))?.id
  return (
    <SchermataPubblica titolo="Prenota la tua call" sotto="30 minuti, gratis: vedi SwimLine4 dal vivo.">
      <PrenotaCall piano={piano} />
    </SchermataPubblica>
  )
}
