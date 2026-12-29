// Dai tempi scritti o fotografati ("Rossi 1'05 1'06 1'04", una riga per atleta) ai tempi di ogni ripetizione.
// Funziona sul telefono, senza rete. Regola: niente si indovina di nascosto. Un nome incerto lo sceglie il coach,
// un tempo letto in modo diverso da come è scritto si segnala, quello che non si capisce resta fuori e si vede.
import { leggiAllenamento } from './leggiAllenamento'
import { passiDiBlocco } from './cronometro'
import { correggiRiga } from './letturaFoto/correggi'
import { normalizzaTempo, tempoInSecondi, tempoValido } from './tempo'

// ---------- nomi ----------
// sulla foto le lettere di un nome si leggono spesso cifre: "VERD1", "COL0MB0"
const lettere = (p) => p.replace(/[015]/g, (c) => ({ 0: 'O', 1: 'I', 5: 'S' })[c])
const piatto = (s) => (s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim()

function distanza(a, b) {
  let d = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const n = [i]
    for (let j = 1; j <= b.length; j++) n[j] = Math.min(d[j] + 1, n[j - 1] + 1, d[j - 1] + (a[i - 1] !== b[j - 1]))
    d = n
  }
  return d[b.length]
}

// Tutti i modi in cui un coach scrive un atleta: Rossi, Luca, Luca Rossi, Rossi Luca, Luca R., Rossi L.
function modi(a) {
  const [n, c] = [piatto(a.nome), piatto(a.cognome)]
  return [n, c, ...(n && c ? [`${n} ${c}`, `${c} ${n}`, `${n} ${c[0]}`, `${c} ${n[0]}`] : [])].filter(Boolean)
}

// { id | null, sicuro, possibili: [id] }. sicuro = scritto proprio così e di uno solo; altrimenti il coach conferma
export function trovaAtleta(scritto, atleti) {
  const s = piatto(scritto)
  if (!s) return { id: null, sicuro: false, possibili: [] }
  const uguali = atleti.filter((a) => modi(a).includes(s))
  if (uguali.length) return { id: uguali.length === 1 ? uguali[0].id : null, sicuro: uguali.length === 1, possibili: uguali.map((a) => a.id) }
  const max = s.length >= 7 ? 2 : s.length >= 4 ? 1 : 0
  const vicini = atleti.map((a) => [Math.min(...modi(a).map((m) => distanza(s, m))), a.id]).filter(([d]) => d <= max).sort((x, y) => x[0] - y[0])
  const solo = vicini.length && vicini[0][0] !== vicini[1]?.[0]
  return { id: solo ? vicini[0][1] : null, sicuro: false, possibili: vicini.map(([, id]) => id) }
}

// ---------- tempi ----------
const SALTO = /^(?:[-–—_/x]|np|ns)$/i // ripetizione non fatta o non presa
const pulisci = (t) => t.replace(/[’‘′`´]/g, "'").replace(/[”“″]/g, '"').replace(/''/g, '"')
const eTempo = (p) => /\d/.test(p) && /^[\d'":.,]+$/.test(p)

// Nessuno nuota i 100 a meno di 35" o a più di 5': o è scritto male o è letto male
export function tempoStrano(tempo, metri) {
  const s = tempoInSecondi(tempo)
  if (s === null || !metri) return false
  const ogni100 = (s / metri) * 100
  return ogni100 < 35 || ogni100 > 300
}

// "1'05", "1.05.3", "32.4", "105", "65"... -> { tempo, dubbio, strano }; tempo null = non è un tempo.
// Lo stesso numero si può leggere in più modi ("324" = 3'24" o 32"4): vale il primo che ha senso per quei metri.
// minuto: il coach ha detto che sul foglio i minuti non ci sono ("05" sui 100 = 1'05).
export function leggiTempo(scritto, metri, { daFoto = false, minuto = false } = {}) {
  const s = scritto.replace(/^[.,:]+|[.,:]+$/g, '')
  const modi = []
  const metti = (m, sec, c = '') => modi.push(m || sec >= 60
    ? `${Number(m) + Math.floor(sec / 60)}'${String(sec % 60).padStart(2, '0')}"${c.padEnd(2, '0')}`
    : `${Number(sec)}"${c.padEnd(2, '0')}`)
  let x
  if ((x = s.match(/^(\d{1,2})[':](\d{2})"?$/))) {
    if (Number(x[2]) < 60) metti(x[1], Number(x[2]))
    if (Number(x[1]) > 9) metti(0, Number(x[1]), x[2]) // 32'40 = 32"40
  } else if ((x = s.match(/^(\d{1,2})[':.,](\d{2})['":.,](\d{1,2})"?$/))) {
    if (Number(x[2]) < 60) metti(x[1], Number(x[2]), x[3])
  } else if ((x = s.match(/^(\d{2})'(\d)"?$/))) metti(0, Number(x[1]), x[2])
  else {
    const n = normalizzaTempo(s.replace(/^(\d{1,3})"$/, '$1'))
    if (tempoValido(n)) modi.push(n)
    if ((x = s.match(/^(\d{1,3})(?:["'.,](\d{1,2}))?"?$/)) && (x[2] || x[1].length < 3)) metti(0, Number(x[1]), x[2])
    if ((x = s.match(/^(\d{2})(\d)$/))) metti(0, Number(x[1]), x[2])
    if ((x = s.match(/^(\d)(\d{2})(\d)$/)) && Number(x[2]) < 60) {
      const apostrofo = s.match(/^(\d)1([0-5]\d)$/) // sulla foto l'apostrofo si legge spesso 1: "1105" è 1'05
      if (daFoto && apostrofo) metti(apostrofo[1], Number(apostrofo[2]))
      metti(x[1], Number(x[2]), x[3])
    }
  }
  // solo i secondi, col minuto sottinteso: il primo minuto che dà un passo normale (55"-2' ogni 100)
  const soli = metri && s.match(/^(\d{2})(?:["'.,](\d{1,2}))?"?$/)
  if (soli && Number(soli[1]) < 60) {
    const m = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => { const p = ((n * 60 + Number(soli[1])) / metri) * 100; return p >= 55 && p <= 120 })
    if (m) {
      if (minuto && (Number(soli[1]) / metri) * 100 < 55) modi.length = 0
      metti(m, Number(soli[1]), soli[2])
    }
  }
  const buoni = modi.filter(tempoValido)
  if (!buoni.length) return { tempo: null, dubbio: false, strano: false }
  const i = Math.max(0, buoni.findIndex((t) => !tempoStrano(t, metri)))
  return { tempo: buoni[i], dubbio: buoni[i] !== buoni[0], strano: tempoStrano(buoni[i], metri) }
}

// ---------- lavori ----------
// I tempi da scrivere in un blocco del piano, nell'ordine in cui si nuotano (nelle serie giro per giro)
export function caselleDiBlocco(blocco) {
  const passi = passiDiBlocco(blocco)
  let n = 0
  return passi.flatMap((p) => p.tratti.map((t) => ({
    chiave: t.chiave, metri: t.a - t.da, etichetta: p.giro ? `G${p.giro} · ${t.a - t.da}` : `${++n}ª`,
  })))
}

// Una riga come "8x100 sl" o "400 sl" è il titolo dei tempi che seguono. { riga } se lo è
function titoloLavoro(r) {
  const { righe, mancano } = leggiAllenamento(r)
  if (!righe.length) return null
  const non = mancano.find((m) => m.i === 0)?.campi || []
  if (!/\d\s*[x×*]\s*\d/i.test(r) && non.includes('stile')) return null
  return { ...righe[0], senzaStile: non.includes('stile'), senzaTipo: non.includes('tipo') }
}
// Il blocco del piano con quel lavoro: prima metri e ripetizioni, poi stile e tipo se sono scritti. -1 = non c'è
function trovaBlocco(t, blocchi, usati) {
  const righeDi = (b) => (b.serie ? b.righe.map((x) => x.riga) : [b.riga])
  const giri = (b) => Number(b.serie?.giri) || 1
  let trovati = blocchi.map((b, i) => ({ i, righe: righeDi(b).filter((r) => Number(r.distanza) === t.distanza
    && [Number(r.ripetizioni) || 1, (Number(r.ripetizioni) || 1) / giri(b)].includes(t.ripetizioni)) })).filter((x) => x.righe.length)
  const stringi = (f) => { const s = trovati.filter((x) => x.righe.some(f)); if (s.length) trovati = s }
  if (!t.senzaStile) stringi((r) => r.stile === t.stile)
  if (!t.senzaTipo) stringi((r) => r.tipo_lavoro === t.tipo_lavoro)
  return (trovati.find((x) => !usati.has(x.i)) || trovati[0])?.i ?? -1
}

// Dove comincia un lavoro dentro una riga: "4x100", "400 sl". Quello che sta prima è il nome (o "Risc")
const LAVORO = /(?<![\p{L}\d'".,:])(?:\d{1,2}\s*[x×*]\s*\d{2,4}(?!\d)|\d{2,4}\s*(?:m\s+)?(?=(?:sl|do|ds|ra|rn|fa|df|mx|mi|stile|libero|dorso|rana|farfalla|delfino|misti)(?!\p{L})))/giu
// "Rossi 4x100 1'05 1'06 4x50 33 34" -> [{ prima: 'Rossi' }, { titolo: '4x100', resto: "1'05 1'06" }, { titolo: '4x50', resto: '33 34' }]
function pezziDiRiga(r) {
  const dove = [...r.matchAll(LAVORO)].map((m) => m.index)
  if (!dove.length) return [{ resto: r }]
  const prima = r.slice(0, dove[0]).trim()
  return [...(prima ? [{ resto: prima }] : []), ...dove.map((d, i) => {
    // la ripartenza ("rip 1'30") fa parte del lavoro, non dei tempi
    const t = r.slice(d, dove[i + 1]).trim().replace(/(?<!\p{L})(?:rip\w*\.?|part\w*\.?|@)\s*[\d'":.,]+/giu, ' ')
    const testa = t.match(/^\d+(?:\s*[x×*]\s*\d+)?/i)[0]
    const k = t.slice(testa.length).search(/(?<![\p{L}\d])\d|\s[-–](?=\s)/u)
    const fine = k < 0 ? t.length : testa.length + k
    return { titolo: t.slice(0, fine).replace(/[:=\s-]+$/, ''), resto: t.slice(fine).trim() }
  })]
}

// "Rossi Bianchi Verdi" (due o più atleti in fila, senza tempi) = i nomi in cima a una tabella
function nomiInFila(pezzi, atleti) {
  if (pezzi.length < 2 || trovaAtleta(pezzi.join(' '), atleti).possibili.length) return null
  // "Rossi Luca B. Verdi": se prendere "Rossi Luca" lascia fuori "B.", si prova "Rossi" da solo
  const dividi = (i) => {
    if (i === pezzi.length) return []
    for (const n of [2, 1]) {
      const nome = pezzi.slice(i, i + n).join(' ')
      const t = i + n <= pezzi.length && trovaAtleta(nome, atleti)
      const resto = t && (n === 2 ? t.sicuro : t.possibili.length) ? dividi(i + n) : null
      if (resto) return [nome, ...resto]
    }
    return null
  }
  const nomi = dividi(0)
  return nomi?.length > 1 ? nomi : null
}

// ---------- la nota del coach ----------
// Come è scritto il foglio, a parole sue. Si capisce: "RO = Rossi", "A = 8x100 sl", "è tutto 4x100", "manca il minuto",
// "ordine: Rossi, Bianchi". capito: frasi da far vedere; quello che non si capisce torna in nonCapito, mai ignorato di nascosto.
export function leggiNota(nota, { atleti, blocchi }) {
  const out = { sigle: {}, ordine: [], blocco: null, minuto: false, capito: [], nonCapito: [] }
  for (const frase of pulisci(nota || '').split(/\n|;|\.(?=\s|$)/).map((f) => f.trim()).filter(Boolean)) {
    const o = frase.match(/ordine[^:]*?(?::|\bè\b|\bsono\b)?\s+(?=\S)(.+)$/i)
    if (o && /ordine/i.test(frase)) {
      const nomi = o[1].replace(/^(?::|è|sono)\s*/i, '').split(/\s*(?:,|\s-\s|\spoi\s|\se\s)\s*/).filter(Boolean)
      if (nomi.length && nomi.every((n) => trovaAtleta(n, atleti).possibili.length)) {
        out.ordine = nomi
        out.capito.push(`Dove manca il nome vado in ordine: ${nomi.join(', ')}`)
      } else out.nonCapito.push(frase)
      continue
    }
    if (/=|\b(?:vuol dire|significa|sta per)\b/i.test(frase)) {
      for (const pezzo of frase.split(/,(?=[^,]*(?:=|vuol dire|significa|sta per))/)) {
        const [sigla, vale] = pezzo.split(/\s*(?:=|\bvuol dire\b|\bsignifica\b|\bsta per\b)\s*/i).map((x) => x.trim())
        const t = vale && titoloLavoro(vale)
        const va = sigla && vale && (trovaAtleta(vale, atleti).possibili.length || (t && trovaBlocco(t, blocchi, new Set()) >= 0))
        if (va) {
          out.sigle[sigla.toLowerCase()] = vale
          out.capito.push(`${sigla} = ${vale}`)
        } else out.nonCapito.push(pezzo.trim())
      }
      continue
    }
    if (/(?:manca\w*|senza|non c\S*|omess\w*|sottintes\w*)[^,]*minut|solo (?:i )?secondi/i.test(frase)) {
      out.minuto = true
      out.capito.push('I tempi sono senza il minuto: lo aggiungo io')
      continue
    }
    const m = [...frase.matchAll(LAVORO)][0]
    const t = m && titoloLavoro(frase.slice(m.index))
    const b = t ? trovaBlocco(t, blocchi, new Set()) : -1
    if (b >= 0) {
      out.blocco = b
      out.capito.push(`Dove non c'è scritto il lavoro è ${t.ripetizioni > 1 ? `${t.ripetizioni}x` : ''}${t.distanza}`)
    } else out.nonCapito.push(frase)
  }
  return out
}
// Le sigle spiegate nella nota, solo se sono una parola intera all'inizio della riga
function conSigle(r, sigle) {
  const k = Object.keys(sigle).sort((a, b) => b.length - a.length)
    .find((x) => r.toLowerCase().startsWith(x) && !/^[\p{L}\d'"]/u.test(r.slice(x.length)))
  return k ? `${sigle[k]}${r.slice(k.length)}` : r
}

// ---------- il foglio ----------
// Tutto l'allenamento su un foglio solo, in due modi: il lavoro e sotto gli atleti, oppure l'atleta e sotto (o accanto) i suoi lavori.
// { righe: [{ blocco: indice | null, scritto: nome, pezzi: [testo], altro: [parole non capite] }], nonCapite }
// Il nome può stare davanti ai tempi oppure sulla riga sopra. blocco null = lavoro ancora da scegliere.
export function leggiFoglioTempi(testo, { atleti, blocchi, blocco = null, sigle = {}, ordine = [] }) {
  const righe = []
  let colonne = null // tabella con i nomi in alto: ogni riga ha un tempo per atleta
  let posto = 0      // a che punto dell'ordine detto nella nota si è arrivati
  const nonCapite = []
  const usati = new Set()
  let attuale = blocco
  let sopra = null // nome scritto da solo, i tempi sono nelle righe sotto
  const lascia = () => {
    if (sopra && !sopra.usato && !trovaAtleta(sopra.nome, atleti).possibili.length) nonCapite.push(sopra.nome)
    sopra = null
  }
  const cambiaLavoro = (titolo) => {
    colonne = null
    posto = 0
    const t = titoloLavoro(titolo)
    attuale = t ? trovaBlocco(t, blocchi, sopra ? new Set() : usati) : -1
    if (attuale < 0) nonCapite.push(`${titolo} (non è nell'allenamento di questo giorno)`)
    else usati.add(attuale)
  }
  const leggiPezzo = (r) => {
    const pezzi = r.split(/\s+|[;|·]|,(?=\s|$)|(?<=\d['"]?)[-/](?=\d)/).filter(Boolean)
    let k = pezzi.findIndex(eTempo)
    if (k < 0) k = pezzi.length
    // i trattini prima del primo tempo non fanno parte del nome
    let n = k
    while (n > 0 && SALTO.test(pezzi[n - 1])) n--
    const nome = pezzi.slice(0, n).join(' ').replace(/[:=.,\s-]+$/, '')
    if (k === pezzi.length) {
      lascia()
      const inAlto = nomiInFila(pezzi, atleti)
      colonne = inAlto
      if (inAlto) return
      if (piatto(nome)) sopra = { nome, usato: false }
      else nonCapite.push(r)
      return
    }
    if (attuale === -1) { if (!nonCapite.includes(r)) nonCapite.push(r); if (sopra) sopra.usato = true; return } // tempi di un lavoro che non c'è
    if (nome) lascia()
    const dopo = pezzi.slice(k)
    if (!nome && colonne) {
      // con un tempo in meno non si sa di chi è il buco: la riga resta da correggere
      if (pezzi.length !== colonne.length) nonCapite.push(r)
      else {
        colonne.forEach((c, i) => {
          const sua = righe.find((x) => x.colonna === c && x.blocco === attuale)
          if (sua) sua.pezzi.push(pezzi[i])
          else righe.push({ blocco: attuale, scritto: c, davanti: 0, pezzi: [pezzi[i]], altro: [], colonna: c })
        })
      }
      return
    }
    const riga = {
      blocco: attuale, scritto: nome || sopra?.nome || ordine[posto++] || '', davanti: k - n,
      pezzi: dopo.filter((p) => eTempo(p) || SALTO.test(p)), altro: dopo.filter((p) => !eTempo(p) && !SALTO.test(p)),
    }
    if (!nome && sopra) sopra.usato = true
    // la stessa riga in due foto conta una volta sola
    const uguale = (x) => riga.scritto && x.blocco === riga.blocco && piatto(x.scritto) === piatto(riga.scritto) && x.pezzi.join() === riga.pezzi.join()
    if (!righe.some(uguale)) righe.push(riga)
  }
  for (const grezza of pulisci(testo || '').split('\n')) {
    const r = grezza.trim()
      .replace(/^(?:[•*]\s*|\d{1,2}\s*[).]\s+|\d{1,2}\s+(?=\p{L}{3,}))/u, '') // punto elenco o numero davanti al nome
      .replace(/(?<!\d)(\d)\s*'\s+(?=\d{2}(?!\d*'))/g, "$1'")
    if (!r) { lascia(); continue }
    const parti = pezziDiRiga(conSigle(r, sigle))
    // "Risc 400 sl", "Gambe 8x50": davanti al lavoro c'è il tipo, non un nome
    if (parti[1]?.titolo && !parti[0].titolo && !eTempo(parti[0].resto) && !trovaAtleta(parti[0].resto, atleti).possibili.length
      && titoloLavoro(`${parti[0].resto} ${parti[1].titolo}`)) {
      const tipo = parti.shift().resto
      parti[0].titolo = `${tipo} ${parti[0].titolo}`
    }
    for (const { titolo, resto } of parti) {
      if (titolo) cambiaLavoro(titolo)
      if (resto) leggiPezzo(resto)
    }
  }
  lascia()
  return { righe, nonCapite }
}

export const chiaveNome = (r, i) => piatto(r.scritto) || `riga-${i}`

// Dà a ogni riga il suo atleta e a ogni tempo la sua ripetizione. scelte: { chiaveNome: id atleta } decise dal coach.
// Restituisce [{ ...riga, chiave, atletaId, sicuro, possibili, tempi: [{ casella, scritto, tempo, dubbio, strano }], avvisi }]
export function componiTempi(righe, { atleti, blocchi, scelte = {}, daFoto = false, minuto = false }) {
  const scritti = {} // quante ripetizioni ha già un atleta in un lavoro (tempi su più righe)
  return righe.map((r, i) => {
    const chiave = chiaveNome(r, i)
    const trovato = trovaAtleta(r.scritto, atleti)
    const mia = scelte[chiave]
    const atletaId = mia !== undefined ? (atleti.some((a) => a.id === mia) ? mia : null) : trovato.id
    const caselle = r.blocco === null ? [] : caselleDiBlocco(blocchi[r.blocco])
    const posto = `${r.blocco}|${atletaId || chiave}`
    // "Rossi - 1'05 1'06": il trattino divide il nome dai tempi, salvo quando è proprio la ripetizione che manca
    const saltate = r.davanti > 1 ? r.davanti : r.davanti && caselle.length > 1 && r.pezzi.length + 1 === caselle.length ? 1 : 0
    const pezzi = [...Array(saltate).fill('-'), ...r.pezzi]
    // tempi su più righe si mettono in fila; se così non ci stanno è lo stesso lavoro letto due volte (due foto): vale l'ultimo
    const gia = scritti[posto] || 0
    const rifatto = gia > 0 && gia + pezzi.length > caselle.length && pezzi.length <= caselle.length
    const da = rifatto ? 0 : gia
    scritti[posto] = Math.max(gia, da + pezzi.length)
    const avvisi = rifatto ? ['Questo lavoro c\'è due volte: valgono questi tempi'] : []
    if (r.altro.length) avvisi.push(`Non ho capito "${r.altro.join(' ')}": resta fuori`)
    const tempi = pezzi.map((p, j) => {
      const casella = caselle[da + j] || null
      const letto = SALTO.test(p) ? { tempo: '', dubbio: false, strano: false } : leggiTempo(p, casella?.metri, { daFoto, minuto })
      return { casella, scritto: p, ...letto }
    })
    const nulli = tempi.filter((t) => t.tempo === null)
    if (nulli.length) avvisi.push(`Non è un tempo: ${nulli.map((t) => t.scritto).join(', ')}`)
    const dubbi = tempi.filter((t) => t.dubbio)
    if (dubbi.length) avvisi.push(`Controlla: ${dubbi.map((t) => `${t.scritto} l'ho letto ${t.tempo}`).join(', ')}`)
    const strani = tempi.filter((t) => t.strano)
    if (strani.length) avvisi.push(`Tempo strano: ${strani.map((t) => `${t.tempo} su ${t.casella.metri} m`).join(', ')}`)
    if (caselle.length && tempi.some((t) => !t.casella && t.tempo)) {
      avvisi.push(`Ci sono più tempi che ripetizioni (${caselle.length}): gli ultimi restano fuori`)
    }
    return { ...r, chiave, atletaId, sicuro: trovato.sicuro && (mia === undefined || mia === trovato.id), possibili: trovato.possibili, tempi, avvisi }
  })
}

// I tempi pronti da salvare: { idAtleta: { indiceBlocco: { 'riga-casella': tempo } } }
export function tempiDaSalvare(composte) {
  const out = {}
  composte.forEach((r) => {
    if (!r.atletaId || r.blocco === null) return
    r.tempi.forEach((t) => { if (t.casella && t.tempo) ((out[r.atletaId] ||= {})[r.blocco] ||= {})[t.casella.chiave] = t.tempo })
  })
  return out
}

// ---------- dalla foto ----------
const SICURA = 0.75
const CIFRE = { o: '0', O: '0', Q: '0', l: '1', I: '1', i: '1', '|': '1', s: '5', S: '5', z: '2', Z: '2' }
// Righe lette dalla foto -> { testo, dubbi: [{ letto, scritto }] }: nei tempi le lettere tornano cifre ("1'0S" = 1'05)
export function correggiFoglioTempi(lette) {
  const dubbi = []
  const testo = lette.filter((r) => !/^[\p{L}\d]$/u.test(r.testo.trim())).map((r) => {
    let cambiato = false
    let scritto = pulisci(r.testo).replace(/\s+/g, ' ').trim()
    const titolo = /^\s*[\doOsSlIG]{1,2}\s*[xX×*]\s*\S/.test(scritto)
    if (titolo) {
      const c = correggiRiga(scritto)
      scritto = c.testo
      cambiato = c.numeri
    } else {
      scritto = scritto.split(' ').map((p) => {
        if ((p.match(/\p{L}/gu) || []).length > 2 && /^[\p{L}015'.:,]+$/u.test(p)) return lettere(p)
        if (!/\d/.test(p) || !/^[\doOQlIi|sSzZ'":.,]+$/.test(p)) return p
        const n = p.replace(/[oOQlIi|sSzZ]/g, (c) => CIFRE[c])
        if (n !== p) cambiato = true
        // due tempi attaccati: 1'051'06
        return n.replace(/(\d'\d{2})(?=\d'\d{2})/g, '$1 ')
      }).join(' ')
    }
    if (/\d/.test(scritto) && (cambiato || r.sicurezza < SICURA)) dubbi.push({ letto: r.testo, scritto })
    return scritto + (r.vuotaDopo ? '\n' : '')
  }).join('\n').trim()
  return { testo, dubbi }
}
