import { describe, expect, it } from 'vitest'
import { adessoRoma, FUNZIONI, giorniPrenotabili, oraLibera, PIANI } from './presentazione'

describe('orari della call', () => {
  it('usa l\'ora italiana, d\'inverno e d\'estate', () => {
    expect(adessoRoma(new Date('2027-01-14T08:30:00Z'))).toBe(Date.UTC(2027, 0, 14, 9, 30))
    expect(adessoRoma(new Date('2027-07-14T22:30:00Z'))).toBe(Date.UTC(2027, 6, 15, 0, 30))
  })
  it('chiede due ore di preavviso', () => {
    const roma = Date.UTC(2027, 0, 14, 9, 0)
    expect(oraLibera('2027-01-14', 10, roma)).toBe(false)
    expect(oraLibera('2027-01-14', 11, roma)).toBe(true)
  })
  it('salta la domenica e oggi quando è troppo tardi', () => {
    const giorni = giorniPrenotabili(Date.UTC(2027, 0, 16, 18, 30)) // sabato sera
    expect(giorni[0]).toBe('2027-01-18')
    expect(giorni).not.toContain('2027-01-24')
  })
  it('salta i festivi', () => {
    const giorni = giorniPrenotabili(Date.UTC(2026, 11, 24, 8, 0))
    expect(giorni.slice(0, 2)).toEqual(['2026-12-24', '2026-12-28'])
  })
})

it('ogni funzione ha un valore per ciascun piano e l\'ultimo le ha tutte', () => {
  for (const [, valori] of FUNZIONI) {
    expect(valori).toHaveLength(PIANI.length)
    expect(valori.at(-1)).toBe(true)
  }
})
