import { useSearchParams } from 'react-router-dom'
import PrenotaCall from '../components/PrenotaCall'
import SchermataPubblica from '../components/SchermataPubblica'
import { PIANI } from '../lib/presentazione'

export default function Prenota() {
  const [parametri] = useSearchParams()
  // /prenota?piano=base: il piano scelto nella schermata "Piani"
  const piano = PIANI.find((p) => p.id === parametri.get('piano'))?.id
  return (
    <SchermataPubblica larghezza="max-w-xl">
      <PrenotaCall piano={piano} />
    </SchermataPubblica>
  )
}
