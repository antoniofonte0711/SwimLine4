import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import PrenotaCall from '../components/PrenotaCall'
import SchermataPubblica from '../components/SchermataPubblica'
import { orariChiusi, prenotaCall } from '../lib/call'
import { PIANI, URL_CALL } from '../lib/presentazione'

export default function Prenota() {
  const [parametri] = useSearchParams()
  // /prenota?piano=base: il piano scelto nella schermata "Piani"
  const piano = PIANI.find((p) => p.id === parametri.get('piano'))?.id
  const [chiusi, setChiusi] = useState(URL_CALL ? null : undefined)
  const [avviso, setAvviso] = useState('')

  const carica = useCallback(() => orariChiusi()
    .then((c) => { setChiusi(c); setAvviso('') })
    .catch(() => setAvviso('Non riesco a leggere gli orari liberi. Riprova tra poco.')), [])
  useEffect(() => { if (URL_CALL) carica() }, [carica])

  return (
    <SchermataPubblica larghezza="max-w-xl">
      <PrenotaCall piano={piano} chiusi={chiusi} avvisoOrari={avviso}
        onConferma={URL_CALL ? (dati) => prenotaCall(dati).finally(carica) : undefined} />
    </SchermataPubblica>
  )
}
