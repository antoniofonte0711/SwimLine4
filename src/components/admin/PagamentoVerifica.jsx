import { useState } from 'react'
import { apriPagamento, spiegaErrore } from '../../lib/compra'
import { PROVA_PAGAMENTI } from '../../lib/presentazione'
import { BOTTONE_PIENO, Scheda } from './ui'

// Solo admin: 0,50 € per controllare che un pagamento arrivi da Stripe all'app. Non attiva niente, poi si rimborsa da Stripe.
export default function PagamentoVerifica() {
  const [stato, setStato] = useState('')
  async function paga() {
    setStato('Apro il pagamento…')
    try { await apriPagamento({ verifica: true }) } catch (e) { setStato(spiegaErrore(e.message)) }
  }
  return (
    <Scheda titolo="Pagamento di verifica" nota={PROVA_PAGAMENTI ? 'Adesso è acceso lo Stripe di prova: non si paga niente davvero.' : 'Paghi 0,50 € veri per controllare che tutto funzioni. Dopo ti arriva un avviso nella campanella; il rimborso lo fai da Stripe.'}>
      <button type="button" onClick={paga} className={BOTTONE_PIENO}>Paga 0,50 €</button>
      {stato && <p role="status" className="mt-2 text-sm text-slate-600">{stato}</p>}
    </Scheda>
  )
}
