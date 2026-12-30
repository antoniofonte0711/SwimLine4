import { applicaPeriodo, meseDi, settimanaDi } from './periodi'
import { BASE } from './tipiLavoro'

// Dal testo del programma della stagione ("14/12 - 20/12 carico", "Gennaio: scarico", "Settimana 3 S") ai periodi del calendario.
// Una riga che non torna finisce in nonCapite: meglio chiedere al coach che segnare la settimana sbagliata.

export const NOMI_MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
const MESE = `(?:${NOMI_MESI.join('|')}|genn|gen|febb|feb|mar|apr|mag|giu|lug|ago|sett(?!i)|set(?!t)|ott|nov|dic)(?![a-z])`
const numeroMese = (m) => NOMI_MESI.findIndex((n) => n.startsWith(m.slice(0, 3))) + 1
const ORDINALI = ['prima', 'seconda', 'terza', 'quarta', 'quinta']

const due = (n) => String(n).padStart(2, '0')
const data = (y, m, g) => `${y}-${due(m)}-${due(g)}`
const esiste = (y, m, g) => m >= 1 && m <= 12 && g >= 1 && g <= new Date(y, m, 0).getDate()
export const piuGiorni = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
const quantiGiorni = (p) => Math.round((Date.parse(p.a) - Date.parse(p.da)) / 864e5) + 1

// L'anno quando non è scritto: quello della stagione in corso (ad agosto si prepara già la prossima)
export function annoDi(m, oggi) {
  const [y, mo] = oggi.split('-').map(Number)
  if (mo === 8) return m >= 8 ? y : y + 1
  const inizio = mo >= 9 ? y : y - 1
  return m >= 9 ? inizio : inizio + 1
}

// I pezzi che contano, nell'ordine in cui sono scritti. Il resto delle parole non interessa.
const REGOLE = [
  [/(\d{1,2})\s?[/.]\s?(\d{1,2})(?:\s?[/.]\s?(\d{4}|\d{2}))?(?!\d)|(\d{1,2})-(\d{1,2})-(20\d\d)(?!\d)/y, (x) => {
    const [g, m, y] = (x[1] ? [x[1], x[2], x[3]] : [x[4], x[5], x[6]]).map((v) => Number(v) || null)
    return g >= 1 && g <= 31 && m >= 1 && m <= 12 ? { k: 'data', g, m, y: y && y < 100 ? 2000 + y : y } : null
  }],
  [new RegExp(`(\\d{1,2})\\s?°?\\s*(?:di\\s+)?(${MESE})\\.?(?:\\s*(20\\d\\d)(?!\\d))?`, 'y'), (x) => ({ k: 'data', g: Number(x[1]), m: numeroMese(x[2]), y: Number(x[3]) || null })],
  // "sett" da solo è la settimana, settembre solo dopo un giorno ("14 sett")
  // "settimana 3", ma non "settimana 14/12", "settimana 14 dic", "settimana 14-20 dic"
  [new RegExp(`(?:settiman[ae]|sett|week)\\.?\\s*(?:n[.°]?\\s*)?(\\d{1,2})(?!\\d|\\s?[/.]\\s?\\d|\\s*${MESE}|\\s*(?:-|al?\\s)\\s*\\d{1,2}(?:\\s?[/.]\\s?\\d|\\s*${MESE}))`, 'y'), (x) => ({ k: 'sett', n: Number(x[1]) })],
  [/(\d{1,2})\s?[aª^°]\s*sett(?:imana)?(?![a-z])/y, (x) => ({ k: 'sett', n: Number(x[1]) })],
  [new RegExp(`(${ORDINALI.join('|')})\\s+settimana`, 'y'), (x) => ({ k: 'sett', n: ORDINALI.indexOf(x[1]) + 1 })],
  [new RegExp(`(?!sett(?!e))(${MESE})\\.?(?:\\s*(20\\d\\d)(?!\\d))?`, 'y'), (x) => ({ k: 'mese', m: numeroMese(x[1]), y: Number(x[2]) || null })],
  [/(?:preparazione|prep)\.?\s*(?:alla\s+|per\s+la\s+)?gar[ae](?![a-z])|pre-?\s?gara(?![a-z])|p\.?g(?![a-z\d'])/y, () => ({ k: 'tipo', tipo: 'PG' })],
  [/(?:scaric(?:o|hi)|tapering|taper|recupero|s)(?![a-z\d'])/y, () => ({ k: 'tipo', tipo: 'S' })],
  [/(?:caric(?:o|hi)|c)(?![a-z\d'])/y, () => ({ k: 'tipo', tipo: 'C' })],
  [/(?:fino\s+)?(?:all?'|al(?![a-z])|a(?![a-z]))|-+|[>→/]/y, () => ({ k: 'fino' })],
  [/(?:dall?'|dal(?![a-z])|da(?![a-z]))/y, () => ({ k: 'dal' })],
  [/(?:e(?![a-z])|[,;&+])/y, () => ({ k: 'e' })],
  [/(\d{1,2})(?!\d)/y, (x) => ({ k: 'num', g: Number(x[1]) })],
]
function pezzi(riga) {
  const t = riga.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’′`]/g, "'").replace(/[–—]/g, '-')
    .replace(/\d+(?:[.,]\d+)?\s*(?:km|metri|m|%|ore|h|volte|allenamenti)(?![a-z])/g, ' ') // "carico 45 km": non sono giorni
    .replace(/(?<![a-z])mar(?:tedi)?\.?\s+(?=\d{1,2}\s?[/.]\s?\d)/g, ' ') // "mar 15/12" è martedì, non marzo
    .replace(/^\s*\d{1,2}\s?[).]\s+(?=\d)/, ' ') // "1) 14/12 ..."
  const trovati = []
  let fine = 0
  for (let i = 0; i < t.length;) {
    let preso = null
    // una parola si guarda solo dal suo inizio, un numero solo dalla sua prima cifra
    const dentro = i > 0 && ((/[a-z]/.test(t[i]) && /[a-z]/.test(t[i - 1])) || (/\d/.test(t[i]) && /\d/.test(t[i - 1])))
    if (!dentro) for (const [r, f] of REGOLE) {
      r.lastIndex = i
      const x = r.exec(t)
      const p = x && f(x)
      if (p) { preso = [p, x[0].length]; break }
    }
    if (!preso) { i++; continue }
    trovati.push({ ...preso[0], attaccato: !t.slice(fine, i).trim() }) // niente fra questo pezzo e quello prima
    i += preso[1]
    fine = i
  }
  return trovati
}

// Unisce i pezzi: "14 fino 20/12" -> un intervallo. Restituisce { cose: [{ k: 'giorni' | 'sett' | 'mese' | 'numero' | 'tipo' }], rotta }
// Ogni cosa ricorda il mese scritto nella riga: quello prima di lei, se no il primo che c'è.
function componi(p) {
  const cose = []
  let rotta = false
  let mese = p.find((x) => x.k === 'mese') || null
  const punto = (x) => x && (x.k === 'data' || x.k === 'num')
  // "14/12 20/12 carico": il trattino non si è letto
  const senzaTrattino = p.filter((x) => x.k === 'data').length === 2 && p.filter((x) => x.k === 'tipo').length === 1
  for (let i = 0; i < p.length; i++) {
    const x = p[i]
    const dopo = p[i + 1]?.k === 'fino' ? p[i + 2] : null
    if (x.k === 'tipo') cose.push(x)
    else if (punto(x) && punto(dopo)) { cose.push({ k: 'giorni', x, y: dopo, mese }); i += 2 }
    else if (x.k === 'data' && senzaTrattino && p[i + 1]?.k === 'data' && p[i + 1].attaccato) cose.push({ k: 'giorni', x, y: p[++i], mese })
    else if (x.k === 'data') {
      if (p[i - 1]?.k === 'dal' || p[i - 1]?.k === 'fino') rotta = true // "dal 14/12" senza la fine, "fino al 20/12" senza l'inizio
      cose.push({ k: 'giorni', x, mese })
    } else if (x.k === 'num') cose.push({ k: 'numero', n: x.g, mese })
    else if (x.k === 'mese') {
      mese = x
      if (dopo?.k === 'mese') { cose.push({ ...x, fine: dopo }); i += 2 } else cose.push(x)
    } else if (x.k === 'sett') {
      const n2 = dopo?.k === 'sett' ? dopo.n : dopo?.k === 'num' ? dopo.g : null
      cose.push({ k: 'sett', n: x.n, fine: n2 ?? x.n, mese })
      if (n2) i += 2
      // "settimane 1, 2 e 3"
      while (p[i + 1]?.k === 'e' && p[i + 2]?.k === 'num') { i += 2; cose.push({ k: 'sett', n: p[i].g, fine: p[i].g, mese }) }
    }
  }
  return { cose, rotta }
}

export const GIORNI = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom']
const GIORNO = '(lun|mar|mer|gio|ven|sab|dom)(?:edi|ato|enica)?(?![a-z])\\.?'
const nudo = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

// "7/12 - 13/12 carico: lun C1, mar B1+A2" -> { resto: "7/12 - 13/12 carico: ", lavori: [{ g: 0, categorie: ['C1'] }], ignoti: [] }
function separaLavori(riga, sigle) {
  const t = riga.replace(/[ìíÌÍ]/g, 'i')
  const una = sigle.map((s) => nudo(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|')
  const inizio = nudo(t).length === t.length ? nudo(t).search(new RegExp(`(?<![a-z])${GIORNO}\\s*[:=]?\\s*(?:${una})(?![a-z\\d])`)) : -1
  if (inizio < 0) return { resto: riga, lavori: [], ignoti: [] }
  const lavori = []
  const ignoti = []
  const pezzi = nudo(t.slice(inizio)).split(new RegExp(`(?<![a-z])${GIORNO}`)).slice(1)
  for (let i = 0; i < pezzi.length; i += 2) {
    const categorie = []
    const resto = pezzi[i + 1].replace(new RegExp(`(?<![a-z\\d])(?:${una})(?![a-z\\d])`, 'g'), (x) => {
      const s = sigle.find((v) => nudo(v) === x)
      if (!categorie.includes(s)) categorie.push(s)
      return ' '
    }).replace(/riposo|[^a-z\d]+/g, ' ').trim()
    if (resto) ignoti.push(`${pezzi[i]} ${resto}`)
    if (categorie.length) lavori.push({ g: GIORNI.indexOf(pezzi[i]), categorie })
  }
  return { resto: riga.slice(0, inizio), lavori, ignoti }
}

// testo -> { trovati: [{ da, a, tipo }], giorni: [{ data, categorie }], nonCapite: [righe],
//   servePrima: le settimane sono numerate e non si sa quando comincia la 1, serveMese: ci sono i giorni ma il mese no }
// primaSettimana = un giorno qualsiasi della settimana 1
export function leggiPeriodi(testo, { oggi, primaSettimana = '', sigle = BASE.map((t) => t.sigla) }) {
  const righe = String(testo || '').split('\n').map((r) => r.trim()).filter(Boolean)
    .filter((r) => !/(?:^|[^\p{L}])(?:s|c|p\.?g)\s*[=:]\s*(?:s?carico|prep)/iu.test(r)) // la legenda "C = carico"
    .map((riga) => { const l = separaLavori(riga, sigle); return { riga, ...l, ...componi(pezzi(l.resto)) } })
  const conSettimane = /(?:^|[^\p{L}])(?:sett(?:iman[ae])?|week)(?!\p{L})/iu.test(testo)
  const tutteSett = righe.flatMap((r) => r.cose.filter((c) => c.k === 'sett' || (c.k === 'numero' && conSettimane && !r.cose.some((q) => q.k === 'giorni'))).map((c) => c.fine ?? c.n))
  const delMese = !tutteSett.some((n) => n > 5) // "Dicembre: settimana 1, 2, 3" ricomincia ogni mese; "settimana 14" no

  const trovati = []
  const nonCapite = []
  const giorni = []
  let servePrima = false
  let serveMese = false
  let titolo = null   // il mese scritto da solo sopra le righe: { m, y }
  let ultima = null   // la fine dell'ultimo periodo letto: "21-27" dopo "14/12 - 20/12"
  let tipoSopra = null // "CARICO" scritto da solo, sotto le date
  let sospese = null  // date senza tipo: può essere nella riga dopo

  const lascia = () => { if (sospese) nonCapite.push(sospese.riga); sospese = null }

  // una cosa scritta -> { da, a } | null (non si capisce) | 'prima' (manca l'inizio della settimana 1)
  function giorniDi(c) {
    const mese = c.mese || titolo
    const anno = (m, y) => y || (mese?.m === m && mese.y) || annoDi(m, oggi)
    if (c.k === 'mese') {
      const y = c.y || annoDi(c.m, oggi)
      const f = c.fine || c
      let yf = f.y || (c.y && f.m >= c.m ? c.y : annoDi(f.m, oggi))
      if (data(yf, f.m, 1) < data(y, c.m, 1)) yf++
      return { da: data(y, c.m, 1), a: meseDi(data(yf, f.m, 1)).a }
    }
    if (c.k === 'sett') {
      if (c.n < 1 || c.fine < c.n || c.fine > 53) return null
      const uno = mese && delMese ? data(anno(mese.m, mese.y), mese.m, 1) : primaSettimana
      if (!uno) return 'prima'
      const lun = settimanaDi(uno).da
      return { da: piuGiorni(lun, (c.n - 1) * 7), a: piuGiorni(lun, c.fine * 7 - 1) }
    }
    let { x, y } = c
    if (!y) {
      const m = x.m || mese?.m
      if (!m) serveMese = true
      if (!m || !esiste(anno(m, x.y), m, x.g)) return null
      return settimanaDi(data(anno(m, x.y), m, x.g)) // un giorno solo = la sua settimana
    }
    // "28-3" senza nessun mese intorno è il 28 marzo
    if (!x.m && !y.m && !mese && !ultima) {
      if (y.g <= 12 && x.g > y.g) return giorniDi({ k: 'giorni', x: { g: x.g, m: y.g } })
      serveMese = true
      return null
    }
    let mx = x.m || (y.m ? (x.g > y.g ? (y.m + 10) % 12 + 1 : y.m) : mese?.m)
    let yx = x.y || null
    if (!mx) {
      const [uy, um, ug] = ultima.split('-').map(Number)
      mx = x.g > ug ? um : um % 12 + 1
      yx = x.g > ug || um < 12 ? uy : uy + 1
    }
    const my = y.m || (y.g >= x.g ? mx : mx % 12 + 1)
    const fineY = y.y || (y.m ? anno(my) : null)
    // l'anno scritto da una parte sola vale per tutte e due, a cavallo di Capodanno si sposta
    const ax = yx || (y.y ? (mx > my ? y.y - 1 : y.y) : anno(mx))
    const ay = y.y || (yx || !fineY ? (my < mx ? ax + 1 : ax) : fineY)
    if (!esiste(ax, mx, x.g) || !esiste(ay, my, y.g)) return null
    return { da: data(ax, mx, x.g), a: data(ay, my, y.g) }
  }

  function segna(quando, tipi, riga, lavori = []) {
    const date = quando.map((c) => giorniDi(c))
    if (date.includes('prima')) { servePrima = true; return }
    if (date.some((g) => !g || g.a < g.da || quantiGiorni(g) > 370)) { nonCapite.push(riga); return }
    if (tipi.length) date.forEach((g, i) => trovati.push({ ...g, tipo: tipi.length === 1 ? tipi[0] : tipi[i] }))
    ultima = date.at(-1).a
    if (!lavori.length) return
    // i lavori dei giorni valgono solo se la riga parla di una settimana sola
    const lun = settimanaDi(date[0].da).da
    if (date.length > 1 || date[0].a > piuGiorni(lun, 6)) nonCapite.push(riga)
    else for (const l of lavori) giorni.push({ data: piuGiorni(lun, l.g), categorie: l.categorie })
  }

  righe.forEach(({ riga, cose, rotta, lavori, ignoti }, n) => {
    nonCapite.push(...ignoti)
    const tipi = cose.filter((c) => c.k === 'tipo').map((c) => c.tipo)
    const mesi = cose.filter((c) => c.k === 'mese')
    let quando = cose.filter((c) => c.k === 'giorni' || c.k === 'sett')
    if (quando.some((c) => c.k === 'giorni')) quando = quando.filter((c) => c.k === 'giorni') // "Settimana 5: 14/12-20/12": valgono le date
    const soli = cose.filter((c) => c.k === 'numero')
    if (!quando.length && soli.length && (tipi.length || tipoSopra || (conSettimane && soli.length > 1))) {
      // "3 S" in una tabella di settimane, o "14 carico" sotto il nome del mese
      if (conSettimane) quando = soli.map((c) => ({ ...c, k: 'sett', fine: c.n }))
      else if (mesi.length || titolo) quando = soli.map((c) => ({ ...c, k: 'giorni', x: { g: c.n } }))
      else { nonCapite.push(riga); return }
    }
    const conGiorni = quando.length > 0
    if (!conGiorni && (tipi.length || mesi.length > 1)) quando = mesi
    if (mesi.length && conGiorni) titolo = mesi.at(-1)

    if (rotta && (tipi.length || quando.length)) { lascia(); nonCapite.push(riga); return }
    if (lavori.length && !quando.length) { lascia(); nonCapite.push(riga); return } // i giorni di quale settimana?
    if (tipi.length && quando.length) {
      lascia()
      tipoSopra = null
      if (tipi.length === 1 || tipi.length === quando.length) segna(quando, tipi, riga, lavori)
      else nonCapite.push(riga)
    } else if (tipi.length) {
      const dopo = righe[n + 1]
      const titoloDiGiorni = dopo && !dopo.cose.some((c) => c.k === 'tipo') && dopo.cose.some((c) => c.k === 'giorni' || c.k === 'sett')
      if (sospese && (tipi.length === 1 || tipi.length === sospese.quando.length)) {
        segna(sospese.quando, tipi, `${sospese.riga} ${riga}`)
        sospese = null
      } else if (!sospese && tipi.length === 1 && titolo?.appena === n - 1 && !titoloDiGiorni) segna([{ ...titolo, k: 'mese' }], tipi, riga)
      else if (tipi.length === 1) { lascia(); tipoSopra = { tipo: tipi[0] } }
      else { lascia(); nonCapite.push(riga) }
    } else if (quando.length) {
      if (lavori.length) { lascia(); segna(quando, tipoSopra ? [tipoSopra.tipo] : [], riga, lavori) }
      else if (tipoSopra) segna(quando, [tipoSopra.tipo], riga)
      else { lascia(); sospese = { quando, riga } }
    } else if (mesi.length) { lascia(); titolo = { ...mesi[0], appena: n } }
  })
  lascia()
  return { trovati, giorni, nonCapite, servePrima, serveMese }
}

// I periodi letti sopra quelli già segnati. Prima i lunghi: "dicembre carico" e "21-27 dicembre scarico" convivono
export const unisciPeriodi = (periodi, trovati) => [...trovati].sort((x, y) => quantiGiorni(y) - quantiGiorni(x))
  .reduce((p, t) => applicaPeriodo(p, t.da, t.a, t.tipo), periodi || [])

// Date insolite per un programma a settimane (non cominciano di lunedì, o durano pochi giorni): spesso un 1 letto 7
export const dateInsolite = (p) => {
  if (p.da.endsWith('-01') && p.a === meseDi(p.a).a) return false
  return settimanaDi(p.da).da !== p.da || quantiGiorni(p) < 5
}

// Letti due volte con tipi diversi, senza che uno stia dentro l'altro: il coach deve scegliere
export const inContrasto = (trovati) => trovati.filter((x) => trovati.some((y) => x.tipo !== y.tipo && x.da <= y.a && y.da <= x.a
  && ((x.da === y.da && x.a === y.a) || !((x.da <= y.da && x.a >= y.a) || (y.da <= x.da && y.a >= x.a)))))
