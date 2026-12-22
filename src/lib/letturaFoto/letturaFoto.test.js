import { describe, expect, it, vi } from 'vitest'

vi.mock('../supabaseClient', () => ({ supabase: {} }))
import { correggiLettura, correggiRiga, ripartenzaStrana } from './correggi'
import { aLato, decodifica, inRighe, senzaNumerini, rettangolo, righeVuote, trovaScritte } from './righe'
import { leggiAllenamento } from '../leggiAllenamento'

const testo = (t) => correggiRiga(t).testo

describe('correggiRiga', () => {
  it('rimette la x scambiata per un altro segno e lo segnala', () => {
    for (const [letto, giusto] of [['8450 gambe', '8x50 gambe'], ['12p25 fa C2', '12x25 fa C2'], ['41/100 mx A2', '4x100 mx A2'],
      ['Sx200 sl', '5x200 sl'], ['10xso do', '10x50 do'], ['bx150 mx', '6x150 mx']]) {
      expect(correggiRiga(letto), letto).toEqual({ testo: giusto, numeri: true })
    }
  })
  it('non tocca le distanze vere e le righe già giuste', () => {
    for (const t of ['400 sl', '1500 sl A2', '2000 sl', "8x100 sl B1 rip 1'30", '3 giri di 400-300-200 A2', '4x100 A2 25 forte, 75 piano', 'Riscaldamento']) {
      expect(correggiRiga(t), t).toEqual({ testo: t, numeri: false })
    }
  })
  it('stile, zona e parole', () => {
    expect(testo('600s1A1')).toBe('600 sl A1')
    expect(testo('4x50 df Cl rip l\'10')).toBe("4x50 df C1 rip 1'10")
    expect(testo('200 scioHo')).toBe('200 sciolto')
    expect(testo('8x50ra+ecnica')).toBe('8x50 ra tecnica')
    expect(testo('Risc500s1')).toBe('Risc 500 sl')
    expect(testo('3x(100sl+50do)A2')).toBe('3x(100 sl +50 do)A2')
  })
  it('ripartenze', () => {
    expect(testo('10x50 do B2 rip ss')).toBe('10x50 do B2 rip 55')
    expect(correggiRiga('12x100 ps B1 rip 1145')).toEqual({ testo: "12x100 ps B1 rip 1'45", numeri: true })
    expect(testo('4x25 sl C3 rup 50')).toBe('4x25 sl C3 rip 50')
    expect(ripartenzaStrana({ ripartenza: '20"', distanza: 150 })).toBe(true)
    expect(ripartenzaStrana({ ripartenza: `1'30"`, distanza: 100 })).toBe(false)
    expect(ripartenzaStrana({ ripartenza: '', distanza: 100 })).toBe(false)
  })
  it('i dubbi: numeri cambiati o lettura poco sicura', () => {
    const r = correggiLettura([{ testo: 'Riscaldamento', sicurezza: 0.5 }, { testo: '8450 gambe', sicurezza: 0.99 }, { testo: '200 sl', sicurezza: 0.7 }, { testo: '400 sl', sicurezza: 0.99 }])
    expect(r.testo).toBe('Riscaldamento\n8x50 gambe\n200 sl\n400 sl')
    expect(r.dubbi.map((d) => d.scritto)).toEqual(['8x50 gambe', '200 sl'])
  })
})

// Lette dal primo foglio vero (22/12): punto al posto della x, 4 aperto, numerini stampati del quaderno
describe('foglio vero', () => {
  it('punto = per', () => {
    for (const [letto, giusto] of [['4.100 con', '4x100 con'], ['G.50 NoBE', '4x50 NoBE'], ['104.50 3-3-3/c', '4x50 3-3-3/c'], ['16.50 TeC', '16x50 TeC'],
      ['16400 FORU', '400 forte'], ['4.200 M1 NBG', '4x200 mi NEG'], ['2.100', '2x100'], ['8025 PARA', '8x25 PARA']]) {
      expect(testo(letto), letto).toBe(giusto)
    }
    expect(testo('1.500 sl')).toBe('1.500 sl')
    expect(testo('2.10015c,1m')).toBe('2x100 15 c,1m')
    expect(testo('104.503-3-3/c')).toBe('4x50 3-3-3/c')
    expect(testo('18 4.85 REM')).toBe('4x25 REM')
    expect(leggiAllenamento('4·100 sl\n8.25 para\n4x50 rip 2.50').righe.map((r) => [r.ripetizioni, r.distanza, r.ripartenza, r.note]))
      .toEqual([[4, 100, '', ''], [8, 25, '', 'paracadute'], [4, 50, `2'50"`, '']])
  })
  it('appunti di fianco nella riga del lavoro vicino, numerini via', () => {
    const r = (testo, y, lato = false) => ({ testo, y, lato, alta: 40, sicurezza: 1 })
    expect(correggiLettura([r('16.50 tec con', 100), r('attrezzi', 140, true), r('cambi ritmo', 220, true), r('2.100', 240)]).testo)
      .toBe('16x50 tec con attrezzi\n2x100 cambi ritmo')
    expect(aLato([[{ cx: 100, w: 100 }], [{ cx: 110, w: 100 }], [{ cx: 400, w: 80 }], [{ cx: 250, w: 400 }]])).toEqual([false, false, true, false])
    expect(senzaNumerini([{ w: 200, h: 50 }, { w: 180, h: 52 }, { w: 14, h: 15 }, { w: 120, h: 24 }])).toHaveLength(3)
  })
})

describe('dati obbligatori', () => {
  it('dice in quali lavori mancano stile e tipo', () => {
    expect(leggiAllenamento('8x100 sl B1\n4x50 B1\n200 do\n\nRiscaldamento\n400').mancano).toEqual([
      { i: 1, campi: ['stile'] }, { i: 2, campi: ['tipo'] }, { i: 3, campi: ['stile'] }])
    expect(leggiAllenamento('3x(100 + 50) B1 sl').mancano).toEqual([])
  })
})

describe('righe della foto', () => {
  it('rettangolo storto', () => {
    const r = rettangolo([[0, 0], [30, 30], [25, 35], [-5, 5]])
    expect(r.w).toBeCloseTo(42.4, 0)
    expect(r.h).toBeCloseTo(7.1, 0)
    expect(r.ang).toBeCloseTo(Math.PI / 4)
  })
  it('trova due scritte e le mette in ordine', () => {
    const [W, H] = [100, 60]
    const m = new Float32Array(W * H)
    const riempi = (x0, x1, y0, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * W + x] = 1 }
    riempi(60, 90, 11, 17); riempi(10, 40, 10, 16); riempi(10, 50, 40, 46)
    const righe = inRighe(trovaScritte(m, W, H))
    expect(righe.map((r) => r.map((s) => Math.round(s.cx)))).toEqual([[25, 75], [30]])
  })
  it('riga vuota lasciata sul foglio', () => {
    expect(righeVuote([10, 20, 31, 52, 62].map((cy) => [{ cy }]))).toEqual([false, false, true, false])
    expect(righeVuote([[{ cy: 5 }]])).toEqual([])
    expect(correggiLettura([{ testo: 'Risc', sicurezza: 1, vuotaDopo: true }, { testo: '400 sl', sicurezza: 1, vuotaDopo: false }]).testo).toBe('Risc\n\n400 sl')
  })
  it('decodifica: doppioni uniti, segni non ammessi ignorati', () => {
    const passi = [[0, .9, .1, 0], [0, .9, .1, 0], [1, 0, 0, 0], [0, .8, .2, 0], [0, 0, .3, .7]].flat()
    expect(decodifica(passi, 5, 4, [[1, '4'], [2, 'x']]).testo).toBe('44x')
  })
})
