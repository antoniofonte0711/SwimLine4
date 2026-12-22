import { describe, expect, it } from 'vitest'
import { completo, perIlCoach, riassunto, siPuoRispondere } from './benessere'

describe('com\'è andata?', () => {
  it('"nessun dolore" (0) è una risposta, non una casella vuota', () => {
    expect(completo({ fatica: 4, sonno: 3, dolori: 0 })).toBe(true)
    expect(completo({ fatica: 4, sonno: 3, dolori: null })).toBe(false)
    expect(completo(null)).toBe(false)
  })

  it('il riassunto dice solo quello a cui si è risposto', () => {
    expect(riassunto({ fatica: 4, sonno: 3, dolori: 0 })).toBe('Fatica dura · Sonno bene · Dolori nessuno')
    expect(riassunto({ fatica: null, sonno: 1 })).toBe('Sonno male')
    expect(riassunto(null)).toBe('')
  })

  it('si risponde per oggi e i due giorni prima, anche a cavallo del mese e dell\'ora legale', () => {
    expect(siPuoRispondere('2026-12-22', '2026-12-22')).toBe(true)
    expect(siPuoRispondere('2026-11-29', '2026-12-01')).toBe(true)
    expect(siPuoRispondere('2026-11-28', '2026-12-01')).toBe(false)
    expect(siPuoRispondere('2026-12-23', '2026-12-22')).toBe(false)
    expect(siPuoRispondere('2027-03-27', '2027-03-29')).toBe(true)
  })

  it('il coach vede prima chi ha dolori, e non chi non ha risposto', () => {
    const r = perIlCoach([{ id: 'a', fatica: 5, dolori: 0 }, { id: 'b', fatica: 2, dolori: 2 }, { id: 'c' }, { id: 'd', fatica: 5, sonno: 1, dolori: 0 }])
    expect(r.map((x) => x.id)).toEqual(['b', 'd', 'a'])
  })
})
