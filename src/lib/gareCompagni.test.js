import { describe, expect, it } from 'vitest'
import { unisciGare } from './gareCompagni'

describe('gare mie e dei compagni', () => {
  it('niente doppioni, e vince la riga completa', () => {
    const r = unisciGare([{ id: 1, note: 'mia' }], [{ id: 1 }, { id: 2 }])
    expect(r).toHaveLength(2)
    expect(r.find((g) => g.id === 1).note).toBe('mia')
  })
  it('se un elenco non arriva si usa l\'altro', () => {
    expect(unisciGare(null, [{ id: 2 }])).toEqual([{ id: 2 }])
    expect(unisciGare([{ id: 1 }], null)).toEqual([{ id: 1 }])
  })
})
