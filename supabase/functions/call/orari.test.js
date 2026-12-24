import { describe, expect, it } from 'vitest'
import { chiuso, chiusi, festivo, istante, ORE, prenotabile } from './orari'
import { ORARI, oreDelGiorno } from '../../../src/lib/presentazione'

const ADESSO = Date.parse('2027-01-13T10:00:00Z') // mercoledì, 11:00 in Italia

describe('orari della call e calendario', () => {
  it('app e funzione hanno gli stessi orari', () => {
    expect(oreDelGiorno()).toEqual(ORE)
  })
  it('le festività nazionali sono chiuse ogni anno, Pasquetta compresa', () => {
    for (const g of ['2027-03-28', '2027-03-29', '2027-04-25', '2027-06-02', '2027-08-15', '2027-10-04', '2027-12-08', '2028-04-17']) expect(festivo(g)).toBe(true)
    expect(festivo('2027-03-30')).toBe(false)
    const marzo = Date.parse('2027-03-20T08:00:00Z')
    expect(prenotabile('2027-03-29', 10, marzo)).toBe(false)
    expect(chiusi([], marzo).filter((c) => c.startsWith('2027-03-29'))).toHaveLength(ORE.length)
  })
  it('ora italiana d\'inverno e d\'estate', () => {
    expect(istante('2027-01-14', 9)).toBe(Date.parse('2027-01-14T08:00:00Z'))
    expect(istante('2027-07-14', 9)).toBe(Date.parse('2027-07-14T07:00:00Z'))
  })
  it('un impegno chiude solo gli orari che tocca', () => {
    const c = chiusi([{ start: { dateTime: '2027-01-14T10:15:00+01:00' }, end: { dateTime: '2027-01-14T12:00:00+01:00' } }], ADESSO)
    expect(c.filter((x) => x.startsWith('2027-01-14'))).toEqual(['2027-01-14|10', '2027-01-14|11'])
  })
  it('un giorno intero "Occupato" chiude tutto; "Disponibile", annullati e rifiutati no', () => {
    const giorno = { start: { date: '2027-01-19' }, end: { date: '2027-01-20' } }
    expect(chiusi([giorno], ADESSO)).toHaveLength(ORE.length)
    expect(chiusi([
      { ...giorno, transparency: 'transparent' },
      { ...giorno, status: 'cancelled' },
      { ...giorno, attendees: [{ self: true, responseStatus: 'declined' }] },
    ], ADESSO)).toEqual([])
  })
  it('preavviso di due ore, niente domenica', () => {
    expect(prenotabile('2027-01-13', 12, ADESSO)).toBe(false)
    expect(prenotabile('2027-01-13', 13, ADESSO)).toBe(true)
    expect(prenotabile('2027-01-17', 10, ADESSO)).toBe(false)
  })
})

describe('orari aperti a mano', () => {
  const occupato = { start: { dateTime: '2027-01-14T00:00:00+01:00' }, end: { dateTime: '2027-01-17T00:00:00+01:00' } }
  it('le 14 del 14, 15 e 16 gennaio restano aperte, il resto no', () => {
    for (const g of ['2027-01-14', '2027-01-15', '2027-01-16']) {
      expect(chiuso(g, 14, [occupato])).toBe(false)
      expect(chiuso(g, 13, [occupato])).toBe(true)
    }
  })
  it('una call già prenotata chiude anche l\'orario aperto a mano', () => {
    const call = { email: 'coach@esempio.it', start: { dateTime: '2027-01-14T14:00:00+01:00' }, end: { dateTime: '2027-01-14T14:30:00+01:00' } }
    expect(chiuso('2027-01-14', 14, [occupato, call])).toBe(true)
  })
})
