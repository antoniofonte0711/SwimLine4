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
  it('trova 1,03 cicli/s = 62 al minuto con un po\' di rumore', () => {
    const w = ritmoDa(serie(1.03, 12, 3))
    expect(w.length).toBeGreaterThan(3)
    for (const x of w) {
      expect(x.netto).toBe(true)
      expect(x.cicliMin).toBeGreaterThan(58)
      expect(x.cicliMin).toBeLessThan(66)
    }
    expect(ritmoAl(w, 6).cicliMin).toBeGreaterThan(58)
  })
  it('con solo rumore non dà nessun numero', () => {
    const w = ritmoDa(serie(0, 12, 6))
    expect(w.some((x) => x.netto)).toBe(false)
    expect(ritmoAl(w, 6)).toBeNull()
  })
  it('con dei buchi (nuotatore perso) salta la finestra', () => {
    const s = serie(1.03, 12, 1)
    const i0 = 100, i1 = 160
    s.t.splice(i0, i1 - i0); s.e.splice(i0, i1 - i0)
    const w = ritmoDa(s)
    expect(w.every((x) => x.da + 5 <= s.t[i0 - 1] + 1e-6 || x.da >= s.t[i0])).toBe(true)
  })
})

describe('creaRitmo', () => {
  it('conta la pelle nella metà alta del ritaglio e salta i fotogrammi senza nuotatore', () => {
    const r = creaRitmo()
    const w = 100, h = 60
    const img = (rgb) => { const data = new Uint8ClampedArray(w * h * 4); for (let p = 0; p < w * h; p++) data.set([...rgb, 255], p * 4); return { w, h, data } }
    r.aggiungi(img([200, 150, 120]), 0, { x: 50, y: 30 }) // pelle
    r.aggiungi(img([20, 120, 140]), 0.033, { x: 50, y: 30 }) // acqua
    r.aggiungi(img([200, 150, 120]), 0.066, null)
    expect(r.serie.e).toEqual([100, 0])
  })
})
