// Calendario Apple di Antonio via CalDAV (iCloud). Senza Deno né librerie fisse: ICAL (ical.js), XMLParser
// (fast-xml-parser) e fetch arrivano da fuori, così le prove usano un iCloud finto.
const RADICE = 'https://caldav.icloud.com/'
const NS = 'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"'
const lista = (x) => (x === undefined ? [] : Array.isArray(x) ? x : [x])
const basic = (s) => `Basic ${btoa(String.fromCharCode(...new TextEncoder().encode(s)))}`
export const orarioIcs = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, '')

// Gli eventi di un file .ics dentro il periodo, ripetizioni comprese, nella forma usata da orari.js
export function eventiDaIcs(ICAL, ics, da, a, io = '') {
  const radice = new ICAL.Component(ICAL.parse(ics))
  for (const zona of radice.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(zona)
  const vevent = radice.getAllSubcomponents('vevent')
  const eccezioni = vevent.filter((v) => v.hasProperty('recurrence-id'))
  // le voci X- arrivano così come sono scritte nel file: si toglie la protezione messa da pulito()
  const nostra = (v, nome) => String(v.getFirstPropertyValue(`x-swimline-${nome}`) || '').replace(/\\([\\;,nN])/g, (_, c) => (/n/i.test(c) ? '\n' : c))
  const uno = (v, inizio, fine) => {
    const tempo = (t) => (t.isDate ? { date: t.toString() } : { dateTime: t.toJSDate().toISOString() })
    const rifiutato = v.getAllProperties('attendee').some((p) => String(p.getFirstValue()).toLowerCase() === `mailto:${io}` && p.getParameter('partstat') === 'DECLINED')
    return {
      start: tempo(inizio), end: tempo(fine),
      status: String(v.getFirstPropertyValue('status') || '').toLowerCase(),
      transparency: String(v.getFirstPropertyValue('transp') || '').toLowerCase(),
      attendees: rifiutato ? [{ self: true, responseStatus: 'declined' }] : [],
      email: nostra(v, 'email'),
      da: inizio.toJSDate().getTime(), a: fine.toJSDate().getTime(),
      // consulenza (consulenza.js): prenotazione, scelta e, finché non è pagata, la scadenza
      ...(v.getFirstPropertyValue('x-swimline-pren') ? {
        pren: String(v.getFirstPropertyValue('x-swimline-pren')),
        scelta: String(v.getFirstPropertyValue('x-swimline-scelta')),
        nome: nostra(v, 'nome'),
        squadra: nostra(v, 'squadra'),
        telefono: nostra(v, 'telefono'),
        giorno: String(v.getFirstPropertyValue('x-swimline-giorno')),
        ora: Number(v.getFirstPropertyValue('x-swimline-ora')),
        n: Number(v.getFirstPropertyValue('x-swimline-n')),
        attesa: Number(v.getFirstPropertyValue('x-swimline-attesa')) || 0,
      } : {}),
    }
  }
  const tutti = []
  for (const v of vevent.filter((x) => !x.hasProperty('recurrence-id'))) {
    const evento = new ICAL.Event(v, { exceptions: eccezioni.filter((x) => x.getFirstPropertyValue('uid') === v.getFirstPropertyValue('uid')) })
    if (!evento.isRecurring()) { tutti.push(uno(v, evento.startDate, evento.endDate)); continue }
    const giro = evento.iterator()
    for (let t = giro.next(), n = 0; t && n < 5000; t = giro.next(), n++) {
      if (t.toJSDate().getTime() > a) break
      const d = evento.getOccurrenceDetails(t)
      tutti.push(uno(d.item.component, d.startDate, d.endDate))
    }
  }
  // occorrenze spostate di una serie che non è arrivata intera
  if (!vevent.some((x) => !x.hasProperty('recurrence-id'))) {
    for (const v of eccezioni) { const e = new ICAL.Event(v); tutti.push(uno(v, e.startDate, e.endDate)) }
  }
  // un giorno di margine: gli eventi "tutto il giorno" non hanno un fuso
  return tutti.filter((e) => e.a > da - 864e5 && e.da < a + 864e5)
}

export function iCloud({ email, password, fetch, ICAL, XMLParser }) {
  const xml = new XMLParser({ removeNSPrefix: true, ignoreAttributes: false, parseTagValue: false })
  const chiedi = (url, method, headers = {}, body) =>
    fetch(url, { method, body, headers: { Authorization: basic(`${email}:${password}`), ...headers } })

  async function dav(url, method, depth, body) {
    const r = await chiedi(url, method, { Depth: depth, 'Content-Type': 'application/xml; charset=utf-8' }, `<?xml version="1.0" encoding="utf-8"?>${body}`)
    if (r.status !== 207) throw new Error(`icloud ${method} ${r.status}`)
    return lista(xml.parse(await r.text()).multistatus?.response).map((x) => ({
      url: new URL(x.href, r.url || url).href,
      prop: Object.assign({}, ...lista(x.propstat).filter((p) => String(p.status).includes(' 200 ')).map((p) => p.prop)),
    }))
  }
  const proprieta = async (url, nome) =>
    (await dav(url, 'PROPFIND', '0', `<d:propfind ${NS}><d:prop>${nome}</d:prop></d:propfind>`))[0]?.prop

  // I calendari di Antonio (non i promemoria, non quelli in abbonamento come le festività)
  async function calendari() {
    const principale = (await proprieta(RADICE, '<d:current-user-principal/>'))?.['current-user-principal']?.href
    if (!principale) throw new Error('icloud principale')
    const utente = new URL(principale, RADICE).href
    const casa = (await proprieta(utente, '<c:calendar-home-set/>'))?.['calendar-home-set']?.href
    if (!casa) throw new Error('icloud calendari')
    const tutti = await dav(new URL(casa, utente).href, 'PROPFIND', '1',
      `<d:propfind ${NS}><d:prop><d:displayname/><d:resourcetype/><c:supported-calendar-component-set/></d:prop></d:propfind>`)
    return tutti
      .filter((x) => x.prop.resourcetype && 'calendar' in x.prop.resourcetype)
      .filter((x) => lista(x.prop['supported-calendar-component-set']?.comp).some((c) => c['@_name'] === 'VEVENT'))
      .map((x) => ({ url: x.url.endsWith('/') ? x.url : `${x.url}/`, nome: String(x.prop.displayname || '') }))
  }

  // Gli eventi del calendario chiamato "Libero" non chiudono orari
  async function eventi(tutti, da, a) {
    const elenco = tutti.filter((c) => c.nome.trim().toLowerCase() !== 'libero')
    const corpo = `<c:calendar-query ${NS}><d:prop><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT"><c:time-range start="${orarioIcs(da)}" end="${orarioIcs(a)}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`
    const risposte = await Promise.all(elenco.map((cal) => dav(cal.url, 'REPORT', '1', corpo)))
    return risposte.flat().filter((x) => x.prop['calendar-data'])
      .flatMap((x) => eventiDaIcs(ICAL, String(x.prop['calendar-data']), da, a, email.toLowerCase()).map((e) => ({ ...e, url: x.url })))
  }

  // Dove finiscono le call: il calendario chiamato "SwimLine" se c'è, altrimenti quello principale
  const perLeCall = (elenco) => elenco.find((c) => c.nome.toLowerCase() === 'swimline')
    || elenco.find((c) => c.url.endsWith('/home/')) || elenco[0]

  // false = quell'orario ha già una call (il nome del file è fisso per giorno e ora)
  async function crea(calendario, id, ics) {
    const r = await chiedi(`${calendario.url}${id}.ics`, 'PUT', { 'Content-Type': 'text/calendar; charset=utf-8', 'If-None-Match': '*' }, ics)
    if (r.status === 412) return false
    if (!r.ok) throw new Error(`icloud PUT ${r.status}`)
    return true
  }

  async function cambia(url, ics) {
    const r = await chiedi(url, 'PUT', { 'Content-Type': 'text/calendar; charset=utf-8' }, ics)
    if (!r.ok) throw new Error(`icloud PUT ${r.status}`)
  }

  async function cancella(url) {
    const r = await chiedi(url, 'DELETE')
    if (!r.ok && r.status !== 404) throw new Error(`icloud DELETE ${r.status}`)
  }

  return { calendari, eventi, perLeCall, crea, cambia, cancella }
}

const pulito = (s) => String(s).replace(/\\/g, '\\\\').replace(/\r?\n|\r/g, '\\n').replace(/[;,]/g, '\\$&')
const piega = (riga) => riga.match(/.{1,70}/gu).join('\r\n ')

// Il file .ics della call: con l'invito per il coach e un avviso 30 minuti prima per Antonio
export function icsCall({ id, inizio, fine, titolo, descrizione, organizzatore, email, nome, invito = true, extra = {} }) {
  const cn = String(nome).replace(/["\r\n;:,]/g, ' ')
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SwimLine4//Call//IT',
    'BEGIN:VEVENT', `UID:${id}@swimline4`, `DTSTAMP:${orarioIcs(Date.now())}`,
    `DTSTART:${orarioIcs(inizio)}`, `DTEND:${orarioIcs(fine)}`,
    `SUMMARY:${pulito(titolo)}`, `DESCRIPTION:${pulito(descrizione)}`,
    `ORGANIZER;CN=Antonio:mailto:${organizzatore}`,
    ...(invito ? [`ATTENDEE;CN="${cn}";ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${email.replace(/[\r\n;,"<>]/g, '')}`] : []),
    `X-SWIMLINE-EMAIL:${pulito(email)}`,
    ...Object.entries(extra).map(([k, v]) => `X-SWIMLINE-${k}:${pulito(v)}`),
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Call SwimLine4', 'TRIGGER:-PT30M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map((r) => (r ? piega(r) : r)).join('\r\n')
}
