import { describe, expect, it } from 'vitest'
import { PRODOTTI } from '../../supabase/functions/compra/checkout'
import { adessoRoma, CONSULENZA, FUNZIONI, giorniPrenotabili, IN_VENDITA, oraLibera, PIANI, PIU_CALL, PROVA_PAGAMENTI } from './presentazione'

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

it('ogni funzione parte da un piano che esiste, e l\'Avanzato le ha tutte senza prezzo', () => {
  for (const [, righe] of FUNZIONI) {
    for (const [, da] of righe) expect(da >= 0 && da < PIANI.length).toBe(true)
  }
  expect(PIANI.at(-1).prezzo).toBeNull()
})

it('i link di pagamento sono vuoti oppure di Stripe, e di prova solo se PROVA_PAGAMENTI lo dice', () => {
  const forma = PROVA_PAGAMENTI ? /^(https:\/\/buy\.stripe\.com\/test_\w+)?$/ : /^(https:\/\/buy\.stripe\.com\/(?!test_)\w+)?$/
  for (const link of [...CONSULENZA, ...PIU_CALL].map((c) => c.link)) expect(link).toMatch(forma)
})

it('i piani in vendita hanno sul server lo stesso prezzo scritto nella pagina', () => {
  expect(Object.keys(PRODOTTI)).toEqual(IN_VENDITA)
  for (const id of IN_VENDITA) expect(PIANI.find((p) => p.id === id).prezzo).toBe(`${PRODOTTI[id].centesimi / 100} €`)
})
