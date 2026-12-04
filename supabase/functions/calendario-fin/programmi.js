// Trovare e leggere i programmi FIN di una manifestazione, anche quando il nome non è scritto uguale.
// Usato da lavoro.js (primo caricamento) e da ricontrollo.js (il giorno prima della gara).
import { chiaveNome, senzaData, titoloIntero, trovaComunicato } from './planning.js'
import { unisciOrari } from './leggi.js'
import { cercaAtleti } from './abbina.js'

const giorni = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000)
const solo = (s) => String(s || '').normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
const VUOTE = ['linee', 'guida', 'prova', 'di', 'del', 'della', 'dei', 'delle', 'e', 'la', 'il', 'in']
const ABBREVIATE = { man: 'manifestazione', prov: 'provinciale', camp: 'campionato', campionati: 'campionato', reg: 'regionale', regionali: 'regionale', es: 'esordienti', cat: 'categoria' }
export const paroleNome = (s) => senzaData(String(s || '').replace(/^\s*\d+\s*-\s*\d+\s+/, '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .split(/[^a-z]+/).map((p) => ABBREVIATE[p] || p).filter((p) => p.length > 1 && !VUOTE.includes(p))
const numeroProva = (s) => String(s || '').replace(/^\s*\d+\s*-\s*\d+\s+(Linee Guida\s+)?/i, '').match(/^\s*(\d{1,2})\s*[\^°]/)?.[1] || null

// quanta parte delle parole del nome della gara sta nel titolo del comunicato (0..1)
export function somiglianza(nome, titolo) {
  const a = paroleNome(nome)
  const b = new Set(paroleNome(titolo))
  const n1 = numeroProva(nome)
  const n2 = numeroProva(titolo)
  if (!a.length || (n1 && n2 && n1 !== n2)) return 0
  return a.filter((p) => b.has(p)).length / a.length
}

// Le linee guida parlano di questa gara? (almeno un giorno uguale in una delle sue città)
function stesseDate(calendario, man) {
  const date = new Set(man.eventi.map((e) => e.data))
  const citta = man.eventi.map((e) => solo(e.citta)).filter(Boolean)
  return Object.entries(calendario || {}).some(([c, v]) => (!citta.length || citta.some((x) => x === solo(c) || x.includes(solo(c)) || solo(c).includes(x)))
    && v.gare.some((g) => date.has(g.data)))
}
const haGare = (calendario) => Object.values(calendario || {}).some((v) => v.gare.length)

// -> { com, modo: 'nome' | 'date' } | { dubbi: [titoli] } | null
// Prima per nome (scartando quello con date di un'altra gara); se non basta, si guardano date e piscine
// scritte nelle linee guida dei comunicati recenti. Se restano due possibilità non si sceglie a caso.
export async function cercaComunicato(comunicati, man, leggiDocumento) {
  const perNome = trovaComunicato(comunicati, man.nome, man.inizio)
  if (perNome) {
    const cal = perNome.documento?.url ? await leggiDocumento(perNome.documento.url, 'linee') : null
    if (!cal || !haGare(cal) || stesseDate(cal, man)) return { com: perNome, modo: 'nome' }
  }
  if (man.eventi.every((e) => e.livello === 'societa')) return null // i trofei non escono sui comunicati
  const buoni = []
  for (const c of comunicati) {
    if (c === perNome || !c.sezioni?.Programmi?.length || !c.documento?.url || !c.data) continue
    const prima = giorni(c.data, man.inizio)
    if (prima < 0 || prima > 45) continue
    const voto = somiglianza(man.nome, titoloIntero(c))
    if (voto < 0.5) continue
    if (stesseDate(await leggiDocumento(c.documento.url, 'linee'), man)) buoni.push({ c, voto })
  }
  if (!buoni.length) return null
  buoni.sort((a, b) => b.voto - a.voto)
  if (buoni.length > 1 && buoni[0].voto === buoni[1].voto) return { dubbi: buoni.map((b) => titoloIntero(b.c)) }
  return { com: buoni[0].c, modo: 'date' }
}

const lettera = (s) => String(s || '').match(/esordienti\s+([ab])\b/i)?.[1].toLowerCase() || null

// Legge i programmi di tutte le città e cerca gli atleti.
// -> { perCitta: [{ citta, url, impianto, trovati }], rotti: [cosa non si legge], lette: [città lette] }
export async function leggiProgrammi(com, man, atleti, leggiDocumento) {
  const linee = com.documento?.url ? await leggiDocumento(com.documento.url, 'linee') : {}
  const calendario = linee || {}
  const rotti = linee ? [] : ['linee guida (date e orari)']
  const perCitta = []
  const lette = []
  for (const p of com.sezioni.Programmi) {
    if (!linee) break // senza date non si carica niente
    // "LODI - Esordienti B" in una gara "Esordienti A": non è il nostro programma
    if (lettera(man.nome) && lettera(p.nome) && lettera(man.nome) !== lettera(p.nome)) continue
    const gare = await leggiDocumento(p.url, 'programma')
    if (!gare) { rotti.push(p.nome); continue }
    // la città può stare dentro un'etichetta più lunga
    const chiave = Object.keys(calendario).filter((c) => solo(p.nome).includes(solo(c))).sort((a, b) => b.length - a.length)[0]
    const cal = chiave ? calendario[chiave] : null
    const citta = chiave || p.nome.split(/\s+-\s+/)[0]
    let conOrari = unisciOrari(gare, cal)
    // gara di un solo giorno: la data si sa anche se nelle linee guida non si trova
    if (man.inizio === man.fine) conOrari = conOrari.map((g) => (g.data ? g : { ...g, data: man.inizio }))
    const trovati = cercaAtleti(conOrari, atleti)
    if (trovati.some((t) => t.societa.some((s) => s.gare.some((g) => !g.data)))) { rotti.push(`${p.nome} (senza date)`); continue }
    lette.push(citta)
    if (trovati.length) perCitta.push({ citta, url: p.url, impianto: cal?.impianto || null, trovati })
  }
  return { perCitta, rotti, lette }
}

export { chiaveNome }
