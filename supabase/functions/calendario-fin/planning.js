// Calendario delle gare FIN Lombardia ("Planning online" del comitato): lettura delle pagine, niente rete né database.
// Usato dalla funzione "calendario-fin" e provato da src/lib/fin/calendario.test.js.
// - planning: tabella del mese (una riga = una gara in una piscina in un giorno)
// - dettaglio: vasca, città e chi organizza (il comitato FIN o una società)
// - gruppi: le righe con lo stesso nome a pochi giorni di distanza sono la stessa manifestazione (più piscine, più giorni)
// - comunicato: il comunicato FIN (con i programmi per città) che corrisponde a una manifestazione

export const PLANNING = 'https://portale.federnuoto.lombardia.it/PLN/'
const MESI = { gen: 1, feb: 2, mar: 3, apr: 4, mag: 5, giu: 6, lug: 7, ago: 8, set: 9, ott: 10, nov: 11, dic: 12 }

const MAX_RIGHE = 400 // un mese vero ne ha poche decine: una pagina impazzita non riempie la banca dati

const decodifica = (s = '') => String(s)
  .replace(/&#0?39;|&#8217;|&rsquo;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => (Number(n) < 32 ? ' ' : String.fromCharCode(Number(n)))).replace(/&amp;/g, '&')
const testo = (s = '') => decodifica(String(s).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
const iso = (g, m, a) => `${a}-${String(m).padStart(2, '0')}-${String(g).padStart(2, '0')}`
const ora = (s) => s?.match(/(\d{1,2}):(\d{2})/) ? s.match(/(\d{1,2}):(\d{2})/)[0].padStart(5, '0') : null

// Righe della tabella del planning:
// [{ id, data: 'YYYY-MM-DD', turno1: '09:00' | null, turno2: '15:00' | null, documento, nome, impianto }]
// L'orario "- 15:00" vuol dire solo il secondo turno (pomeriggio), "09:00" solo il primo.
export function leggiPlanning(html = '', base = PLANNING) {
  const corpo = String(html).split(/<tbody[^>]*>/)[1]?.split('</tbody>')[0] || ''
  return corpo.split(/<tr\b/).slice(1).map((r) => {
    const id = r.match(/Id=(\d+)/)?.[1]
    const celle = [...r.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1])
    if (!id || celle.length < 5) return null
    const d = testo(celle[0]).match(/(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})/)
    const mese = d && MESI[d[2].toLowerCase()]
    if (!mese) return null
    const [t1, t2] = testo(celle[1]).split('-')
    const href = celle[2].match(/href="([^"]+)"/)?.[1]
    let documento = null
    try { documento = href ? new URL(decodifica(href).replace(/ /g, '%20'), base) : null } catch { documento = null }
    documento = documento && /^https?:$/.test(documento.protocol) && documento.href.length <= 500 ? documento.href : null // niente "javascript:"
    if (Number(d[1]) < 1 || Number(d[1]) > new Date(Date.UTC(Number(d[3]), mese, 0)).getUTCDate()) return null // 31 febbraio
    return {
      id: Number(id), data: iso(d[1], mese, d[3]), turno1: ora(t1), turno2: ora(t2),
      documento, nome: testo(celle[3]).slice(0, 180), impianto: testo(celle[4]).slice(0, 200),
    }
  }).filter((r) => r && r.nome).slice(0, MAX_RIGHE)
}

// Pagina di dettaglio di una gara: { vasca: 25 | 50 | null, citta: 'Lodi', provincia: 'LO', organizzatore: 'FIN CRL' }
export function leggiDettaglio(html = '') {
  const s = String(html)
  const vasca = Number(s.match(/Vasca:\s*(25|50)\s*m/i)?.[1]) || null
  const impianto = s.split(/Impianto Sportivo/)[1]?.split(/Referente/)[0] || ''
  const luogo = testo(impianto.match(/<div class="fw-medium[^"]*">([\s\S]*?)<\/div>/)?.[1] || '')
  const [, citta, provincia] = luogo.match(/^(.+?)\s*\(([A-Za-z]{2})\)$/) || [null, luogo || null, null]
  const referente = s.split(/>\s*Referente\s*</)[1] || ''
  const organizzatore = testo(referente.match(/<div class="fw-bold[^"]*">([\s\S]*?)<\/div>/)?.[1] || '') || null
  return { vasca, citta: citta ? bella(citta) : null, provincia: provincia ? provincia.toUpperCase() : null, organizzatore }
}
// "SESTO CALENDE" -> "Sesto Calende"
const bella = (s) => s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())

// La gara la organizza il comitato FIN (allora i programmi escono sui comunicati) o una società (trofeo)?
export const delComitato = (organizzatore) => /\bFIN\b|comitato/i.test(organizzatore || '')

// Nome per riconoscere la stessa manifestazione in posti diversi:
// "27-70 Linee Guida 1^ Prova Coppa Los Angeles" e "1^Coppa Los Angeles" -> "1coppalosangeles"
const PAROLE_VUOTE = /\b(linee guida|prova|di|del|della|dei|delle|e|la|il)\b/g
// abbreviazioni usate nel planning ("1^Man. Prov. Esordienti B", "Camp.Reg. Fondo")
const ABBREVIAZIONI = { man: 'manifestazione', prov: 'provinciale', camp: 'campionato', campionati: 'campionato', reg: 'regionale', regionali: 'regionale', es: 'esordienti', cat: 'categoria' }
// la data in fondo al titolo di un comunicato ("... 8 Dicembre 2026", "... 5-6/12") non fa parte del nome
const DATA_IN_FONDO = /\s+\d{1,2}(\s*[-–e]\s*\d{1,2})?(\s*\/\s*\d{1,2}(\s*\/\s*\d{2,4})?|\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)(\s+\d{4})?)\s*$/i
export const senzaData = (s = '') => String(s).replace(DATA_IN_FONDO, '').trim()

// La pagina FIN taglia i titoli lunghi ("... Categoria 8 Dice"): il titolo intero è nel nome del documento allegato
export function titoloIntero(c) {
  const t = c?.titolo || ''
  const d = c?.documento?.nome || ''
  return d.length > t.length && d.toLowerCase().startsWith(t.toLowerCase()) ? d : t
}

export function chiaveNome(nome = '') {
  return senzaData(nome).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/^\s*\d+\s*-\s*\d+\s+/, '') // numero di protocollo del comunicato ("27-70 ")
    .replace(/[^a-z0-9]+/g, ' ').replace(/\b[a-z]+\b/g, (p) => ABBREVIAZIONI[p] || p)
    .replace(PAROLE_VUOTE, ' ').replace(/\s+/g, '')
}

const giorni = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000)

// Ad ogni riga il suo gruppo (stessa manifestazione): stesso nome e al massimo 3 giorni dal primo giorno.
// gruppo = "chiave|primo giorno" (es. "2coppalosangeles|2026-12-05"): lo stesso a ogni lettura.
export function conGruppo(righe = []) {
  const ordinate = [...righe].sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id)
  const aperti = new Map() // chiave -> primo giorno del gruppo aperto
  return ordinate.map((r) => {
    const k = chiaveNome(r.nome)
    let primo = aperti.get(k)
    if (!primo || giorni(primo, r.data) > 3) { primo = r.data; aperti.set(k, primo) }
    return { ...r, gruppo: `${k}|${primo}` }
  })
}

// Il comunicato con i programmi di una manifestazione: stesso nome (o uno contiene l'altro, come
// "Manifestazione Provinciale Esordienti" per le gare "Esordienti A" e "Esordienti B"), uscito nei 30 giorni prima.
export function trovaComunicato(comunicati = [], nome, inizio) {
  const k = chiaveNome(nome)
  const simile = (c) => {
    const kc = chiaveNome(titoloIntero(c))
    return kc && (kc === k || ((k.startsWith(kc) || kc.startsWith(k)) && Math.abs(k.length - kc.length) <= 2))
  }
  return comunicati
    .filter((c) => c.sezioni?.Programmi?.length && c.data && giorni(c.data, inizio) >= 0 && giorni(c.data, inizio) <= 30 && simile(c))
    .sort((a, b) => b.data.localeCompare(a.data))[0] || null
}

// Nome da mostrare per una manifestazione dal titolo del comunicato ("27-70 Linee Guida 1^ Prova X" -> "1^ Prova X")
export const nomeDaComunicato = (titolo = '') => senzaData(titolo.replace(/^\d+-\d+\s+(Linee Guida\s+)?/i, '')) || titolo
