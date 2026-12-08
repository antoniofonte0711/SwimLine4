import { describe, expect, it } from 'vitest'
import { raggruppaArchivio } from './archivio'

const g = (id, nome_gara, data_gara, tempo = '1\'00"00') => ({ id, nome_gara, data_gara, tempo })

describe('archivio gare', () => {
  it('solo gare passate, più quelle di oggi con il tempo', () => {
    const r = raggruppaArchivio([g(1, 'A', '2026-12-01', null), g(2, 'B', '2026-12-08'), g(3, 'C', '2026-12-08', null), g(4, 'D', '2026-12-20')], '2026-12-08')
    expect(r.map((m) => m.nome)).toEqual(['B', 'A'])
  })
  it('due giornate vicine sono una manifestazione, lo stesso nome mesi dopo è un\'altra', () => {
    const r = raggruppaArchivio([g(1, 'Coppa', '2026-12-06'), g(2, 'Coppa', '2026-12-05'), g(3, 'Coppa', '2026-10-01')], '2026-12-08')
    expect(r.map((m) => [m.da, m.a, m.righe.length])).toEqual([['2026-12-05', '2026-12-06', 2], ['2026-10-01', '2026-10-01', 1]])
  })
})
