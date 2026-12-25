import { describe, expect, it, vi } from 'vitest'
import { csvQuadro, leggiImporto, perScadenza, quadroSocieta, statoQuota, totaliQuote } from './societa'

vi.mock('./supabaseClient', () => ({ supabase: {} }))

const q = (x) => ({ id: Math.random(), nome: 'Anna', cognome: 'Rossi', squadra_id: 's1', importo: 40.1, scadenza: '2026-12-01', pagata_il: null, ...x })
const OGGI = '2026-12-25'

describe('quote', () => {
  it('scaduta, da pagare (anche oggi) o pagata', () => {
    expect([q(), q({ scadenza: OGGI }), q({ pagata_il: '2027-01-01' })].map((x) => statoQuota(x, OGGI))).toEqual(['scaduta', 'da_pagare', 'pagata'])
  })
  it('somme al centesimo', () => {
    expect(totaliQuote([q(), q(), q(), q({ scadenza: '2027-02-01', importo: '10.05' }), q({ pagata_il: OGGI, importo: 5 })], OGGI))
      .toEqual({ incassato: 5, da_incassare: 130.35, scaduto: 120.3 })
  })
  it('importi scritti all\'italiana', () => {
    expect(['45', '45,50', '1.200', '1.200,5', '45.5', '€ 30'].map(leggiImporto)).toEqual([45, 45.5, 1200, 1200.5, 45.5, 30])
    expect(['', '0', '-3', 'dieci', '1,234', '200000'].map(leggiImporto)).toEqual([null, null, null, null, null, null])
  })
  it('prima le scadute più vecchie, poi da pagare, poi pagate', () => {
    const l = [q({ causale: 'p', pagata_il: OGGI }), q({ causale: 'd', scadenza: '2027-01-01' }), q({ causale: 's2' }), q({ causale: 's1', scadenza: '2026-10-01' })]
    expect(perScadenza(l, OGGI).map((x) => x.causale)).toEqual(['s1', 's2', 'd', 'p'])
  })
})

describe('quadro della società', () => {
  const squadre = [{ id: 's1', nome: 'Categoria', coach: [{ nome: 'Marco', stato: 'primo' }, { nome: 'Lia', stato: 'in_attesa' }] }, { id: 's2', nome: 'Esordienti', coach: [] }]
  const dati = { s1: { atleti: [{ certificato: '2027-06-01', presenti: 3, assenti: 1 }, { certificato: null, presenti: 0, assenti: 0 }] } }
  const quadro = quadroSocieta(squadre, dati, [q(), q({ squadra_id: null, importo: 10 })], OGGI)
  it('conta per squadra e in totale, anche le quote di chi ha lasciato le squadre', () => {
    expect(quadro.righe[0]).toMatchObject({ coach: 'Marco', atleti: 2, presenze: 75, ok: 1, manca: 1, da_incassare: 40.1, soldi_scaduti: 40.1 })
    expect(quadro.righe[1]).toMatchObject({ atleti: 0, presenze: null, da_incassare: 0 })
    expect(quadro.totale).toMatchObject({ atleti: 2, da_incassare: 50.1 })
    expect(csvQuadro(quadro).split('\r\n').at(-1)).toBe('Totale;;2;75;1;0;0;1;50,10;50,10;0,00')
  })
})
