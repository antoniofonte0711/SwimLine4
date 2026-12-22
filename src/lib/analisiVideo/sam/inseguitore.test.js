import { describe, expect, it } from 'vitest'
import { guidaDa, inizioInAcqua, riquadroMaschera } from './inseguitore'

describe('riquadroMaschera', () => {
  it('riquadro e baricentro in pixel del video', () => {
    const n = 8
    const low = new Float32Array(n * n).fill(-5)
    for (let y = 2; y <= 3; y++) for (let x = 1; x <= 4; x++) low[y * n + x] = 3
    const r = riquadroMaschera(low, n, 1600, 800)
    expect(r.box).toEqual([200, 200, 1000, 400])
    expect(r.x).toBeCloseTo(600, 5)
    expect(r.y).toBeCloseTo(300, 5)
    expect(r.area).toBeCloseTo(8 / 64, 5)
  })
  it('null senza nuotatore', () => {
    expect(riquadroMaschera(new Float32Array(16).fill(-1), 4, 100, 100)).toBeNull()
  })
})

describe('guidaDa', () => {
  const traccia = [
    { t: 0, x: 100, y: 50 },
    { t: 0.2, x: 120, y: 50 },
    { t: 0.4, x: null, y: null },
    { t: 0.6, x: null, y: null },
    { t: 0.8, x: null, y: null },
    { t: 1.0, x: 200, y: 60 },
  ]
  const g = guidaDa(traccia)
  it('interpola tra punti vicini', () => {
    expect(g(0.1)).toEqual({ x: 110, y: 50 })
  })
  it('nessuna posizione in un buco lungo', () => {
    expect(g(0.6)).toBeNull()
  })
  it('fuori dalla traccia: null', () => {
    expect(g(2)).toBeNull()
  })
})

describe('inizioInAcqua', () => {
  it('primo momento con la sagoma distesa', () => {
    const b = (w, h) => [0, 0, w, h]
    const traccia = [
      { t: 5, box: b(100, 200) }, // sul blocco
      { t: 5.2, box: b(300, 150) }, // in volo
      { t: 5.4, box: null },
      { t: 5.6, box: b(300, 60) },
      { t: 5.8, box: b(320, 60) },
      { t: 6.0, box: b(310, 50) },
    ]
    expect(inizioInAcqua(traccia)).toBe(5.6)
  })
  it('mai disteso (ripresa dalla testata): null', () => {
    expect(inizioInAcqua([{ t: 0, box: [0, 0, 50, 50] }])).toBeNull()
  })
})

describe('pelleNelRiquadro', () => {
  it('conta i pixel color pelle nel riquadro', async () => {
    const { pelleNelRiquadro, LATO } = await import('./inseguitore')
    const n = LATO * LATO
    const img = new Float32Array(3 * n)
    for (let p = 0; p < n; p++) { img[p] = 20; img[n + p] = 120; img[2 * n + p] = 140 } // acqua
    for (let y = 0; y < LATO / 2; y++) for (let x = 0; x < LATO; x++) { const p = y * LATO + x; img[p] = 200; img[n + p] = 150; img[2 * n + p] = 120 } // pelle nella metà alta
    expect(pelleNelRiquadro(img, [0, 0, 100, 50], 100, 100)).toBeCloseTo(1, 5)
    expect(pelleNelRiquadro(img, [0, 50, 100, 100], 100, 100)).toBeCloseTo(0, 5)
    expect(pelleNelRiquadro(img, null, 100, 100)).toBeNull()
  })
})
