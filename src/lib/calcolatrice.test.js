import { describe, expect, it } from 'vitest'
import { INIZIO, premi, schermo, valoreScritto } from './calcolatrice'

// scrive una sequenza di tasti: "69" · "30,5+30,8=" · "1′9" ; * = ×, / = ÷, - = −
const scrivi = (sequenza, s = INIZIO) =>
  [...sequenza].reduce((st, c) => premi(st, { '*': '×', '/': '÷', '-': '−', "'": '′', b: '⌫', A: 'AC' }[c] || c), s)
const vedi = (sequenza) => schermo(scrivi(sequenza))

describe('i numeri sono tempi', () => {
  it('69 si vede 1\'09"00', () => {
    expect(vedi('69').grande).toBe(`1'09"00`)
  })
  it('mentre scrivi i decimali si vede la virgola; col segno diventa tempo', () => {
    expect(vedi('30,5').grande).toBe('30,5')
    expect(vedi('30,').grande).toBe('30,')
    expect(vedi('30,5+').grande).toBe('30"50')
    expect(vedi('6').grande).toBe('6"00')
  })
  it('lo zero è solo 0, senza virgolette', () => {
    expect(vedi('0').grande).toBe('0')
    expect(vedi(',').grande).toBe('0,')
    expect(vedi('30-30=').grande).toBe('0')
  })
  it('con il tasto dei minuti: 1′9 = 1\'09"00, 2′3,1 = 2\'03"10', () => {
    expect(vedi("1'9").grande).toBe(`1'09"00`)
    expect(vedi("2'3,1").grande).toBe(`2'03,1`)
    expect(valoreScritto('2′3,1')).toBe(123.1)
  })
})

describe('i conti', () => {
  it("l'esempio di Antonio: 30,5 + 30,8 + 30,8 + 31 = 2'03\"10", () => {
    const v = vedi('30,5+30,8+30,8+31=')
    expect(v.grande).toBe(`2'03"10`)
    expect(v.sopra).toBe(`30"50 + 30"80 + 30"80 + 31"00`)
  })
  it('sottrazione: 1\'05"30 − 1\'03"80 = 1"50', () => {
    expect(vedi("1'5,3-1'3,8=").grande).toBe('1"50')
  })
  it('dopo × il numero è una quantità: 30,5 × 4 = 2\'02"00', () => {
    expect(vedi('30,5*4').grande).toBe('4')
    expect(vedi('30,5*4=').grande).toBe(`2'02"00`)
  })
  it('media: 2\'03"10 ÷ 4 = 30"78 (arrotondato al centesimo)', () => {
    expect(vedi("2'3,1/4=").grande).toBe('30"78')
  })
  it('prima × e ÷, poi + e −', () => {
    expect(vedi('10+30*2=').grande).toBe(`1'10"00`)
  })
  it('tempo ÷ tempo (col tasto dei minuti) = quante volte ci sta', () => {
    expect(vedi("2'0/'30=").grande).toBe('4')
    expect(vedi("2'0/30=").grande).toBe('4"00') // senza minuti è "diviso 30"
  })
  it('nessun minimo: anche tempi brevi o lunghi', () => {
    expect(vedi('1,5=').grande).toBe('1"50')
    expect(vedi('19,3+18,9=').grande).toBe('38"20')
    expect(vedi("12'35,4=").grande).toBe(`12'35"40`)
  })
  it('percentuali: 1\'00 × 90 % = 54"00 e 1\'00 + 10 % = 1\'06"00', () => {
    expect(vedi("1'0*90%=").grande).toBe('54"00')
    expect(vedi("1'0+10%=").grande).toBe(`1'06"00`)
  })
  it('diviso zero dà errore e poi si riparte', () => {
    expect(vedi('30/0=').grande).toBe('Errore')
    expect(vedi('30/0=5').grande).toBe('5"00')
  })
  it('dopo = si continua dal risultato con un segno, o si riparte con un numero', () => {
    expect(vedi('30+30=+5=').grande).toBe(`1'05"00`)
    expect(vedi('30+30=7').grande).toBe('7"00')
  })
  it('cambiare il segno appena premuto', () => {
    expect(vedi('30+*2=').grande).toBe(`1'00"00`)
  })
  it('il segno premuto resta acceso finché non scrivi il numero dopo', () => {
    expect(vedi('30+').acceso).toBe('+')
    expect(vedi('30+5').acceso).toBeNull()
  })
})

describe('cancellare', () => {
  it('⌫ toglie una cifra, AC tutto', () => {
    expect(vedi('305b').grande).toBe('30"00')
    expect(vedi('30+5A').grande).toBe('0')
  })
  it('al massimo due decimali nei tempi', () => {
    expect(vedi('30,555').grande).toBe('30,55')
  })
})
