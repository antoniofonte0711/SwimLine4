import { describe, expect, it } from 'vitest'
import { chiusi, FESTIVI, istante, ORE, prenotabile } from './orari'
import { ORARI, oreDelGiorno } from '../../../src/lib/presentazione'

const ADESSO = Date.parse('2027-01-13T10:00:00Z') // mercoledì, 11:00 in Italia

describe('orari della call e calendario', () => {
  it('app e funzione hanno gli stessi orari e festivi', () => {
    expect(oreDelGiorno()).toEqual(ORE)
    expect(ORARI.festivi).toEqual(FESTIVI)
  })
  it('ora italiana d\'inverno e d\'estate', () => {
    expect(istante('2027-01-14', 9)).toBe(Date.parse('2027-01-14T08:00:00Z'))
    expect(istante('2027-07-14', 9)).toBe(Date.parse('2027-07-14T07:00:00Z'))
  })
  it('un impegno chiude solo gli orari che tocca', () => {
    const c = chiusi([{ start: { dateTime: '2027-01-14T10:15:00+01:00' }, end: { dateTime: '2027-01-14T12:00:00+01:00' } }], ADESSO)
    expect(c).toEqual(['2027-01-14|10', '2027-01-14|11'])
  })
  it('un giorno intero "Occupato" chiude tutto; "Disponibile", annullati e rifiutati no', () => {
    const giorno = { start: { date: '2027-01-15' }, end: { date: '2027-01-16' } }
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
