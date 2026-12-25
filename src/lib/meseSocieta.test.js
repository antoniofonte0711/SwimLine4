import { describe, expect, it } from 'vitest'
import { griglia } from './meseSocieta'

describe('griglia del mese', () => {
  it('parte dal lunedì e chiude la settimana', () => {
    const g = griglia(2026, 11) // dicembre 2026 comincia di martedì
    expect(g.slice(0, 2)).toEqual([null, '2026-12-01'])
    expect(g.length % 7).toBe(0)
    expect(g.filter(Boolean)).toHaveLength(31)
  })
})
