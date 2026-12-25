import { describe, expect, it } from 'vitest'
import { TEST_CSS, calcolaCss, righeTest, storiaCss } from './css'

const gara = (data, distanza, sec, vasca = 25, x = {}) => ({ data, distanza, sec, vasca, fonte: 'Gara', lavoro: 'Gare', stile: 'Stile libero', ...x })
const prova = (data, distanza, sec, x = {}) => ({ id: `${data}-${distanza}`, data, distanza, sec, fonte: 'Allenamento', lavoro: TEST_CSS, stile: 'Stile libero', ...x })

describe('calcolaCss', () => {
  it('400 in 6\'40" e 200 in 3\'10": 0,95 m/s, 1\'45" ogni 100 m', () => {
    const c = calcolaCss(400, 190)
    expect(c.ms).toBeCloseTo(0.952, 3)
    expect(c.passo).toBeCloseTo(105, 6)
  })
  it('tempi mancanti, scambiati o impossibili: errore, mai un numero', () => {
    expect(calcolaCss(null, 190).errore).toMatch(/tutti e due/)
    expect(calcolaCss(190, 400).errore).toMatch(/scambiati/)
    expect(calcolaCss(300, 190).errore).toMatch(/più veloci/)
    expect(calcolaCss(700, 190).errore).toMatch(/troppo lenti/)
  })
})

describe('storiaCss', () => {
  it('dalle gare: stessa vasca e giorni vicini, col 200 più vicino', () => {
    const s = storiaCss([gara('2026-11-20', 400, 280), gara('2026-11-10', 200, 134), gara('2026-10-20', 200, 130), gara('2026-11-19', 200, 120, 50)])
    expect(s).toHaveLength(1)
    expect(s[0]).toMatchObject({ fonte: 'gare', t200: 134, vasca: 25, data: '2026-11-20', data200: '2026-11-10' })
  })
  it('gare lontane, altri stili e altri lavori non contano', () => {
    expect(storiaCss([gara('2026-11-20', 400, 280), gara('2026-08-01', 200, 134)])).toEqual([])
    expect(storiaCss([gara('2026-11-20', 400, 320, 25, { stile: 'Misti' }), gara('2026-11-20', 200, 150, 25, { stile: 'Misti' })])).toEqual([])
    expect(storiaCss([prova('2026-11-20', 400, 320, { lavoro: 'A2' }), prova('2026-11-20', 200, 150, { lavoro: 'A2' })])).toEqual([])
  })
  it('il test vale solo con le due prove dello stesso giorno; la più recente è in cima', () => {
    const s = storiaCss([
      prova('2026-10-01', 400, 300), prova('2026-10-01', 200, 142),
      prova('2026-12-01', 400, 290), prova('2026-12-01', 200, 138),
      prova('2026-12-10', 400, 280), gara('2026-11-01', 400, 285), gara('2026-11-01', 200, 135),
    ])
    expect(s.map((c) => [c.data, c.fonte])).toEqual([['2026-12-01', 'test'], ['2026-11-01', 'gare'], ['2026-10-01', 'test']])
  })
})

describe('righeTest', () => {
  it('stesso giorno: corregge le righe che ci sono, non ne aggiunge', () => {
    const base = { atletaId: 'a', data: '2026-12-01', t400: '4\'50"00', t200: '2\'18"00', nuovoId: () => 'nuovo' }
    expect(righeTest(base).map((r) => [r.id, r.distanza, r.tempo_totale])).toEqual([['nuovo', 400, '4\'50"00'], ['nuovo', 200, '2\'18"00']])
    expect(righeTest({ ...base, punti: [prova('2026-12-01', 400, 300), prova('2026-11-01', 200, 140)] }).map((r) => r.id)).toEqual(['2026-12-01-400', 'nuovo'])
  })
})
