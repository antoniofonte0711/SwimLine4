// SwimLine4 — riceve gli avvisi di pagamento di Stripe e li salva in "acquisti" (migrazione 88).
//
// Eventi da scegliere in Stripe: checkout.session.completed, checkout.session.async_payment_succeeded,
// customer.subscription.deleted
// Segreti: STRIPE_FIRMA (account vero) e STRIPE_FIRMA_PROVA (sandbox), i "whsec_..." di Stripe. Nessuna chiave di Stripe.
// Pubblicare senza verifica JWT: la chiama Stripe, e si controlla la sua firma.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { acquisto, firmaValida } from './stripe.js'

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
    // prenotazione sparita o importo diverso: riprovare non serve, resta l'acquisto registrato
    if (!r.ok && r.status !== 404 && r.status !== 409) {
      console.error(evento.id, 'conferma', r.status)
      return new Response('errore', { status: 500 })
    }
  }
  return new Response('ok')
})
