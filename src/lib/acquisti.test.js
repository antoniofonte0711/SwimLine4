import { describe, expect, it } from 'vitest'
import { convenienza, leggiSessione, linkPagamento, quanteOre } from './acquisti'
import { CONSULENZA } from './presentazione'

describe('acquisti', () => {
  it('accetta solo i numeri di pagamento di Stripe', () => {
    expect(leggiSessione('cs_test_a0sb2e1Dx747zPcFW7')).toBe('cs_test_a0sb2e1Dx747zPcFW7')
    ;['', null, 'cs_1', '{CHECKOUT_SESSION_ID}', 'cs_test_abc1234567<script>'].forEach((t) => expect(leggiSessione(t)).toBe(''))
  })
  it('il link porta l\'id e l\'email di chi è già nell\'app', () => {
    const u = new URL(linkPagamento('https://buy.stripe.com/test_x', { id: 'abc-1', email: 'a+b@c.it' }))
    expect(u.origin + u.pathname).toBe('https://buy.stripe.com/test_x')
    expect(u.searchParams.get('client_reference_id')).toBe('abc-1')
    expect(u.searchParams.get('prefilled_email')).toBe('a+b@c.it')
    expect(linkPagamento('https://buy.stripe.com/test_x', null)).toBe('https://buy.stripe.com/test_x')
    expect(linkPagamento('', { id: 'abc' })).toBe('')
  })
  it('più ore costano meno all\'ora', () => {
    const conti = CONSULENZA.map((c) => convenienza(c, CONSULENZA[0].prezzo))
    expect(conti[0]).toEqual({ alOra: 49, risparmio: 0 })
    expect(conti[1]).toEqual({ alOra: 39.5, risparmio: 19 })
    conti.slice(1).forEach((c, i) => expect(c.alOra).toBeLessThan(conti[i].alOra))
    expect(quanteOre(1)).toBe('1 ora')
    expect(quanteOre(2)).toBe('2 ore')
  })
})
