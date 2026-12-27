import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import PrenotaCall from '../components/PrenotaCall'
import SchermataPubblica from '../components/SchermataPubblica'
import { useAuth } from '../context/AuthContext'
import { emailCall, orariChiusi, prenotaCall } from '../lib/call'
import { gruppiConsulenza, linkPagamento, prenotazioneFatta, ricordaPrenotazione } from '../lib/acquisti'
import { CONSULENZA, dataItaliana, PIANI, PIU_CALL, PROVA_PAGAMENTI, URL_CALL } from '../lib/presentazione'

export default function Prenota({ consulenza = CONSULENZA, piuCall = PIU_CALL }) {
  const [parametri] = useSearchParams()
  const { user, profile } = useAuth()
  // /prenota?piano=base: il piano scelto nella schermata "Piani"
  // /prenota?consulenza=ore2 (o call3): consulenza a pagamento, si scelgono giorno e ora e poi si paga
  const voce = gruppiConsulenza(consulenza, piuCall).flatMap((g) => g.voci).find((v) => v.id === parametri.get('consulenza'))
  const piano = PIANI.find((p) => p.id === parametri.get('piano'))?.id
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

  // tiene gli orari mezz'ora e manda a pagare: la call si conferma quando Stripe dice che il pagamento è arrivato
  const paga = async (dati) => {
    try {
      const id = await prenotaCall({ ...dati, scelta: voce.id, prima: prenotazioneFatta() })
      ricordaPrenotazione(id)
      window.location.assign(linkPagamento(voce.link, { id, email: dati.email.trim() }))
    } catch (problema) {
      carica()
      throw problema
    }
  }

  const iniziali = user ? {
    nome: [profile?.nome, profile?.cognome].filter(Boolean).join(' '),
    email: user.email || '',
    squadra: user.user_metadata?.nome_squadra || '',
  } : undefined

  return (
    <SchermataPubblica larghezza="max-w-xl">
      <PrenotaCall key={voce?.id || 'call'} piano={piano} consulenza={voce} iniziali={iniziali} diProva={PROVA_PAGAMENTI}
        chiusi={chiusi} avvisoOrari={avviso} viaEmail={!voce && !URL_CALL}
        onConferma={voce ? paga : URL_CALL ? (dati) => prenotaCall(dati).finally(carica) : scriviEmail} />
    </SchermataPubblica>
  )
}
