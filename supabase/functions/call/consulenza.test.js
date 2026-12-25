import { XMLParser } from 'fast-xml-parser'
import ICAL from 'ical.js'
import { describe, expect, it } from 'vitest'
import { conferma, oreTotali, orariScelti, SCELTE, stato, tieni } from './consulenza'
import { eventiDaIcs, iCloud } from './icloud'
import { chiusi } from './orari'
import { CONSULENZA, PIU_CALL } from '../../../src/lib/presentazione'

const ADESSO = Date.parse('2027-01-13T08:00:00Z') // mercoledì
const dati = { nome: 'Mario Prova', email: 'coach@prova.it', squadra: 'Nuoto; Prova', telefono: '' }

// un calendario in memoria con la stessa forma di iCloud()
function finto() {
  const file = new Map()
  const { perLeCall } = iCloud({ email: 'io@icloud.com', password: 'x', fetch: null, ICAL, XMLParser })
  return {
    file,
    perLeCall,
    crea: async (cal, id, ics) => (file.has(`${cal.url}${id}.ics`) ? false : !!file.set(`${cal.url}${id}.ics`, ics)),
    cambia: async (url, ics) => { file.set(url, ics) },
    cancella: async (url) => { file.delete(url) },
    tutti: () => [...file].flatMap(([url, ics]) => eventiDaIcs(ICAL, ics, ADESSO - 864e5, ADESSO + 40 * 864e5).map((e) => ({ ...e, url }))),
  }
}
const chiedi = (c, scelta, slot, extra = {}) => tieni({
  icloud: c, elenco: [{ url: '/c/', nome: 'SwimLine' }], tutti: c.tutti(), dati, scelta, slot, organizzatore: 'io@icloud.com', id: 'pren_a', adesso: ADESSO, ...extra,
})

describe('consulenza pagata', () => {
  it('le scelte sono quelle in vendita', () => {
    expect(Object.keys(SCELTE)).toEqual([...CONSULENZA.map((c) => `ore${c.ore}`), ...PIU_CALL.map((c) => `call${c.call}`)])
    expect([oreTotali('ore3'), oreTotali('call4'), oreTotali('boh')]).toEqual([3, 4, undefined])
  })
  it('accetta solo orari giusti: quante call, entro una settimana, dentro la giornata', () => {
    const a = { giorno: '2027-01-18', ora: 10 }, b = { giorno: '2027-01-20', ora: 10 }
    expect(orariScelti('call2', [a, b], ADESSO)).toHaveLength(2)
    expect(orariScelti('call2', [a], ADESSO)).toBeNull()
    expect(orariScelti('call2', [a, a], ADESSO)).toBeNull()
    expect(orariScelti('call2', [a, { giorno: '2027-01-25', ora: 10 }], ADESSO)).toBeNull()
    expect(orariScelti('ore3', [{ giorno: '2027-01-18', ora: 19 }], ADESSO)).toBeNull()
  })
  it('tiene tutte le ore per 30 minuti, senza invito; dopo il pagamento diventa call con invito', async () => {
    const c = finto()
    expect(await chiedi(c, 'ore2', [{ giorno: '2027-01-18', ora: 10 }])).toEqual({ id: 'pren_a' })
    const [ics] = c.file.values()
    expect(ics).toContain('Da pagare')
    expect(ics).not.toContain('ATTENDEE')
    expect(chiusi(c.tutti(), ADESSO)).toEqual(expect.arrayContaining(['2027-01-18|10', '2027-01-18|11']))
    expect(chiusi(c.tutti(), ADESSO + 31 * 60000)).not.toContain('2027-01-18|10')
    expect(stato(c.tutti(), 'pren_a').confermata).toBe(false)

    const paga = (ore) => conferma({ icloud: c, tutti: c.tutti(), id: 'pren_a', ore, organizzatore: 'io@icloud.com' })
    expect(await paga(1)).toMatchObject({ errore: 'importo' })
    expect(await paga(2)).toEqual({ ok: true })
    const [dopo] = c.file.values()
    expect(dopo).toContain('ATTENDEE')
    expect(dopo).not.toContain('Da pagare')
    expect(stato(c.tutti(), 'pren_a')).toEqual({ confermata: true, quando: [{ giorno: '2027-01-18', ora: 10, ore: 2 }] })
    expect(await paga(2)).toEqual({ ok: true })
    expect(chiusi(c.tutti(), ADESSO + 31 * 60000)).toContain('2027-01-18|11')
  })
  it('non dà un orario già tenuto da un altro, ma chi ci riprova si libera il suo', async () => {
    const c = finto()
    await chiedi(c, 'ore1', [{ giorno: '2027-01-18', ora: 10 }])
    const altro = { id: 'pren_b', dati: { ...dati, email: 'altro@prova.it' } }
    expect(await chiedi(c, 'ore2', [{ giorno: '2027-01-18', ora: 9 }], altro)).toMatchObject({ errore: 'occupato' })
    expect(await chiedi(c, 'ore2', [{ giorno: '2027-01-18', ora: 9 }], { id: 'pren_c', prima: 'pren_a' })).toEqual({ id: 'pren_c' })
    expect(c.file.size).toBe(1)
  })
  it('la sola email non basta per togliere gli orari tenuti da un altro', async () => {
    const c = finto()
    await chiedi(c, 'ore1', [{ giorno: '2027-01-18', ora: 10 }])
    expect(await chiedi(c, 'ore1', [{ giorno: '2027-01-19', ora: 10 }], { id: 'pren_b' })).toEqual({ id: 'pren_b' })
    expect(stato(c.tutti(), 'pren_a').quando).toHaveLength(1)
    // se il nuovo orario è occupato, quello di prima resta
    expect(await chiedi(c, 'ore1', [{ giorno: '2027-01-19', ora: 10 }], { id: 'pren_c', prima: 'pren_a' })).toMatchObject({ errore: 'occupato' })
    expect(stato(c.tutti(), 'pren_a').quando).toHaveLength(1)
  })
  it('pagato in ritardo: non si scrive sopra a chi ha preso l\'orario, ma se è libero va bene', async () => {
    const c = finto()
    const tardi = ADESSO + 40 * 60000
    const paga = (id) => conferma({ icloud: c, tutti: c.tutti(), id, ore: 1, organizzatore: 'io@icloud.com', adesso: tardi })
    await chiedi(c, 'ore1', [{ giorno: '2027-01-18', ora: 10 }])
    await chiedi(c, 'ore1', [{ giorno: '2027-01-19', ora: 10 }], { id: 'pren_libera' })
    await chiedi(c, 'ore1', [{ giorno: '2027-01-18', ora: 10 }], { id: 'pren_b', adesso: tardi - 60000 })
    expect(await paga('pren_a')).toEqual({ errore: 'occupato', status: 409 })
    expect(await paga('pren_libera')).toEqual({ ok: true })
    expect(await paga('pren_b')).toEqual({ ok: true })
  })
  it('nomi con virgole e punti e virgola restano com\'erano dopo il pagamento', async () => {
    const c = finto()
    await chiedi(c, 'ore1', [{ giorno: '2027-01-18', ora: 10 }], { dati: { ...dati, nome: 'Rossi, Mario' } })
    expect(c.tutti()[0]).toMatchObject({ nome: 'Rossi, Mario', squadra: 'Nuoto; Prova', email: 'coach@prova.it' })
  })
})
