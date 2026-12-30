// La lettura della scrittura a mano scambia segni simili: x con 8 o p, l con 1, 5 con S, 0 con O.
// Qui si rimettono a posto dove il nuoto lascia una sola possibilità ("8450 gambe" = 8x50 gambe).
// Regola: se cambia un numero, il coach lo vede scritto e lo controlla.

const VASCHE = '(?:25|50|75|100|125|150|200|250|300|400|500|600|800)'
const PAROLE = ['riscaldamento', 'attivazione', 'defaticamento', 'sciolto', 'tecnica', 'gambe', 'ipossia', 'dorso', 'farfalla',
  'delfino', 'misti', 'libero', 'stile', 'ripartenza', 'recupero', 'forte', 'piano', 'scelta', 'braccia', 'progressivo', 'totale']

function distanza(a, b) {
  let d = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const n = [i]
    for (let j = 1; j <= b.length; j++) n[j] = Math.min(d[j] + 1, n[j - 1] + 1, d[j - 1] + (a[i - 1] !== b[j - 1]))
    d = n
  }
  return d[b.length]
}
// "scioHo", "ra+ecnica" -> la parola del nuoto più vicina, solo se è vicina davvero e una sola
export function parolaVicina(p, parole = PAROLE) {
  const q = p.toLowerCase()
  if (parole.includes(q)) return p
  const max = q.length >= 7 ? 2 : 1
  const vicine = parole.map((x) => [distanza(q, x), x]).filter(([d]) => d <= max).sort((a, b) => a[0] - b[0])
  return vicine.length && vicine[0][0] !== vicine[1]?.[0] ? vicine[0][1] : p
}
const cifre = (s) => s.replace(/[oOQ]/g, '0').replace(/[sS]/g, '5').replace(/[lI|i/]/g, '1').replace(/[zZ]/g, '2')
const LETTERE_CIFRE = '\\doOQsSlI|iZz'

// Una riga letta -> { testo, numeri: true se è cambiato un numero dell'allenamento }
export function correggiRiga(letta) {
  let numeri = false
  let t = letta.replace(/[×*]/g, 'x').replace(/[’′`]/g, "'").replace(/″/g, '"').replace(/\s+/g, ' ').trim()

  t = t.replace(/^(\p{L}{3,})(?=\d{2,}|\dx)/u, '$1 ') // "Risc300sl"
  t = t.replace(/^[bG](?=\s?[xX]\s?\d)/, () => { numeri = true; return '6' })
  t = t.replace(/(dorso|rana|farfalla|delfino|misti|libero|stile)(?=sciolto|tecnica|gambe)/gi, '$1 ')
  // numeri con la O al posto dello zero: "5oo", "30O", "50d0"
  t = t.replace(/(?<![\p{L}\d'])[1-9][\doO]{1,3}(?![\p{L}\d])/gu, (n) => n.replace(/o/gi, '0')).replace(/(\d)d0(?!\d)/gi, '$1do')
  t = t.replace(/(?<!\p{L})[rv][iu1l|]p(?=\s|\d|$)/giu, 'rip')
  // "4·100" = 4x100. Il 4 aperto si legge spesso G o S; davanti può restare il numerino stampato del quaderno ("104.50")
  // il punto è il modo normale di scrivere: è un dubbio solo se il numero davanti è stato indovinato o è insolito
  t = t.replace(new RegExp(`^(?:1\\d(?=[2-9GS]\\s?[.:°]))?([2-9GS]|[1-3]\\d)\\s?[.:°]\\s?(${VASCHE})(?:(?!\\d)|(?=\\d{1,2}[-\\p{L}]))`, 'u'), (tutto, n, d) => {
    if (/[GS]/.test(n) || /^1\d[2-9GS]/.test(tutto) || [11, 13, 14, 15, 17, 18, 19].includes(Number(n))) numeri = true
    return `${/[GS]/.test(n) ? 4 : n}x${d} `
  })
  // il 2 letto 8 ("4.85" = 4x25: 85 metri non esistono), col numerino davanti
  t = t.replace(/^(?:1\d\s+)?([2-9])\s?[.:°]\s?85(?!\d)/, (_, n) => { numeri = true; return `${n}x25` })
  // "16400 forte": il numerino attaccato a una distanza che così non esiste
  t = t.replace(/^1\d(?=(?:100|200|400|800)(?!\d))/, (n, i, tutto) => {
    if (parseInt(tutto, 10) <= 5000) return n
    numeri = true
    return ''
  })
  t = t.replace(/\bM1\b/g, 'mi').replace(/N(?:E6|E&|BG|&G|EC|&6)(?!\p{L})/giu, 'NEG').replace(/FOR[UV](?!\p{L})/giu, 'forte')
  // ripartenza: "rip ss", "rip l'10", "rip 2'so", "rip 1.'10", "rip130"
  t = t.replace(new RegExp(`([rv]ip)\\.?\\s*([${LETTERE_CIFRE}][${LETTERE_CIFRE}.:,' "]*)$`, 'i'), (_, r, tempo) => {
    let c = cifre(tempo).replace(/\s/g, '').replace(/[.,:]*'/g, "'").replace(/[.,:]/g, "'")
    if (/[a-z|/]/i.test(tempo)) numeri = true
    // l'apostrofo letto come 1: "1145" è 1'45, "2130" è 2'30
    if (/^[1-9]1[0-5]\d"?$/.test(c)) { c = c[0] + "'" + c.slice(2); numeri = true }
    return ` rip ${c}`
  })

  // ripetizioni per distanza, con la x letta giusta: "10xso", "Sx200", "10x.50", "6xX100"
  t = t.replace(new RegExp(`^([${LETTERE_CIFRE}]{1,2})\\s*[xX]+[.\\s]*([${LETTERE_CIFRE}]{2,3})(?![\\d])`), (tutto, n, d) => {
    const [a, b] = [cifre(n), cifre(d)]
    if (!new RegExp(`^${VASCHE}$`).test(b) || !Number(a)) return tutto
    if (a !== n || b !== d) numeri = true
    return `${a}x${b} `
  })
  // ... e con la x scambiata per una cifra o un segno: "8450", "12p25", "41/100", "Ax100"
  t = t.replace(new RegExp(`^([2-9]|[1-3]\\d)\\s?(?:[pP/%+yYkK]|1/|\\d)\\s?(${VASCHE})(?!\\d)`), (tutto, n, d) => {
    const intero = Number(tutto)
    // 1200, 1500, 2000 sono distanze vere; 100, 200, 800 pure
    if (intero && (intero < 1000 || (intero % 100 === 0 && intero <= 3000))) return tutto
    numeri = true
    return `${n}x${d} `
  })
  t = t.replace(/^[HA]\s*(?=[xX]\s*\d{2,3}|00\b)/, () => { numeri = true; return '4' })

  // "600s1A1", "400 s|", "6005lA1", "200 se": lo stile libero attaccato al resto
  t = t.replace(/((?:^|\s|\(|\+|x)\d{0,2}(?:00|50|25|75))[ .]*[sS5][lLI1|e](?=$|[ABCabc][\dlITrRzZ/|]|[\s+)]|[rv]ip)\s*/g, '$1 sl ')
  // zona di lavoro: "B/", "Bl", "AI", "Cz"
  t = t.replace(/(^|\s)([ABC])\s?([lI|/TtrnzZ])(?=\s|$|[rv]ip)/gi, (_, s, l, n) => {
    numeri = true
    return `${s}${l.toUpperCase()}${/z/i.test(n) ? 2 : 1}`
  })
  // sigle attaccate: "4x50dfC1rip", "8x50ratecnica", "8x50gambe"
  t = t.replace(/((?:^|\s|\(|\+|x)\d{2,4})(?=(?!x)\p{L})/giu, '$1 ')
    .replace(/(\s(?:sl|do|ds|ra|rn|fa|df|mx|mi|ps))(?=[ABC]\d|tec|gam|rip)/i, '$1 ')
    .replace(/([ABC]\d)(?=[rv]ip)/i, '$1 ')
  t = t.replace(/(?<!\p{L})(tec)(?=con(?!\p{L}))/giu, '$1 ')
  t = t.replace(/\s?\+(?=ecnic)/i, ' t').replace(/(?<=\p{Ll})H(?=\p{Ll})/gu, 'lt').replace(/[\p{L}+]{5,}/gu, (p) => parolaVicina(p))
  return { testo: t.replace(/\s+/g, ' ').trim(), numeri }
}

// Una ripartenza che nessuno nuota (150 metri ogni 20") è quasi sempre una lettura sbagliata
export function ripartenzaStrana({ ripartenza, distanza: metri }) {
  const m = String(ripartenza || '').match(/^(?:(\d+)')?(\d+)?"?$/)
  if (!m || !ripartenza || !metri) return false
  const ogni100 = ((Number(m[1]) || 0) * 60 + (Number(m[2]) || 0)) / metri * 100
  return ogni100 < 50 || ogni100 > 300
}

export const SICURA = 0.75
// Tutte le righe lette dalla foto -> { testo da mostrare al coach, dubbi: [{ letto, scritto }] }
export function correggiLettura(righe) {
  const dubbi = []
  // un segno solo è uno scarabocchio, non una riga
  const fatte = righe.filter((r) => !/^[\p{L}\d]$/u.test(r.testo.trim())).map((r) => ({ ...r, ...correggiRiga(r.testo), letto: r.testo }))
  // gli appunti scritti di fianco vanno nella riga del lavoro più vicino in altezza
  const lavori = fatte.filter((r) => !r.lato && /\d/.test(r.testo))
  const appunti = []
  for (const a of fatte.filter((r) => r.lato)) {
    const vicino = lavori.reduce((m, r) => (!m || Math.abs(r.y - a.y) < Math.abs(m.y - a.y) ? r : m), null)
    if (!vicino || Math.abs(vicino.y - a.y) > 1.5 * a.alta) continue
    ;(vicino.appunti ||= []).push(a.testo)
    appunti.push(a)
  }
  const testo = fatte.filter((r) => !appunti.includes(r)).map((r) => {
    const scritto = [r.testo, ...(r.appunti || [])].join(' ')
    if (/\d/.test(scritto) && (r.numeri || r.sicurezza < SICURA)) dubbi.push({ letto: r.letto, scritto })
    return scritto + (r.vuotaDopo ? '\n' : '')
  }).join('\n').trim()
  return { testo, dubbi }
}
