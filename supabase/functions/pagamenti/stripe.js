// Avvisi di Stripe: firma e traduzione in un acquisto. Senza librerie, così si prova anche con vitest.

const TOLLERANZA_S = 300 // un avviso vecchio rimandato da un altro non vale

const esadecimale = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('')

function uguali(a, b) {
  if (a.length !== b.length) return false
  let diverso = 0
  for (let i = 0; i < a.length; i++) diverso |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diverso === 0
}

export async function firma(corpo, segreto, t) {
  const testo = new TextEncoder()
  const chiave = await crypto.subtle.importKey('raw', testo.encode(segreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return esadecimale(await crypto.subtle.sign('HMAC', chiave, testo.encode(`${t}.${corpo}`)))
}

// intestazione: "t=...,v1=...[,v1=...]" (Stripe può aggiungere altre voci: si ignorano)
export async function firmaValida(corpo, intestazione, segreto, adesso = Date.now()) {
  if (!segreto || !intestazione) return false
  const voci = intestazione.split(',').map((v) => v.trim().split('='))
  const t = Number(voci.find(([k]) => k === 't')?.[1])
  if (!t || Math.abs(adesso / 1000 - t) > TOLLERANZA_S) return false
  const attesa = await firma(corpo, segreto, t)
  return voci.some(([k, v]) => k === 'v1' && uguali(v || '', attesa))
}

// Cosa è stato comprato (i pacchetti di call costano quanto lo stesso numero di ore), dal tipo di pagamento e dal prezzo in centesimi prima degli sconti (gli stessi di src/lib/presentazione.js)
export const PIANI = { 2500: 'base', 4900: 'intermedio' }
export const ORE = { 4900: 1, 7900: 2, 10900: 3, 13900: 4 }

// Il pagamento concluso → i dati per registra_acquisto. null = non è un nostro prodotto o non è ancora pagato
export function acquisto(evento) {
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(evento.type)) return null
  const s = evento.data.object
  // no_payment_required: sconto del 100%
  if (!['paid', 'no_payment_required'].includes(s.payment_status) || s.currency !== 'eur') return null
  // i pagamenti creati da "compra" dicono da soli cosa sono; i vecchi link si riconoscono dal prezzo
  const m = s.metadata?.app === 'swimline' ? s.metadata : null
  const piano = s.mode !== 'subscription' ? undefined : m ? Object.values(PIANI).find((x) => x === m.piano) : PIANI[s.amount_subtotal]
  const verifica = m?.tipo === 'verifica' && s.mode === 'payment'
  const ore = s.mode === 'payment' && !m ? ORE[s.amount_subtotal] : undefined
  if (!piano && !ore && !verifica) return null
  // consulenza prenotata prima di pagare: al posto della persona Stripe riporta il numero della prenotazione
  const riferimento = s.client_reference_id || ''
  const prenotazione = ore && riferimento.startsWith('pren_') ? riferimento : null
  return {
    ...(prenotazione ? { prenotazione } : {}),
    sessione: s.id, tipo: piano ? 'piano' : verifica ? 'verifica' : 'consulenza', piano: piano || null, ore: ore || null,
    importo: s.amount_total, email: s.customer_details?.email || null, abbonamento: s.subscription || null,
    persona: prenotazione ? null : riferimento || null, prova: evento.livemode !== true,
    cliente: s.customer || null, condizioni: m?.condizioni || null,
  }
}

// Rimborso di tutto l'importo → il cliente di Stripe che lo ha ricevuto. Con un rimborso parziale il piano resta acceso
export function rimborso(evento) {
  const c = evento.data.object
  return evento.type === 'charge.refunded' && c.refunded === true && typeof c.customer === 'string' ? c.customer : null
}

// Chiude subito l'abbonamento rimborsato: non si rinnova. Già chiuso = va bene così
export async function chiudiAbbonamento(chiave, abbonamento) {
  const r = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(abbonamento)}`, { method: 'DELETE', headers: { authorization: `Bearer ${(chiave || '').trim()}` } })
  if (r.ok) return
  const { error } = await r.json().catch(() => ({}))
  if (error?.code !== 'resource_missing') throw new Error(`Stripe ${r.status} ${error?.message || ''}`)
}
