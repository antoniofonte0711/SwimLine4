import { describe, expect, it } from 'vitest'
import { chiaveGiusta, CONDIZIONI, corpoCheckout } from './checkout.js'
import { acquisto } from '../pagamenti/stripe.js'
import { paginaStripe, prossimoRinnovo } from '../../../src/lib/acquisti'

describe('pagamento creato dal server', () => {
  it('un piano è un abbonamento annuale con il prezzo del server', () => {
    const c = corpoCheckout({ piano: 'base', utente: { id: 'u1', email: 'a@b.it' } })
    expect(c.get('mode')).toBe('subscription')
    expect(c.get('line_items[0][price_data][unit_amount]')).toBe('2500')
    expect(c.get('line_items[0][price_data][recurring][interval]')).toBe('year')
    expect(c.get('client_reference_id')).toBe('u1')
    expect(c.get('metadata[condizioni]')).toBe(CONDIZIONI)
  })
  it('un piano che non si vende non apre niente', () => {
    for (const piano of ['avanzato', 'free', undefined, null, 'constructor', '__proto__']) expect(corpoCheckout({ piano })).toBeNull()
  })
  it('la verifica costa 0,50 €, una volta sola', () => {
    const c = corpoCheckout({ verifica: true })
    expect([c.get('mode'), c.get('line_items[0][price_data][unit_amount]'), c.get('line_items[0][price_data][recurring][interval]')]).toEqual(['payment', '50', null])
  })
  it('ogni chiave solo nel suo ambiente, e solo se limitata', () => {
    expect(chiaveGiusta(' rk_test_a\n', true)).toBe('rk_test_a')
    expect(chiaveGiusta('rk_live_a', false)).toBe('rk_live_a')
    for (const [k, prova] of [['rk_live_a', true], ['rk_test_a', false], ['sk_live_a', false], [undefined, false]]) expect(chiaveGiusta(k, prova)).toBe('')
  })
  it('ciò che crea "compra" è riconosciuto da "pagamenti"', () => {
    for (const [scelta, atteso] of [[{ piano: 'base' }, { tipo: 'piano', piano: 'base' }], [{ piano: 'intermedio' }, { tipo: 'piano', piano: 'intermedio' }], [{ verifica: true }, { tipo: 'verifica', piano: null, ore: null }]]) {
      const c = corpoCheckout(scelta)
      const metadata = Object.fromEntries([...c].filter(([k]) => k.startsWith('metadata[')).map(([k, v]) => [k.slice(9, -1), v]))
      const s = { id: 'cs_1', mode: c.get('mode'), payment_status: 'paid', currency: 'eur', amount_subtotal: 1, amount_total: 1, customer: 'cus_1', metadata }
      expect(acquisto({ type: 'checkout.session.completed', livemode: true, data: { object: s } })).toMatchObject({ ...atteso, cliente: 'cus_1', condizioni: CONDIZIONI, prova: false })
    }
  })
})

it('dall\'app si va solo sulla pagina di Stripe', () => {
  expect(paginaStripe('https://checkout.stripe.com/c/pay/cs_1')).toBeTruthy()
  for (const u of ['https://checkout.stripe.com.altro.it/', 'javascript:alert(1)', undefined]) expect(paginaStripe(u)).toBe('')
})
it('il rinnovo è lo stesso giorno dell\'anno dopo, anche al secondo anno', () => {
  expect(prossimoRinnovo('2027-01-11T10:00:00Z', new Date('2027-02-01')).getFullYear()).toBe(2028)
  expect(prossimoRinnovo('2027-01-11T10:00:00Z', new Date('2028-02-01')).getFullYear()).toBe(2029)
})
