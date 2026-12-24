import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import PrenotaCall from '../components/PrenotaCall'
import SchermataPubblica from '../components/SchermataPubblica'
import { emailCall, orariChiusi, prenotaCall } from '../lib/call'
import { quanteOre } from '../lib/acquisti'
import { CONSULENZA, dataItaliana, PIANI, PIU_CALL, URL_CALL } from '../lib/presentazione'

export default function Prenota() {
  const [parametri] = useSearchParams()
  // /prenota?piano=base: il piano scelto nella schermata "Piani"
  // /prenota?consulenza=2: ore già pagate, scritte nella prenotazione al posto del piano
  // con i pacchetti di call il numero è il totale delle ore, e può superare quelle di una call sola
  const ore = [...CONSULENZA.map((c) => c.ore), ...PIU_CALL.map((c) => c.call)].find((n) => n === Number(parametri.get('consulenza')))
  const piano = ore ? `Consulenza ${quanteOre(ore)}` : PIANI.find((p) => p.id === parametri.get('piano'))?.id
  const [chiusi, setChiusi] = useState(URL_CALL ? null : undefined)
  const [avviso, setAvviso] = useState('')

  const carica = useCallback(() => orariChiusi()
    .then((c) => { setChiusi(c); setAvviso('') })
    .catch(() => setAvviso('Non riesco a leggere gli orari liberi. Riprova tra poco.')), [])
  useEffect(() => { if (URL_CALL) carica() }, [carica])

  const scriviEmail = (dati) => {
    const quando = `${dataItaliana(dati.giorno, { weekday: 'long', day: 'numeric', month: 'long' })} alle ${dati.ora}:00`
    const link = emailCall({ ...dati, piano: PIANI.find((p) => p.id === dati.piano)?.nome || dati.piano }, quando)
    window.location.href = link
    return link
  }

  return (
    <SchermataPubblica larghezza="max-w-xl">
      <PrenotaCall piano={piano} consulenza={ore && quanteOre(ore)} chiusi={chiusi} avvisoOrari={avviso}
        viaEmail={!URL_CALL}
        onConferma={URL_CALL ? (dati) => prenotaCall(dati).finally(carica) : scriviEmail} />
    </SchermataPubblica>
  )
}
