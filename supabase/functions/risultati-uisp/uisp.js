// Risultati delle gare UISP (gestionalenuoto.uisp.it). Il sito non ha un archivio di dati: si leggono le pagine
// pubbliche. Qui solo lettura e abbinamento (provati da src/lib/risultatiUisp.test.js); scrive index.ts.
// Differenze dalla FIN: niente iscritti e niente anno di nascita, quindi un atleta si riconosce da cognome,
// nome E società (quella scritta in squadre.societa_uisp). I tempi sono presi a mano.
import { centesimi, leggiGara, solo, tempoApp } from '../risultati/ficr.js'

export const BASE = 'https://gestionalenuoto.uisp.it'
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']

const ENTITA = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const testo = (html) => String(html ?? '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&([a-z]+);/gi, (tutto, n) => ENTITA[n.toLowerCase()] ?? tutto)
  .replace(/\s+/g, ' ').trim()
const uno = (html, re) => testo(html.match(re)?.[1])

// Le manifestazioni di nuoto elencate in una pagina dei risultati.
// In diretta non c'è la data nell'elenco (data = null); tra le concluse c'è "13 dic".
export function leggiElenco(html) {
  const trovate = []
  for (const [, id, dentro] of html.matchAll(/<a[^>]*href="\/gare\/evento\/(\d+)\/live\/"[^>]*>([\s\S]*?)<\/a>/g)) {
    const t = testo(dentro)
    if (!/\bNuoto\b/.test(t)) continue
    const g = uno(dentro, /class="rs-data-g">([\s\S]*?)<\/span>/)
    const m = uno(dentro, /class="rs-data-m">([\s\S]*?)<\/span>/)
    const mese = MESI.findIndex((x) => m && x.startsWith(m.toLowerCase()))
    trovate.push({ id: Number(id), testo: t, giorno: g && mese >= 0 ? { g: Number(g), m: mese + 1 } : null })
  }
  return trovate
}

// Le date scritte in un testo: "13 Dicembre 2026", "21 Novembre 2026 – 22 Novembre 2026"
export function dateIn(t) {
  return [...String(t).matchAll(/(\d{1,2})\s+([a-z]+)\s+(\d{4})/gi)].flatMap(([, g, mese, a]) => {
    const m = MESI.indexOf(mese.toLowerCase())
    return m < 0 ? [] : [`${a}-${String(m + 1).padStart(2, '0')}-${g.padStart(2, '0')}`]
  })
}

// La pagina di una manifestazione: titolo, date, vasche, giornate e gare
export function leggiEvento(html) {
  const giornate = [...html.matchAll(/<a[^>]*href="\?giorno=(\d+)"[^>]*class="lv-giorno[^"]*"[^>]*>([\s\S]*?)<\/a>/g)]
    .map(([, giorno, dentro]) => ({ giorno, testo: testo(dentro) }))
  return {
    nome: uno(html, /class="lv-title">([\s\S]*?)<\/h1>/),
    date: dateIn(uno(html, /class="lv-sub">([\s\S]*?)<\/p>/)),
    vasche: [...html.matchAll(/class="lv-vasca-nome">([\s\S]*?)<\/p>/g)].map((x) => testo(x[1])),
    giornate,
    gare: [...new Set([...html.matchAll(/href="(\?gara=\d+[^"]*)"/g)].map((x) => x[1].replace(/&amp;/g, '&')))],
  }
}

// La data è dentro la manifestazione? (più giorni: tutti quelli dal primo all'ultimo)
export const contiene = (date, data) => date.length > 0 && date[0] <= data && data <= date[date.length - 1]

// La giornata giusta di una manifestazione di più giorni ("Sab 21 Novembre"); null se ha un giorno solo
export function giornataDi(evento, data) {
  const [, m, g] = data.split('-').map(Number)
  const cercata = new RegExp(`\\b0?${g}\\s+${MESI[m - 1]}`, 'i')
  return evento.giornate.find((x) => cercata.test(x.testo))?.giorno ?? null
}

const MEDAGLIE = { '🥇': 1, '🥈': 2, '🥉': 3 }

const link = (href) => href.replace(/&amp;/g, '&')

// Con più categorie la pagina della gara ne mostra una sola: le altre sono nelle linguette in alto.
// Si aprono solo quelle segnate ufficiali.
export function leggiLinguette(html) {
  return [...html.matchAll(/<a[^>]*href="(\?gara=\d+[^"]*)"[^>]*class="lv-tab(?![\w-])[^"]*"[^>]*>([\s\S]*?)<\/a>/g)]
    .filter((x) => x[2].includes('lv-s-ufficiale')).map((x) => link(x[1]))
}

// Le righe delle sole classifiche ufficiali di una pagina di gara
export function leggiRisultati(html) {
  const righe = []
  for (const carta of html.split(/class="lr-results-card"/).slice(1)) {
    const testata = carta.split(/<table/)[0]
    if (!/lr-badge-official"[^>]*>\s*Ufficiale\s*</.test(testata)) continue
    const titolo = uno(testata, /<h2[^>]*>([\s\S]*?)<\/h2>/)
    const [prova, ...resto] = titolo.split('—')
    const gara = leggiGara(prova.trim())
    if (!gara) continue // staffette e gare che l'app non conosce
    const classificati = Number(uno(testata, /class="lr-result-count">\s*(\d+)/)) || null
    for (const [, riga] of carta.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
      const cella = (nome) => uno(riga, new RegExp(`<td[^>]*class="lr-col-${nome}"[^>]*>([\\s\\S]*?)</td>`))
      const tempo = tempoApp(uno(riga, /class="lr-time"[^>]*>([\s\S]*?)<\/span>/).replace(':', "'"))
      const atleta = uno(riga, /<strong>([\s\S]*?)<\/strong>/)
      if (!tempo || !atleta) continue // non partito, squalificato, intestazione
      const pos = cella('pos')
      righe.push({ ...gara, atleta, societa: cella('society'), tempo, posizione: MEDAGLIE[pos] || Number(pos) || null, classificati, categoria: resto.join('—').trim() })
    }
  }
  return righe
}

const parole = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z]+/).filter(Boolean)

// Il sito scrive "Cognome Nome": cognome intero, poi il nome (anche solo il primo, se se ne hanno due)
export function stessoAtleta(atleta, voce) {
  const cognome = parole(atleta.cognome)
  const nome = parole(atleta.nome)
  if (!cognome.length || !nome.length) return false
  if (solo(voce) === solo(`${atleta.cognome}${atleta.nome}`)) return true
  const v = parole(voce)
  if (v.length <= cognome.length || v.slice(0, cognome.length).join('') !== cognome.join('')) return false
  const suo = v.slice(cognome.length)
  return (suo.length === 1 || nome.length === 1) && suo[0] === nome[0]
}

export function lettore(scarica = fetch) {
  const memoria = new Map()
  return (percorso) => {
    if (!memoria.has(percorso)) {
      memoria.set(percorso, (async () => {
        const r = await scarica(BASE + percorso, { headers: { 'User-Agent': 'SwimLine (app di squadra)' }, signal: AbortSignal.timeout(20000) })
        if (!r.ok) throw new Error(`Il sito UISP ha risposto ${r.status}`)
        return r.text()
      })())
    }
    return memoria.get(percorso)
  }
}

// Quattro pagine alla volta: abbastanza veloce senza pesare sul sito
async function aGruppi(lista, f) {
  const esiti = []
  for (let i = 0; i < lista.length; i += 4) esiti.push(...await Promise.all(lista.slice(i, i + 4).map(f)))
  return esiti
}

// Tutte le righe ufficiali delle società cercate, nelle manifestazioni di nuoto di quel giorno.
// giornata: { data, societa: [..], regione, citta: [..] }
export async function cercaGiornata({ data, societa, regione, citta = [] }, leggi = lettore()) {
  const errori = []
  const prova = async (percorso) => { try { return await leggi(percorso) } catch (e) { errori.push(e.message); return '' } }
  const [, mese, giorno] = data.split('-').map(Number)
  const elenco = [...leggiElenco(await prova('/risultati/')), ...leggiElenco(await prova('/risultati/manifestazioni/'))]
  const ids = [...new Set(elenco.filter((e) => !e.giorno || (e.giorno.m === mese && e.giorno.g <= giorno && giorno - e.giorno.g < 5)).map((e) => e.id))]
  const nostre = new Set(societa.map(solo).filter(Boolean))
  const righe = []
  // le nazionali per ultime, e solo se nelle altre non c'è nessuno dei nostri: sono enormi
  const nazionale = (id) => /\bNazionale\b/.test(elenco.find((e) => e.id === id).testo)
  ids.sort((a, b) => Number(nazionale(a)) - Number(nazionale(b)))
  for (const id of ids) {
    if (nazionale(id) && righe.length) break
    const base = `/gare/evento/${id}/live/`
    let evento = leggiEvento(await prova(base))
    if (!contiene(evento.date, data)) continue
    // della nostra regione, nazionale, oppure nella città segnata nel calendario della squadra
    const scritta = elenco.find((e) => e.id === id).testo
    const dove = solo([evento.nome, ...evento.vasche].join(' '))
    const vicina = (regione && scritta.includes(regione)) || /\bNazionale\b/.test(scritta) || citta.some((c) => solo(c).length > 2 && dove.includes(solo(c)))
    if (!vicina) continue
    const giornata = giornataDi(evento, data)
    if (evento.giornate.length > 1 && !giornata) continue
    if (giornata) evento = leggiEvento(await prova(`${base}?giorno=${giornata}`))
    const gare = evento.gare.filter((l) => !giornata || l.includes(`giorno=${giornata}`))
    const pagine = await aGruppi(gare, (l) => prova(base + l))
    const viste = new Set(gare)
    const altre = [...new Set(pagine.flatMap(leggiLinguette))].filter((l) => !viste.has(l))
    pagine.push(...await aGruppi(altre, (l) => prova(base + l)))
    for (const r of pagine.flatMap(leggiRisultati)) {
      if (nostre.has(solo(r.societa))) righe.push({ ...r, evento: id })
    }
  }
  return { righe, errori: [...new Set(errori)] }
}

const chiaveGara = (atletaId, g) => `${atletaId}|${g.distanza}|${g.stile}`

// Cosa scrivere: righe del sito + atleti della squadra + gare già nell'app in quel giorno.
// giornata: { data, nome, luogo }. Non cambia mai un tempo già scritto.
export function decidi({ righe, atleti, esistenti, giornata }) {
  const inserire = []
  const aggiornare = []
  const saltate = []
  const fuori = new Map() // gare di chi è della società ma nell'app non c'è
  const trovate = new Map()
  for (const r of righe) {
    const suoi = atleti.filter((a) => solo(a.societa) === solo(r.societa) && stessoAtleta(a, r.atleta))
    if (suoi.length !== 1) {
      if (suoi.length) saltate.push({ atleta: r.atleta, motivo: 'due atleti con lo stesso nome nell\'app' })
      else {
        const { atleta, distanza, stile, tempo, categoria, posizione, classificati } = r
        fuori.set(`${atleta}|${distanza}|${stile}`, { atleta, distanza, stile, tempo, categoria: categoria || null, posizione, classificati })
      }
      continue
    }
    const k = chiaveGara(suoi[0].id, r)
    if (!trovate.has(k)) trovate.set(k, { atleta: suoi[0], righe: [] })
    trovate.get(k).righe.push(r)
  }
  for (const [k, { atleta, righe: sue }] of trovate) {
    const r = sue[0]
    if (sue.some((x) => x.tempo !== r.tempo)) { saltate.push({ atleta: r.atleta, motivo: `due tempi diversi per ${r.distanza} ${r.stile}` }); continue }
    const piazzamento = { ente: 'UISP', categoria: r.categoria || null, posizione: r.posizione, classificati: r.classificati }
    const gia = esistenti.find((g) => chiaveGara(g.atleta_id, g) === k)
    if (!gia) {
      inserire.push({ atleta_id: atleta.id, nome_gara: giornata.nome, data_gara: giornata.data, luogo: giornata.luogo || null, distanza: r.distanza, stile: r.stile, vasca: 25, tempo: r.tempo, piazzamento, da_confermare: false })
    } else if (!gia.tempo) {
      aggiornare.push({ id: gia.id, tempoPrima: null, cambi: { tempo: r.tempo, piazzamento, da_confermare: false } })
    } else if (centesimi(gia.tempo) !== centesimi(r.tempo)) {
      saltate.push({ atleta: r.atleta, motivo: `${r.distanza} ${r.stile}: nell'app c'è ${gia.tempo}, sul sito ${r.tempo}` })
    } else if (!gia.piazzamento) {
      aggiornare.push({ id: gia.id, tempoPrima: gia.tempo, cambi: { piazzamento, da_confermare: false } })
    }
  }
  return { inserire, aggiornare, saltate, fuoriApp: [...fuori.values()] }
}
