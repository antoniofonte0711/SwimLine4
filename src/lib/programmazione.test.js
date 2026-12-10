import { describe, expect, it } from 'vitest'
import { SUBITO, momentoDa, momentoSpostato, orarioTesto, orarioValido, programmato, sceltaCompleta, sceltaDa, statoPiano } from './programmazione.js'

const adesso = new Date('2026-12-10T12:00:00')
const locale = (s) => new Date(s).toISOString()

describe('programmazione degli allenamenti', () => {
  it('subito = nessun momento salvato', () => {
    expect(momentoDa(SUBITO, '2026-12-14')).toBeNull()
    expect(sceltaDa(null, '2026-12-14')).toEqual(SUBITO)
  })

  it('la sera prima e il giorno stesso seguono il giorno dell\'allenamento', () => {
    const prima = { modo: 'prima', ora: '18:00' }
    expect(momentoDa(prima, '2026-12-14')).toBe(locale('2026-12-13T18:00:00'))
    expect(momentoDa(prima, '2027-01-01')).toBe(locale('2026-12-31T18:00:00'))
    expect(momentoDa({ modo: 'stesso', ora: '06:30' }, '2026-12-14')).toBe(locale('2026-12-14T06:30:00'))
  })

  it('una data scelta a mano vale uguale per tutti i giorni', () => {
    const s = { modo: 'data', data: '2026-12-27', ora: '20:00' }
    expect(momentoDa(s, '2027-01-04')).toBe(momentoDa(s, '2027-01-20'))
  })

  it('dal momento salvato si ritrova la scelta, anche col cambio dell\'ora legale', () => {
    for (const [s, g] of [
      [{ modo: 'prima', ora: '18:00' }, '2027-03-29'],
      [{ modo: 'stesso', ora: '06:00' }, '2027-03-28'],
      [{ modo: 'data', data: '2026-12-01', ora: '09:15' }, '2026-12-14'],
    ]) expect(sceltaDa(momentoDa(s, g), g)).toEqual(s)
  })

  it('senza ora o data la scelta non è completa', () => {
    expect(sceltaCompleta({ modo: 'prima', ora: '' })).toBe(false)
    expect(sceltaCompleta({ modo: 'data', data: '', ora: '10:00' })).toBe(false)
    expect(sceltaCompleta(SUBITO)).toBe(true)
  })

  it('programmato solo se pubblicato alla squadra e il momento deve ancora arrivare', () => {
    const base = { pubblicato: true, visibilita: 'squadra', visibile_dal: locale('2026-12-13T18:00:00') }
    expect(programmato(base, adesso)).toBe(true)
    expect(statoPiano(base, adesso)).toBe('Programmato')
    expect(statoPiano(base, new Date('2026-12-13T18:01:00'))).toBe('Pubblicato')
    expect(programmato({ ...base, pubblicato: false }, adesso)).toBe(false)
    expect(programmato({ ...base, visibilita: 'coach' }, adesso)).toBe(false)
    expect(statoPiano({ ...base, visibile_dal: null }, adesso)).toBe('Pubblicato')
  })

  it('orario fisso della squadra: solo il giorno stesso o la sera prima, con un\'ora vera', () => {
    expect(orarioValido({ modo: 'stesso', ora: '14:30' })).toBe(true)
    expect(orarioValido({ modo: 'prima', ora: '18:00' })).toBe(true)
    expect(orarioValido({ modo: 'stesso', ora: '' })).toBe(false)
    expect(orarioValido({ modo: 'stesso', ora: '25:00' })).toBe(false)
    expect(orarioValido({ modo: 'data', data: '2026-12-27', ora: '20:00' })).toBe(false)
    expect(orarioValido(null)).toBe(false)
    expect(orarioTesto({ modo: 'stesso', ora: '14:30' })).toBe('il giorno stesso alle 14:30')
  })

  it('spostando il giorno la programmazione in attesa lo segue', () => {
    const piano = { data: '2026-12-14', visibile_dal: locale('2026-12-13T18:00:00') }
    expect(momentoSpostato(piano, '2026-12-16', adesso)).toBe(locale('2026-12-15T18:00:00'))
    // data scelta a mano: resta quella
    expect(momentoSpostato({ data: '2026-12-14', visibile_dal: locale('2026-12-11T18:00:00') }, '2026-12-16', adesso)).toBeUndefined()
    // già visibile agli atleti: non si nasconde di nuovo
    expect(momentoSpostato({ data: '2026-12-10', visibile_dal: locale('2026-12-09T18:00:00') }, '2026-12-16', adesso)).toBeUndefined()
  })
})
