import { describe, expect, it, vi } from 'vitest'
import { csvQuadro, quadroSocieta } from './societa'

vi.mock('./supabaseClient', () => ({ supabase: {} }))

describe('quadro della società', () => {
  const squadre = [{ id: 's1', nome: 'Categoria', coach: [{ nome: 'Marco', stato: 'primo' }, { nome: 'Lia', stato: 'in_attesa' }] }, { id: 's2', nome: 'Esordienti', coach: [] }]
  const dati = { s1: { atleti: [{ certificato: '2027-06-01', presenti: 3, assenti: 1 }, { certificato: null, presenti: 0, assenti: 0 }] } }
  const quadro = quadroSocieta(squadre, dati, '2026-12-25')
  it('conta per squadra e in totale', () => {
    expect(quadro.righe[0]).toMatchObject({ coach: 'Marco', atleti: 2, presenze: 75, ok: 1, manca: 1 })
    expect(quadro.righe[1]).toMatchObject({ atleti: 0, presenze: null })
    expect(csvQuadro(quadro).split('\r\n').at(-1)).toBe('Totale;;2;75;1;0;0;1')
  })
})
