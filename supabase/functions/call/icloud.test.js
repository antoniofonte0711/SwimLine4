import { XMLParser } from 'fast-xml-parser'
import ICAL from 'ical.js'
import { describe, expect, it } from 'vitest'
import { eventiDaIcs, iCloud, icsCall } from './icloud'
import { chiusi } from './orari'

const ADESSO = Date.parse('2027-01-13T10:00:00Z')
const FINE = ADESSO + 30 * 864e5
const ics = (...righe) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...righe, 'END:VCALENDAR'].join('\r\n')
const evento = (...righe) => ['BEGIN:VEVENT', 'UID:a', ...righe, 'END:VEVENT']
const ROMA = ['BEGIN:VTIMEZONE', 'TZID:Europe/Rome', 'BEGIN:STANDARD', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'END:STANDARD', 'BEGIN:DAYLIGHT', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'END:DAYLIGHT', 'END:VTIMEZONE']
const leggi = (testo) => chiusi(eventiDaIcs(ICAL, testo, ADESSO, FINE, 'io@icloud.com'), ADESSO)

describe('calendario Apple', () => {
  it('un impegno settimanale chiude ogni settimana, salvo la data tolta', () => {
    const c = leggi(ics(...ROMA, ...evento('DTSTART;TZID=Europe/Rome:20261207T180000', 'DTEND;TZID=Europe/Rome:20261207T193000', 'RRULE:FREQ=WEEKLY', 'EXDATE;TZID=Europe/Rome:20270125T180000')))
    expect(c).toContain('2027-01-18|18')
    expect(c).toContain('2027-01-18|19')
    expect(c).not.toContain('2027-01-25|18')
  })
  it('giorno intero chiude tutto; "disponibile", annullati e rifiutati no', () => {
    const giorno = ['DTSTART;VALUE=DATE:20270119', 'DTEND;VALUE=DATE:20270120']
    expect(leggi(ics(...evento(...giorno)))).toHaveLength(12)
    for (const no of ['TRANSP:TRANSPARENT', 'STATUS:CANCELLED', 'ATTENDEE;PARTSTAT=DECLINED:mailto:io@icloud.com']) {
      expect(leggi(ics(...evento(...giorno, no)))).toEqual([])
    }
  })
  it('la call scritta si rilegge, con l\'email di chi ha prenotato', () => {
    const inizio = Date.parse('2027-01-14T09:00:00Z')
    const testo = icsCall({ id: 'call2027011410', inizio, fine: inizio + 18e5, titolo: 'Call; Nuoto, Prova', descrizione: 'riga\nriga', organizzatore: 'io@icloud.com', email: 'coach@prova.it', nome: 'Mario "Prova"' })
    const [e] = eventiDaIcs(ICAL, testo, ADESSO, FINE)
    expect(e.email).toBe('coach@prova.it')
    expect(chiusi([e], ADESSO)).toEqual(['2027-01-14|10'])
  })
  it('trova i calendari, legge gli eventi e non sovrascrive una call', async () => {
    const multi = (...r) => `<?xml version="1.0"?><multistatus xmlns="DAV:">${r.join('')}</multistatus>`
    const risposta = (href, prop) => `<response><href>${href}</href><propstat><prop>${prop}</prop><status>HTTP/1.1 200 OK</status></propstat></response>`
    const cal = (nome, tipo = 'VEVENT', classe = '<calendar xmlns="urn:ietf:params:xml:ns:caldav"/>') => `<displayname>${nome}</displayname><resourcetype><collection/>${classe}</resourcetype><supported-calendar-component-set xmlns="urn:ietf:params:xml:ns:caldav"><comp name="${tipo}"/></supported-calendar-component-set>`
    const scritti = new Set()
    const finto = async (url, { method, body, headers }) => {
      expect(headers.Authorization).toBe(`Basic ${btoa('io@icloud.com:pw')}`)
      const r = (testo, status = 207) => ({ status, ok: status < 300, url, text: async () => testo })
      if (method === 'PUT') { if (scritti.has(url)) return r('', 412); scritti.add(url); return r('', 201) }
      if (body.includes('current-user-principal')) return r(multi(risposta('/', '<current-user-principal><href>/1/principal/</href></current-user-principal>')))
      if (body.includes('calendar-home-set')) return r(multi(risposta('/1/principal/', '<calendar-home-set xmlns="urn:ietf:params:xml:ns:caldav"><href xmlns="DAV:">https://p1-caldav.icloud.com/1/calendars/</href></calendar-home-set>')))
      if (method === 'PROPFIND') return r(multi(risposta('/1/calendars/lavoro/', cal('Lavoro')), risposta('/1/calendars/home/', cal('Casa')), risposta('/1/calendars/tasks/', cal('Promemoria', 'VTODO')), risposta('/1/calendars/feste/', cal('Feste', 'VEVENT', '<subscribed/>'))))
      const testo = url.includes('lavoro') ? ics(...evento('DTSTART:20270114T090000Z', 'DTEND:20270114T100000Z')) : ''
      return r(testo ? multi(risposta(`${url}a.ics`, `<calendar-data>${testo}</calendar-data>`)) : multi())
    }
    const icloud = iCloud({ email: 'io@icloud.com', password: 'pw', fetch: finto, ICAL, XMLParser })
    const elenco = await icloud.calendari()
    expect(elenco.map((c) => c.nome)).toEqual(['Lavoro', 'Casa'])
    expect(chiusi(await icloud.eventi(elenco, ADESSO, FINE), ADESSO)).toEqual(['2027-01-14|10'])
    expect(await icloud.eventi([{ ...elenco[0], nome: ' Libero ' }], ADESSO, FINE)).toEqual([])
    expect(icloud.perLeCall(elenco).url).toBe('https://p1-caldav.icloud.com/1/calendars/home/')
    expect(await icloud.crea(elenco[1], 'call1', 'x')).toBe(true)
    expect(await icloud.crea(elenco[1], 'call1', 'x')).toBe(false)
  })
})
