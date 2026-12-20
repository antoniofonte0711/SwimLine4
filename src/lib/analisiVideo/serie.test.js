import { describe, expect, it } from 'vitest'
import { stradaPercorsa } from './serie'

describe('stradaPercorsa', () => {
  it('somma andata e ritorno (virata nello stesso video)', () => {
    const m = []
    for (let i = 0; i <= 250; i++) m.push(i / 10) // 0 → 25 m
    for (let i = 249; i >= 50; i--) m.push(i / 10) // 25 → 5 m
    expect(stradaPercorsa(m, 0, m.length - 1)).toBeCloseTo(45, 5)
  })

  it('il tremolio della misura non allunga la strada', () => {
    const m = []
    for (let i = 0; i <= 200; i++) m.push(i / 10 + (i % 2 ? 0.3 : -0.3))
    expect(stradaPercorsa(m, 0, m.length - 1)).toBeLessThan(20.7)
    expect(stradaPercorsa(m, 0, m.length - 1)).toBeGreaterThan(19.3)
  })

  it('salta i punti senza misura', () => {
    expect(stradaPercorsa([null, 0, null, 5, 10, null], 0, 5)).toBeCloseTo(10, 5)
  })
})
