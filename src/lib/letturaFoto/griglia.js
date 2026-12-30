import { settimanaDi } from '../periodi'
import { GIORNI, NOMI_MESI, annoDi, piuGiorni } from '../leggiPeriodi'
import { BASE } from '../tipiLavoro'

// Il programma a griglia: le settimane da una parte, i giorni dall'altra, nelle caselle le sigle dei lavori (C1, B1, A2)
// e di fianco carico, scarico o PG. Le caselle vuote contano, quindi si guarda DOVE è scritta ogni sigla.
// Esce il testo che il coach controlla, una riga per settimana: "7/12 - 13/12 carico: lun C1, mar B1".

const SICURA = 0.75
const giornoMese = (d) => `${Number(d.slice(8))}/${Number(d.slice(5, 7))}`
const mediana = (l) => [...l].sort((a, b) => a - b)[l.length >> 1]

function periodo(t) {
  const p = t.toLowerCase().replace(/[^a-z0-9$]/g, '')
  if (/^[s5$](car|cha)[a-z0-9]{1,3}$/.test(p) || p === 's' || /^taper/.test(p) || p === 'recupero') return 'scarico'
  if (/^car[a-z0-9]{2,3}$/.test(p) || p === 'c') return 'carico'
  if (/^p[g96]$/.test(p) || /^prep/.test(p) || p === 'pregara') return 'PG'
  return null
}
// "CI", "Cl", "BZ", "81" -> la sigla, con dubbia se si è indovinato
function sigla(t, sigle) {
  const p = t.replace(/[^\p{L}\d]/gu, '')
  const uguale = (x) => sigle.find((s) => s.toLowerCase() === x.toLowerCase())
  if (uguale(p)) return { sigla: uguale(p) }
  const m = p.match(/^([A-Ca-c86])([1-3lIizZtT])$/)
  if (!m) return null
  const s = uguale({ 8: 'B', 6: 'C' }[m[1]] || m[1]) || uguale(({ 8: 'B', 6: 'C' }[m[1]] || m[1]) + (/[zZ]/.test(m[2]) ? 2 : /\d/.test(m[2]) ? m[2] : 1))
  return s ? { sigla: s, dubbia: true } : null
}
const nomeGiorno = (t) => {
  const p = t.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')
  return /^(lun|mar|mer|gio|ven|sab|dom)(edi|ato|enica|t|c|v|n)?$/.test(p) ? GIORNI.indexOf(p.slice(0, 3)) : -1
}
// "Har" -> martedì: una lettera sbagliata, se il giorno possibile è uno solo. Vale solo dove ci si aspetta un giorno
const quasiGiorno = (t) => {
  const g = nomeGiorno(t)
  if (g >= 0 || !/^\p{L}{3}\.?$/u.test(t)) return g
  const simili = GIORNI.flatMap((n, i) => ([...n].filter((c, j) => c !== t[j].toLowerCase()).length === 1 ? [i] : []))
  return simili.length === 1 ? simili[0] : -1
}
const LETTERE = 'LMMGVSD'

// Ogni pezzo letto si divide in parole, con il posto di ognuna
const parole = (riga) => (riga.pezzi || []).flatMap((p) => [...p.testo.matchAll(/[^\s|]+/g)].map((m) => ({
  t: m[0], sicurezza: p.sicurezza, cx: p.cx - p.w / 2 + ((m.index + m[0].length / 2) / p.testo.length) * p.w, cy: p.cy, h: p.h,
}))).sort((a, b) => a.cx - b.cx)

// Le parole di una riga che sono i giorni della settimana -> [{ g, cx, cy }], o null. Vale "Lun Mar Mer" e "L M M G V S D"
function intestazione(riga) {
  const nomi = riga.map((w) => ({ ...w, g: nomeGiorno(w.t) })).filter((w) => w.g >= 0)
  if (nomi.length >= 4 && nomi.every((w, i) => !i || w.g > nomi[i - 1].g)) return nomi
  // le lettere: anche attaccate ("LMMGVSD") o con qualcuna non letta. Fra gli abbinamenti possibili, quello con le colonne più regolari
  const l = riga.filter((w) => /^[LMGVSDlmgvsd]\.?$/.test(w.t))
  if (l.length < 4) return null
  let meglio = null
  const prova = (i, da, scelti) => {
    if (i === l.length) {
      const n = scelti.length
      const [mg, mx] = [scelti.reduce((s, g) => s + g, 0) / n, l.reduce((s, w) => s + w.cx, 0) / n]
      const k = scelti.reduce((s, g, j) => s + (g - mg) * (l[j].cx - mx), 0) / scelti.reduce((s, g) => s + (g - mg) ** 2, 0)
      const errore = scelti.reduce((s, g, j) => s + (l[j].cx - mx - k * (g - mg)) ** 2, 0)
      if (!meglio || errore < meglio.errore) meglio = { errore, scelti }
      return
    }
    for (let g = da; g < 7; g++) if (LETTERE[g] === l[i].t[0].toUpperCase()) prova(i + 1, g + 1, [...scelti, g])
  }
  prova(0, 0, [])
  return meglio && l.map((w, i) => ({ ...w, g: meglio.scelti[i] }))
}

// Dalle colonne viste a tutte e sette, seguendo la pendenza del foglio: posto(w) -> { g, fuori }
function colonne(testa) {
  const n = testa.length
  const [mg, mx, my] = ['g', 'cx', 'cy'].map((k) => testa.reduce((s, w) => s + w[k], 0) / n)
  const passo = testa.reduce((s, w) => s + (w.g - mg) * (w.cx - mx), 0) / testa.reduce((s, w) => s + (w.g - mg) ** 2, 0)
  const storto = testa.reduce((s, w) => s + (w.cx - mx) * (w.cy - my), 0) / testa.reduce((s, w) => s + (w.cx - mx) ** 2, 0)
  const x = GIORNI.map((_, g) => testa.find((w) => w.g === g)?.cx ?? mx + (g - mg) * passo)
  return (w) => {
    const cx = w.cx + (w.cy - my) * storto
    const g = x.reduce((m, v, i) => (Math.abs(v - cx) < Math.abs(x[m] - cx) ? i : m), 0)
    return { g, fuori: Math.abs(x[g] - cx) > passo * 0.6 }
  }
}

function meseScritto(righe) {
  for (const r of righe) {
    const t = r.map((w) => w.t).join(' ').toLowerCase()
    const m = NOMI_MESI.findIndex((n) => t.includes(n) || (r.length <= 3 && new RegExp(`(^|\\s)${n.slice(0, 3)}(\\s|$)`).test(t)))
    if (m >= 0) return { m: m + 1, y: Number(t.match(/20\d\d/)?.[0]) || null }
  }
  return null
}

const numero = (t) => (/^\d{1,2}[.)]?$/.test(t) && parseInt(t, 10) >= 1 && parseInt(t, 10) <= 31 ? parseInt(t, 10) : null)
const data = (y, m, g) => { const d = new Date(Date.UTC(y, m - 1, g, 12)); return d.getUTCDate() === g ? d.toISOString().slice(0, 10) : null }

// Le date di una settimana con la barra letta 1 o persa: "14112-20112", "3011-6112". Fra le letture possibili vale quella
// che va da un lunedì alla stessa settimana; se si legge solo una delle due date, basta che sia un lunedì o una domenica.
function etichettaSettimana(t, oggi) {
  const lati = t.replace(/\s/g, '').split(/[-–]/)
  if (lati.length !== 2 || !/\d/.test(t) || !lati.every((x) => x.length >= 3)) return null
  const possibili = (x) => {
    const p = []
    for (let i = 1; i <= 2; i++) for (const salto of [0, 1]) {
      const [g, tra, m] = [x.slice(0, i), x.slice(i, i + salto), x.slice(i + salto)]
      if (/^[1-9]\d?$/.test(g) && /^[1-9]\d?$/.test(m) && Number(m) <= 12 && /^[/.1lI|]?$/.test(tra)) p.push(data(annoDi(Number(m), oggi), Number(m), Number(g)))
    }
    return p.filter(Boolean)
  }
  const [da, a] = lati.map(possibili)
  const giusti = da.flatMap((x) => (settimanaDi(x).da === x && a.some((y) => y > x && y <= piuGiorni(x, 6)) ? [x] : []))
  const uno = [...new Set(giusti.length ? giusti : [...da.filter((x) => !a.length && settimanaDi(x).da === x), ...a.filter((y) => settimanaDi(y).a === y).map((y) => settimanaDi(y).da)])]
  if (uno.length !== 1) return null
  const scritta = `${giornoMese(uno[0])} - ${giornoMese(piuGiorni(uno[0], 6))}`
  return { scritta, dubbia: scritta.replace(/\s/g, '') !== t.replace(/\s/g, '').replace(/\./g, '/') }
}

// Il lunedì di una settimana dai numeri nelle caselle: ogni numero vota, così uno letto male non sposta la settimana
function lunediDai(numeri, mese) {
  const voti = {}
  for (const { n, g } of numeri) for (const [k, peso] of [[0, 1], [-1, 0.6], [1, 0.6]]) {
    const primo = new Date(Date.UTC(mese.y, mese.m - 1 + k, 1, 12))
    const d = data(primo.getUTCFullYear(), primo.getUTCMonth() + 1, n)
    if (d && (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7 === g) { const l = piuGiorni(d, -g); voti[l] = (voti[l] || 0) + peso }
  }
  return Object.entries(voti).sort((a, b) => b[1] - a[1])[0]?.[0] || null
}

// righe = quelle di leggiFoto con { griglia: true }. -> { testo, dubbi } o null se il foglio non è una griglia
export function leggiGriglia(righe, { oggi, sigle = BASE.map((t) => t.sigla) }) {
  const r = righe.map(parole).filter((x) => x.length)
  const dubbi = []
  const fuori = []

  // una settimana { etichetta, tipo, giorni: { 0: ['C1'] }, dubbia } -> la sua riga
  const scrivi = (s) => {
    const lavori = GIORNI.flatMap((g, i) => (s.giorni[i]?.length ? [`${g} ${s.giorni[i].join('+')}`] : []))
    if (!s.tipo && !lavori.length) return
    const scritto = `${s.etichetta}${s.tipo ? ' ' + s.tipo : ''}${lavori.length ? ': ' + lavori.join(', ') : ''}`
    fuori.push(scritto)
    if (s.dubbia) dubbi.push({ letto: scritto, scritto })
  }
  // il lavoro scritto in una casella; una sigla sconosciuta resta scritta, così il coach la vede
  const metti = (s, g, w) => {
    for (const t of w.t.split(/[+/,;&]/).filter(Boolean)) {
      const x = sigla(t, sigle)
      if (!x && (!/[\p{L}\d]{2}/u.test(t) || /^(riposo|gara|off|\d+)$/i.test(t))) continue
      const nome = x?.sigla || t
      if (!(s.giorni[g] ||= []).includes(nome)) s.giorni[g].push(nome)
      if (x?.dubbia || w.sicurezza < SICURA) s.dubbia = true
    }
  }
  const nuova = (etichetta) => {
    const e = etichettaSettimana(etichetta, oggi)
    return { etichetta: e?.scritta || etichetta, tipo: null, giorni: {}, dubbia: !!e?.dubbia }
  }

  const teste = r.map(intestazione)
  const quali = teste.flatMap((t, i) => (t ? [i] : []))

  if (quali.length) { // i giorni in alto, una settimana per riga; più mesi uno sotto l'altro
    let mese = null
    quali.forEach((k, b) => {
      const posto = colonne(teste[k])
      const sotto = r.slice(k + 1, quali[b + 1] ?? r.length)
      const trovato = meseScritto(r.slice(b ? quali[b - 1] + 1 : 0, k + 1).reverse())
      if (trovato) mese = { m: trovato.m, y: trovato.y || annoDi(trovato.m, oggi) }
      else if (b) mese = null

      const lette = sotto.map((parole) => {
        const x = { y: mediana(parole.map((w) => w.cy)), h: mediana(parole.map((w) => w.h)), numeri: [], celle: [], fianco: [], tipo: null }
        // tutta la riga dice il periodo ("prep. gara", "carico") oppure lo dice ciò che sta di fianco ai giorni
        for (const w of parole) {
          const { g, fuori: f } = posto(w)
          if (f) { const p = periodo(w.t); if (p) x.tipo ||= p; else if (!/^gar[ae]\.?$/i.test(w.t)) x.fianco.push(w); continue }
          const n = numero(w.t)
          if (n) x.numeri.push({ n, g })
          else if (periodo(w.t) && w.t.replace(/\W/g, '').length > 1 && !sigla(w.t, sigle)) x.dentro = periodo(w.t)
          else x.celle.push({ g, w })
        }
        x.etichetta = x.fianco.map((w) => w.t).join(' ')
        return x
      })
      const conNumeri = lette.filter((x) => x.numeri.length >= 2)
      const conEtichetta = lette.filter((x) => /\d/.test(x.etichetta))
      const capi = conNumeri.length ? conNumeri : conEtichetta.length ? conEtichetta : lette.filter((x) => x.celle.some((c) => sigla(c.w.t, sigle)))
      if (!capi.length) return
      const settimane = capi.map((c, i) => {
        if (conNumeri.length) {
          if (mese) { const l = lunediDai(c.numeri, mese); if (l) return nuova(`${giornoMese(l)} - ${giornoMese(piuGiorni(l, 6))}`) }
          const ns = c.numeri.map((x) => x.n)
          return nuova(`${ns[0]}-${ns.at(-1)}`)
        }
        return nuova(conEtichetta.length ? c.etichetta : `Settimana ${i + 1}`)
      })
      const titoloSopra = lette.findIndex((x) => x.dentro && !x.numeri.length) < lette.indexOf(capi[0])
      for (const x of lette) {
        let i = conNumeri.length // nel calendario i lavori stanno sotto il numero del giorno
          ? capi.findLastIndex((c) => c.y <= x.y + x.h * 0.6)
          : capi.reduce((m, c, j) => (Math.abs(c.y - x.y) < Math.abs(capi[m].y - x.y) ? j : m), 0)
        if (x.dentro && titoloSopra && !capi.includes(x)) i = capi.findIndex((c) => c.y > x.y)
        const s = settimane[Math.max(0, i)]
        s.tipo ||= x.tipo || x.dentro || null
        for (const { g, w } of x.celle) metti(s, g, w)
      }
      if (mese) fuori.push(`${NOMI_MESI[mese.m - 1]} ${mese.y}`)
      settimane.forEach(scrivi)
    })
    return fuori.some((t) => t.includes(':') || /carico|PG/.test(t)) ? { testo: fuori.join('\n'), dubbi } : null
  }

  // i giorni a sinistra, una settimana per colonna
  const giorni = r.map((x) => ({ x, g: quasiGiorno(x[0].t) })).filter((q) => q.g >= 0)
  if (giorni.length < 4) return null
  const altre = r.filter((x) => !giorni.some((q) => q.x === x))
  const primo = r.indexOf(giorni[0].x)
  const margine = Math.max(...giorni.map((q) => q.x[0].cx))
  // le colonne: dove stanno le sigle nella riga più piena
  const piena = giorni.map((q) => q.x.slice(1).filter((w) => sigla(w.t, sigle))).sort((a, b) => b.length - a.length)[0]
  const tipi = altre.map((x) => x.filter((w) => w.cx > margine && periodo(w.t))).sort((a, b) => b.length - a.length)[0] || []
  const base = tipi.length > piena.length ? tipi : piena
  if (!base.length) return null
  const vicina = (w) => base.reduce((m, c, i) => (Math.abs(c.cx - w.cx) < Math.abs(base[m].cx - w.cx) ? i : m), 0)
  const mese = meseScritto(r.slice(0, primo).reverse())
  // l'etichetta: la riga sopra i giorni con più date o numeri
  const conCifre = r.slice(0, primo).filter((x) => x.filter((w) => /\d/.test(w.t) && !/^20\d\d$/.test(w.t)).length >= Math.min(2, base.length)).at(-1)
  const settimane = base.map((_, i) => nuova(conCifre ? conCifre.filter((w) => w.cx > margine && vicina(w) === i && !periodo(w.t)).map((w) => w.t).join(' ') : ''))
  settimane.forEach((s, i) => { if (!/\d/.test(s.etichetta)) s.etichetta = `Settimana ${i + 1}`; else if (/^\d{1,2}[aª^°]?$/.test(s.etichetta)) s.etichetta = `Settimana ${parseInt(s.etichetta, 10)}` })
  for (const w of altre.flat()) if (w.cx > margine && periodo(w.t)) settimane[vicina(w)].tipo ||= periodo(w.t)
  for (const { x, g } of giorni) for (const w of x.slice(1)) metti(settimane[vicina(w)], g, w)
  if (mese) fuori.push(`${NOMI_MESI[mese.m - 1]} ${mese.y || annoDi(mese.m, oggi)}`)
  settimane.forEach(scrivi)
  return { testo: fuori.join('\n'), dubbi }
}
