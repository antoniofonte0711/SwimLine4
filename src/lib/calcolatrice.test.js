import { describe, expect, it } from 'vitest'
import { calcola, differenza, distanzaTesto, leggiTempo, tempiDeiGiri } from './calcolatrice'

describe('leggiTempo', () => {
  it('capisce i numeri scritti in fretta', () => {
    expect(leggiTempo('30')).toBe(30)
    expect(leggiTempo('305')).toBe(30.5)
    expect(leggiTempo('3080')).toBe(30.8)
    expect(leggiTempo('10530')).toBe(65.3)
  })
  it('capisce virgole, punti e segni', () => {
    expect(leggiTempo('30,5')).toBe(30.5)
    expect(leggiTempo('30.80')).toBe(30.8)
    expect(leggiTempo(`1'02"30`)).toBe(62.3)
    expect(leggiTempo('1:02.30')).toBe(62.3)
  })
  it('capisce il gergo del bordo vasca', () => {
    expect(leggiTempo('30 basso')).toBe(30.2)
    expect(leggiTempo('30 e mezzo')).toBe(30.5)
    expect(leggiTempo('30 mezzo')).toBe(30.5)
    expect(leggiTempo('30 alto')).toBe(30.8)
    expect(leggiTempo('30 ALTO')).toBe(30.8)
    expect(leggiTempo("1'02 basso")).toBe(62.2)
    expect(leggiTempo("1'02")).toBe(62)
  })
  it('rifiuta quello che non è un tempo', () => {
    expect(leggiTempo('')).toBeNull()
    expect(leggiTempo('ciao')).toBeNull()
    expect(leggiTempo('0')).toBeNull()
    expect(leggiTempo('30,5 alto')).toBeNull()
    expect(leggiTempo('75')).toBeNull() // 75 secondi si scrive 1'15
  })
})

describe('tempiDeiGiri', () => {
  it('lascia i 50 come sono', () => {
    expect(tempiDeiGiri([30.5, 30.8, 31]).giri).toEqual([30.5, 30.8, 31])
  })
  it('dai passaggi progressivi ricava ogni 50', () => {
    expect(tempiDeiGiri([30.5, 61.3, 92.3], 'progressivo').giri).toEqual([30.5, 30.8, 31])
  })
  it('avvisa se un passaggio progressivo scende', () => {
    expect(tempiDeiGiri([30.5, 29], 'progressivo').errore).toMatch(/100 m/)
  })
})

describe('calcola', () => {
  it("l'esempio di Antonio: 30 e mezzo, 30 alto, 30,8, 31", () => {
    const r = calcola([30.5, 30.8, 30.8, 31])
    expect(r.distanza).toBe(200)
    expect(r.totale).toBe(123.1) // 2'03"10
    expect(r.media).toBe(30.78)
    expect(r.cento).toEqual([{ metri: 100, tempo: 61.3, progressivo: 61.3 }, { metri: 200, tempo: 61.8, progressivo: 123.1 }])
    expect(r.meta).toEqual({ prima: 61.3, seconda: 61.8, differenza: 0.5 })
    expect(r.veloce).toBe(30.5)
    expect(r.lento).toBe(31)
    expect(r.passaggi.map((p) => p.progressivo)).toEqual([30.5, 61.3, 92.1, 123.1])
  })
  it('con i 50 dispari niente confronto tra le metà e l\'ultimo 50 non fa un 100', () => {
    const r = calcola([30, 31, 32])
    expect(r.meta).toBeNull()
    expect(r.cento).toHaveLength(1)
  })
  it('vuoto: niente', () => {
    expect(calcola([])).toBeNull()
  })
})

describe('testi', () => {
  it('differenza con il segno', () => {
    expect(differenza(0.5)).toBe('+0"50')
    expect(differenza(-1.2)).toBe('−1"20')
    expect(differenza(0)).toBe('0"00')
  })
  it('distanza in metri o km', () => {
    expect(distanzaTesto(400)).toBe('400 m')
    expect(distanzaTesto(1500)).toBe('1,5 km')
  })
})
