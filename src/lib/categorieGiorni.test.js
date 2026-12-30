import { beforeEach, expect, it, vi } from 'vitest'

// una tabella finta: basta per vedere che cosa si scrive e che cosa si rimette
const db = vi.hoisted(() => ({ righe: [], rotto: false }))
vi.mock('./supabaseClient', () => ({ supabase: { from: () => {
  let azione = 'sel'; let valori; const filtri = []
  const q = {
    select: () => q, eq: (k, v) => { filtri.push((r) => r[k] === v); return q }, in: (k, v) => { filtri.push((r) => v.includes(r[k])); return q },
    insert: (v) => { azione = 'ins'; valori = v; return q }, update: (v) => { azione = 'upd'; valori = v; return q }, delete: () => { azione = 'del'; return q },
    then: (ok) => {
      const miei = db.righe.filter((r) => filtri.every((f) => f(r)))
      if (azione === 'upd' && db.rotto) return ok({ error: { message: 'no' } })
      if (azione === 'ins') { const n = valori.map((v) => ({ id: 'n' + v.data, ...v })); db.righe.push(...n); return ok({ data: n }) }
      if (azione === 'upd') miei.forEach((r) => Object.assign(r, valori))
      if (azione === 'del') db.righe = db.righe.filter((r) => !miei.includes(r))
      return ok({ data: structuredClone(miei) })
    },
  }
  return q
} } }))
import { segnaCategorie } from './categorieGiorni'

const squadra = { id: 's', coach_id: 'c' }
const giorni = [{ data: '2026-12-07', categorie: ['C1'] }, { data: '2026-12-08', categorie: ['B1'] }, { data: '2026-12-09', categorie: ['A2'] }]
const vista = () => db.righe.map((r) => `${r.data} ${r.categorie} ${r.righe.length} ${r.pubblicato}`)
beforeEach(() => {
  vi.stubGlobal('window', { dispatchEvent: () => {} })
  db.rotto = false
  db.righe = [{ id: 'a', squadra_id: 's', data: '2026-12-07', categorie: ['A2'], righe: [1], pubblicato: true }]
})

it('cambia solo la categoria dove c\'è già un allenamento, altrove nasce una bozza; Annulla rimette com\'era', async () => {
  const { annulla } = await segnaCategorie({ squadra, coachId: 'c', giorni })
  expect(vista()).toEqual(['2026-12-07 C1 1 true', '2026-12-08 B1 0 false', '2026-12-09 A2 0 false'])
  db.righe[2].righe = [1] // intanto il coach ha scritto l'allenamento del 9: resta
  expect(await annulla()).toBe(null)
  expect(vista()).toEqual(['2026-12-07 A2 1 true', '2026-12-09 A2 1 false'])
})
it('se una scrittura non riesce non resta niente a metà', async () => {
  db.rotto = true
  expect((await segnaCategorie({ squadra, coachId: 'c', giorni })).errore).toMatch('no')
  expect(vista()).toEqual(['2026-12-07 A2 1 true'])
})
