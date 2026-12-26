import { describe, expect, it } from 'vitest'
import { gradi, LANCETTE, nuovoOrologio } from './orologio'

const alle = (testo) => new Date(testo).getTime()

describe('orologio da vasca', () => {
  it('la nera è sullo 0 al minuto esatto, sul 15 a destra, sul 30 in basso', () => {
    expect(gradi(alle('2026-12-26T16:17:00'))).toBe(0)
    expect(gradi(alle('2026-12-26T16:17:15'))).toBeCloseTo(90, 6)
    expect(gradi(alle('2026-12-26T16:17:30'))).toBeCloseTo(180, 6)
    expect(gradi(alle('2026-12-26T16:17:59.500'))).toBeCloseTo(357, 6)
  })
  it('le quattro lancette restano a 15 secondi una dall\'altra: nera, gialla, rossa, verde in senso orario', () => {
    const g = LANCETTE.map((l) => gradi(alle('2026-12-26T16:17:07.500'), l.avanti))
    ;[45, 135, 225, 315].forEach((atteso, i) => expect(g[i]).toBeCloseTo(atteso, 6))
  })
  it('dopo due ore non ha perso niente', () => {
    let c = 0
    const inizio = alle('2026-12-26T16:00:00')
    const o = nuovoOrologio(() => inizio + c, () => c)
    c = 2 * 3600 * 1000 + 20000
    expect(gradi(o.adesso())).toBeCloseTo(120, 6)
  })
  it('se il telefono corregge l\'ora non salta; al ritorno sull\'app si rimette in pari', () => {
    let c = 0
    let correzione = 0
    const inizio = alle('2026-12-26T16:00:00')
    const o = nuovoOrologio(() => inizio + c + correzione, () => c)
    c = 10000
    correzione = 3000
    expect(gradi(o.adesso())).toBeCloseTo(60, 6)
    o.rileggi()
    expect(gradi(o.adesso())).toBeCloseTo(78, 6)
  })
})
