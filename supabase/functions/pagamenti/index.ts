// SwimLine4 — riceve gli avvisi di pagamento di Stripe e li salva in "acquisti" (migrazioni 88 e 102).
//
// Eventi da scegliere in Stripe: checkout.session.completed, checkout.session.async_payment_succeeded,
// customer.subscription.deleted, charge.refunded
// Segreti: STRIPE_FIRMA (account vero) e STRIPE_FIRMA_PROVA (sandbox), i "whsec_..." di Stripe.
// STRIPE_CHIAVE e STRIPE_CHIAVE_PROVA (le stesse di "compra"): servono solo a chiudere l'abbonamento di chi è stato rimborsato.
// Pubblicare senza verifica JWT: la chiama Stripe, e si controlla la sua firma.
import { createClient } from 'npm:@supabase/supabase-js@2.117.2'
import { acquisto, chiudiAbbonamento, firmaValida, rimborso } from './stripe.js'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('metodo', { status: 405 })
  const corpo = await req.text()
  const intestazione = req.headers.get('stripe-signature')
  const vera = await firmaValida(corpo, intestazione, Deno.env.get('STRIPE_FIRMA'))
  if (!vera && !(await firmaValida(corpo, intestazione, Deno.env.get('STRIPE_FIRMA_PROVA')))) {
    return new Response('firma', { status: 400 })
  }
  const evento = JSON.parse(corpo)
  let prenotata = null
  // la firma di prova non può mai far passare un pagamento per vero
  evento.livemode = vera && evento.livemode === true

  let esito
  if (evento.type === 'customer.subscription.deleted') {
    esito = await db.rpc('fine_abbonamento', { p_abbonamento: evento.data.object.id })
  } else if (evento.type === 'charge.refunded') {
    const cliente = rimborso(evento)
    if (!cliente) return new Response('ignorato')
    esito = await db.rpc('rimborsa_acquisto', { p_cliente: cliente, p_prova: !evento.livemode })
    if (!esito.error) {
      try {
        for (const a of esito.data || []) await chiudiAbbonamento(Deno.env.get(evento.livemode ? 'STRIPE_CHIAVE' : 'STRIPE_CHIAVE_PROVA'), a)
      } catch (e) {
        // il piano è già spento; si riprova finché anche l'abbonamento è chiuso
        console.error(evento.id, (e as Error).message)
        return new Response('errore', { status: 500 })
      }
    }
  } else {
    const dati = acquisto(evento)
    if (!dati) {
      console.log('Ignorato', evento.type, evento.id)
      return new Response('ignorato')
    }
    esito = await db.rpc('registra_acquisto', { p: dati })
    if (dati.prenotazione) prenotata = dati
  }
  // con un errore Stripe riprova da solo, fino a tre giorni
  if (esito.error) {
    console.error(evento.id, esito.error.message)
    return new Response('errore', { status: 500 })
  }
  // la call si scrive in calendario solo adesso che il pagamento è confermato
  if (prenotata) {
    const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/call`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}` },
      body: JSON.stringify({ conferma: prenotata.prenotazione, ore: prenotata.ore, prova: prenotata.prova }),
    })
    // prenotazione sparita, orario ormai preso o importo diverso: riprovare non serve. L'acquisto resta e Antonio lo sa
    if (!prenotata.prova && (r.status === 404 || r.status === 409)) {
      await db.rpc('avvisa_admin_acquisto', {
        p_titolo: 'Consulenza pagata, call da fissare a mano',
        p_testo: `${prenotata.email || 'Un cliente'} ha pagato ma l'orario non è più libero o non si trova: scrivigli per fissare la call.`,
        p_chiave: `call_a_mano:${prenotata.sessione}`,
      })
    }
    if (!r.ok && r.status !== 404 && r.status !== 409) {
      console.error(evento.id, 'conferma', r.status)
      return new Response('errore', { status: 500 })
    }
  }
  return new Response('ok')
})
