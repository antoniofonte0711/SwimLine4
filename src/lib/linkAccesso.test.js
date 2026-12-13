import { describe, expect, it, vi } from 'vitest'
import { accettaLink, chiE } from './linkAccesso'

const gettone = (sub) => `x.${btoa(JSON.stringify({ sub }))}.y`

describe('link di accesso', () => {
  it('legge di chi è il link', () => {
    expect(chiE(gettone('u1'))).toBe('u1')
    expect(chiE('rotto')).toBeNull()
  })
  it('nessuno dentro, o lo stesso account: si entra senza domande', () => {
    const chiedi = vi.fn()
    expect(accettaLink(null, { access_token: gettone('u1') }, null, chiedi)).toBe(true)
    expect(accettaLink(null, { access_token: gettone('u1') }, 'u1', chiedi)).toBe(true)
    expect(chiedi).not.toHaveBeenCalled()
  })
  it('un altro account: decide la persona', () => {
    const vai = vi.fn()
    expect(accettaLink(null, { access_token: gettone('ladro') }, 'u1', () => false, vai)).toBe(false)
    expect(vai).toHaveBeenCalledWith('/dashboard')
    expect(accettaLink(null, { access_token: gettone('u2') }, 'u1', () => true, vai)).toBe(true)
    expect(accettaLink(null, { access_token: 'rotto' }, 'u1', () => false, vai)).toBe(false)
  })
  it('indirizzi normali ed errori come prima', () => {
    expect(accettaLink(null, {}, 'u1')).toBe(false)
    expect(accettaLink(null, { error_code: 'otp_expired' }, 'u1')).toBe(true)
  })
})
