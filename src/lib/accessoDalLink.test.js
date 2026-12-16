import { describe, it, expect } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { ripristinaAccesso } from './accessoDalLink'

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const gettone = `${b64({ alg: 'HS256' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 })}.abcd`

describe('accesso dal link dell\'email', () => {
  it('perso dal telefono, si rimette e la password si cambia', async () => {
    const memoria = new Map()
    const chiamate = []
    const client = createClient('https://finto.supabase.co', 'chiave', {
      auth: { autoRefreshToken: false, storage: { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, v), removeItem: (k) => memoria.delete(k) } },
      global: { fetch: async (url, init) => {
        chiamate.push(`${init?.method} ${new URL(url).pathname}`)
        return new Response(JSON.stringify({ id: 'u1' }), { headers: { 'content-type': 'application/json' } })
      } },
    })
    const { data } = await client.auth.setSession({ access_token: gettone, refresh_token: 'r' })
    memoria.clear()
    expect((await client.auth.updateUser({ password: 'ProvaProva123' })).error.message).toMatch(/session missing/i)
    expect(await ripristinaAccesso(client.auth, data.session)).toBe(true)
    expect((await client.auth.updateUser({ password: 'ProvaProva123' })).error).toBeNull()
    expect(chiamate).toContain('PUT /auth/v1/user')
  })
  it('senza copia dice di no', async () => {
    expect(await ripristinaAccesso({ getSession: async () => ({ data: { session: null } }) }, null)).toBe(false)
  })
})
