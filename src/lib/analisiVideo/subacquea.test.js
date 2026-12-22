import { describe, expect, it } from 'vitest'
import { serieConPelle, subacqueaAl, subacqueaDa } from './subacquea'

// serie finta: 10 campioni al secondo, 2 m/s, sott'acqua per i primi `sotto` secondi
function serie({ durata = 6, sotto = 2.5, fiducia = 0.8, primaSuperficie = false } = {}) {
  const t = [], m = [], fase = [], fiduciaFase = []
  for (let i = 0; i <= durata * 10; i++) {
    const tt = i / 10
    t.push(tt)
    m.push(tt * 2)
    fase.push(primaSuperficie && tt < 0.5 ? 'superficie' : tt <= sotto ? 'subacquea' : 'superficie')
    fiduciaFase.push(fiducia)
  }
  return { t, m, fase, fiduciaFase }
}

describe('subacqueaDa', () => {
  it('metri e secondi del primo tratto sott\'acqua', () => {
    const s = subacqueaDa(serie())
    expect(s.secondi).toBeCloseTo(2.5, 5)
    expect(s.metri).toBeCloseTo(5, 5)
  })

  it('niente numero se la fase è incerta', () => {
    expect(subacqueaDa(serie({ fiducia: 0.1 }))).toBeNull()
  })

  it('niente numero se nuota già dall\'inizio', () => {
    expect(subacqueaDa(serie({ primaSuperficie: true }))).toBeNull()
  })

  it('niente numero per un tratto troppo corto', () => {
    expect(subacqueaDa(serie({ sotto: 0.3 }))).toBeNull()
  })

  it('salta i buchi nella misura dei metri', () => {
    const s = serie()
    s.m[0] = null
    s.m[25] = null
    const r = subacqueaDa(s)
    expect(r.metri).toBeGreaterThan(4.4)
    expect(r.metri).toBeLessThan(5.1)
  })
})

describe('subacqueaAl', () => {
  it('cresce durante la subacquea e resta fermo dopo', () => {
    const s = serie()
    const sub = subacqueaDa(s)
    expect(subacqueaAl(sub, s, 1).metri).toBeCloseTo(2, 5)
    expect(subacqueaAl(sub, s, 1).finita).toBe(false)
    expect(subacqueaAl(sub, s, 4).metri).toBeCloseTo(5, 5)
    expect(subacqueaAl(sub, s, 4).finita).toBe(true)
    expect(subacqueaAl(null, s, 4)).toBeNull()
  })
})

describe('serieConPelle', () => {
  const t = Array.from({ length: 40 }, (_, i) => i * 0.1)
  const m = t.map((x) => x * 1.5)
  const traccia = Array.from({ length: 14 }, (_, i) => ({ t: i * 0.3, x: 1, y: 1, pelle: i * 0.3 < 1.5 ? 0.02 : 0.25 }))

  it('chiama subacquea il tratto con poca pelle e superficie quando compare', () => {
    const s = serieConPelle({ t, m }, traccia)
    expect(s.fase[2]).toBe('subacquea')
    expect(s.fase[30]).toBe('superficie')
    const sub = subacqueaDa(s)
    expect(sub.secondi).toBeGreaterThan(1.0)
    expect(sub.secondi).toBeLessThan(1.8)
    expect(sub.metri).toBeGreaterThan(1.5)
  })
  it('senza dati di pelle lascia la serie com\'è', () => {
    const serie = { t, m, fase: t.map(() => 'superficie') }
    expect(serieConPelle(serie, [{ t: 0, x: 1, y: 1 }])).toBe(serie)
  })
})
