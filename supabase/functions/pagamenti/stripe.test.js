import { describe, expect, it } from 'vitest'
import { CONSULENZA, PIANI as PIANI_APP, PIU_CALL } from '../../../src/lib/presentazione'
import { acquisto, firma, firmaValida, ORE, PIANI, rimborso } from './stripe.js'

const evento = (s = {}, resto = {}) => ({
  id: 'evt_1', type: 'checkout.session.completed', livemode: true, ...resto,
  data: { object: { id: 'cs_live_abc1234567', mode: 'subscription', payment_status: 'paid', currency: 'eur', amount_subtotal: 2500, amount_total: 2500,
    customer_details: { email: 'a@b.it' }, subscription: 'sub_1', client_reference_id: null, ...s } },
})

describe('firma di Stripe', () => {
  const t = 1_800_000_000, adesso = t * 1000
  it('accetta quella giusta, anche tra altre voci', async () => {
    const f = await firma('{"a":1}', 'whsec_x', t)
    expect(await firmaValida('{"a":1}', `t=${t},v1=${'0'.repeat(64)},v1=${f},v0=zzz`, 'whsec_x', adesso)).toBe(true)
  })
  it('rifiuta corpo cambiato, segreto sbagliato o mancante, avviso vecchio', async () => {
    const h = `t=${t},v1=${await firma('{"a":1}', 'whsec_x', t)}`
    expect(await firmaValida('{"a":2}', h, 'whsec_x', adesso)).toBe(false)
    expect(await firmaValida('{"a":1}', h, 'whsec_y', adesso)).toBe(false)
    expect(await firmaValida('{"a":1}', h, undefined, adesso)).toBe(false)
    expect(await firmaValida('{"a":1}', null, 'whsec_x', adesso)).toBe(false)
    expect(await firmaValida('{"a":1}', h, 'whsec_x', adesso + 6 * 60000)).toBe(false)
  })
})

describe('acquisto', () => {
  it('riconosce piani e consulenza', () => {
    expect(acquisto(evento())).toMatchObject({ tipo: 'piano', piano: 'base', ore: null, prova: false, abbonamento: 'sub_1' })
    expect(acquisto(evento({ mode: 'payment', amount_subtotal: 7900 }))).toMatchObject({ tipo: 'consulenza', ore: 2, piano: null })
  })
  it('con uno sconto conta il prezzo pieno', () => {
    expect(acquisto(evento({ amount_total: 0, payment_status: 'no_payment_required' }))).toMatchObject({ piano: 'base', importo: 0 })
  })
  it('ignora i non pagati, altri prezzi e altri eventi', () => {
    expect(acquisto(evento({ payment_status: 'unpaid' }))).toBeNull()
    expect(acquisto(evento({ amount_subtotal: 100 }))).toBeNull()
    expect(acquisto(evento({ mode: 'payment' }))).toBeNull()
    expect(acquisto(evento({}, { type: 'charge.refunded' }))).toBeNull()
  })
  it('se non è dichiarato vero, è di prova', () => {
    expect(acquisto(evento({}, { livemode: undefined })).prova).toBe(true)
  })
  it('i prezzi sono gli stessi mostrati nell\'app', () => {
    for (const [centesimi, id] of Object.entries(PIANI)) expect(PIANI_APP.find((p) => p.id === id).prezzo).toBe(`${centesimi / 100} €`)
    for (const { ore, call, prezzo } of [...CONSULENZA, ...PIU_CALL]) expect(ORE[prezzo * 100]).toBe(ore || call)
    expect(Object.keys(ORE)).toHaveLength(new Set([...CONSULENZA, ...PIU_CALL].map((c) => c.prezzo)).size)
  })
})

describe('rimborso', () => {
  const r = (o, type = 'charge.refunded') => rimborso({ type, data: { object: { customer: 'cus_1', refunded: true, ...o } } })
  it('solo di tutto l\'importo e di un cliente conosciuto', () => {
    expect(r({})).toBe('cus_1')
    expect(r({ refunded: false, amount_refunded: 100 })).toBeNull()
    expect(r({ customer: null })).toBeNull()
    expect(r({}, 'charge.succeeded')).toBeNull()
  })
})
