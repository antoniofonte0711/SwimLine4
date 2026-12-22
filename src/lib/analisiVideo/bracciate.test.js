import { describe, expect, it } from 'vitest'
import { creaRitmo, ritmoAl, ritmoDa } from './bracciate'

function serie(f, secondi, rumore, seme = 5) {
  let s = seme
  const casuale = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5 }
  const t = [], e = []
  for (let i = 0; i < secondi * 30; i++) { t.push(i / 30); e.push(10 + (f ? 3 * Math.sin(2 * Math.PI * f * (i / 30)) : 0) + rumore * casuale()) }
  return { t, e }
}

describe('ritmoDa', () => {
  it('trova 1,9 bracciate/s = 57 cicli/min con un po\' di rumore', () => {
    const w = ritmoDa(serie(1.9, 12, 3))
    expect(w.length).toBeGreaterThan(3)
    for (const x of w) {
      expect(x.netto).toBe(true)
      expect(x.cicliMin).toBeGreaterThan(54)
      expect(x.cicliMin).toBeLessThan(60)
    }
    expect(ritmoAl(w, 6).cicliMin).toBeGreaterThan(54)
  })
  it('con solo rumore non dà nessun numero', () => {
    const w = ritmoDa(serie(0, 12, 6))
    expect(w.some((x) => x.netto)).toBe(false)
    expect(ritmoAl(w, 6)).toBeNull()
  })
  it('con dei buchi (nuotatore perso) salta la finestra', () => {
    const s = serie(1.9, 12, 1)
    const i0 = 100, i1 = 160
    s.t.splice(i0, i1 - i0); s.e.splice(i0, i1 - i0)
    const w = ritmoDa(s)
    expect(w.every((x) => x.da + 5 <= s.t[i0 - 1] + 1e-6 || x.da >= s.t[i0])).toBe(true)
  })
})

describe('creaRitmo', () => {
  it('misura quanto cambia il ritaglio tra un fotogramma e il successivo', () => {
    const r = creaRitmo()
    const w = 100, h = 60
    const img = (v) => ({ w, h, data: new Uint8ClampedArray(w * h * 4).fill(v) })
    r.aggiungi(img(10), 0, { x: 50, y: 30 })
    r.aggiungi(img(30), 0.033, { x: 50, y: 30 })
    r.aggiungi(img(30), 0.066, null) // perso: si riparte
    r.aggiungi(img(40), 0.1, { x: 50, y: 30 })
    expect(r.serie.e).toHaveLength(1)
    expect(r.serie.e[0]).toBeCloseTo(20, 5)
  })
})
