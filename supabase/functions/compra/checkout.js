// Il pagamento creato dal server: prezzi, condizioni e richieste a Stripe. Senza librerie, così si prova anche con vitest.
// I prezzi li decide solo questo file: l'app manda il nome del piano, mai l'importo.

export const SITO = 'https://swimline4.swimline.workers.dev'

// Versione delle condizioni di vendita (src/pages/Condizioni.jsx): cambia la data quando cambia il testo.
// Resta scritta in ogni acquisto, per sapere cosa ha accettato chi ha pagato
export const CONDIZIONI = '2026-12-28'
export const GIORNI_RIMBORSO = 14

export const PRODOTTI = {
  base: { nome: 'SwimLine4 Base', centesimi: 2500 },
  intermedio: { nome: 'SwimLine4 Intermedio', centesimi: 4900 },
}
// 0,50 € è il minimo di Stripe: serve solo all'admin per provare che i soldi veri arrivano
export const VERIFICA = { nome: 'SwimLine4, pagamento di verifica', centesimi: 50 }

// { piano } oppure { verifica: true }. utente = { id, email } se chi compra è già nell'app
export function corpoCheckout({ piano, verifica = false, utente = null }) {
  const prodotto = verifica ? VERIFICA : Object.hasOwn(PRODOTTI, piano || '') ? PRODOTTI[piano] : null
  if (!prodotto) return null
  const c = new URLSearchParams({
    mode: verifica ? 'payment' : 'subscription',
    locale: 'it',
    success_url: verifica ? `${SITO}/admin` : `${SITO}/benvenuto?sessione={CHECKOUT_SESSION_ID}`,
    cancel_url: verifica ? `${SITO}/admin` : `${SITO}/acquista?piano=${piano}`,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'eur',
    'line_items[0][price_data][unit_amount]': String(prodotto.centesimi),
    'line_items[0][price_data][product_data][name]': prodotto.nome,
    'metadata[app]': 'swimline',
    'metadata[tipo]': verifica ? 'verifica' : 'piano',
    'metadata[condizioni]': CONDIZIONI,
  })
  if (verifica) c.set('customer_creation', 'always') // il rimborso si riconosce dal cliente
  else {
    c.set('metadata[piano]', piano)
    c.set('line_items[0][price_data][recurring][interval]', 'year')
    c.set('custom_text[submit][message]', `Si rinnova ogni anno, puoi disdire quando vuoi. Rimborso intero entro ${GIORNI_RIMBORSO} giorni.`)
  }
  if (utente?.id) c.set('client_reference_id', utente.id)
  if (utente?.email) c.set('customer_email', utente.email)
  return c
}

// La chiave giusta per il tipo di pagamento: una chiave vera non fa mai prove, una di prova non incassa mai
export function chiaveGiusta(chiave, prova) {
  const k = (chiave || '').trim()
  return (prova ? /^rk_test_/ : /^rk_live_/).test(k) ? k : ''
}

export async function stripe(chiave, metodo, percorso, corpo) {
  const r = await fetch(`https://api.stripe.com/v1/${percorso}`, {
    method: metodo,
    headers: { authorization: `Bearer ${chiave}`, ...(corpo ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: corpo ? corpo.toString() : undefined,
  })
  const dati = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`Stripe ${r.status} ${dati.error?.code || dati.error?.type || ''} ${dati.error?.message || ''}`.trim())
  return dati
}

// "Disdici il rinnovo": il piano resta acceso fino alla fine dell'anno pagato
export const spegniRinnovo = (chiave, abbonamento) =>
  stripe(chiave, 'POST', `subscriptions/${encodeURIComponent(abbonamento)}`, new URLSearchParams({ cancel_at_period_end: 'true' }))
