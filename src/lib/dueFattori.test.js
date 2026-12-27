import { beforeEach, describe, expect, it, vi } from 'vitest'

const mfa = vi.hoisted(() => ({ listFactors: vi.fn(), challengeAndVerify: vi.fn(), enroll: vi.fn(), unenroll: vi.fn() }))
vi.mock('./supabaseClient', () => ({ supabase: { auth: { mfa } } }))
const { preparaCodice, provaCodice, serveCodice } = await import('./dueFattori')

const token = (dati) => `x.${btoa(JSON.stringify(dati)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}.x`
const sessione = (aal, factors) => ({ access_token: token({ aal }), user: { factors } })
const attivo = [{ id: 'f1', status: 'verified', factor_type: 'totp' }]

beforeEach(() => Object.values(mfa).forEach((f) => f.mockReset()))

describe('codice dal telefono', () => {
  it('si chiede solo a chi l\'ha attivato e non l\'ha ancora scritto', () => {
    expect(serveCodice(null)).toBe(false)
    expect(serveCodice(sessione('aal1', undefined))).toBe(false)
    expect(serveCodice(sessione('aal1', [{ ...attivo[0], status: 'unverified' }]))).toBe(false)
    expect(serveCodice(sessione('aal1', attivo))).toBe(true)
    expect(serveCodice(sessione('aal2', attivo))).toBe(false)
    expect(serveCodice({ access_token: 'rotto', user: { factors: attivo } })).toBe(true)
  })
  it('prova tutti i telefoni e distingue il codice sbagliato da un errore', async () => {
    mfa.listFactors.mockResolvedValue({ data: { totp: [{ id: 'f1' }, { id: 'f2' }] }, error: null })
    mfa.challengeAndVerify.mockImplementation(async ({ factorId }) => ({ error: factorId === 'f2' ? null : { code: 'mfa_verification_failed' } }))
    expect(await provaCodice('123 456')).toBe(true)
    expect(await provaCodice('123456', 'f1')).toBe(false)
    expect(await provaCodice('12')).toBe(false)
    mfa.challengeAndVerify.mockResolvedValue({ error: { code: 'over_request_rate_limit' } })
    await expect(provaCodice('123456')).rejects.toBeTruthy()
  })
  it('un telefono nuovo toglie i tentativi a metà, non quelli attivi', async () => {
    mfa.listFactors.mockResolvedValue({ data: { all: [...attivo, { id: 'mezzo', status: 'unverified' }], totp: attivo }, error: null })
    mfa.enroll.mockResolvedValue({ data: { id: 'n', totp: { uri: 'otpauth://x', secret: 'ABC' } }, error: null })
    expect(await preparaCodice()).toEqual({ id: 'n', uri: 'otpauth://x', segreto: 'ABC' })
    expect(mfa.unenroll.mock.calls).toEqual([[{ factorId: 'mezzo' }]])
  })
})
