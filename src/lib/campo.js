import { metriPiano, addGiorni, settimanaDi } from './pianoSquadra'
import { tempoInSecondi } from './tempo'

// Conti del gestionale per il "campo": settimane della stagione, tabellone delle gare e confronto tra atleti

export const giorniSettimana = (giorno) => {
  const [lunedi] = settimanaDi(giorno)
  return Array.from({ length: 7 }, (_, i) => addGiorni(lunedi, i))
}

// I lunedì dalla settimana del 1° giorno della stagione a quella dell'ultimo
export function settimaneStagione({ inizio, fine }) {
  const l = []
  for (let g = settimanaDi(inizio)[0]; g <= fine; g = addGiorni(g, 7)) l.push(g)
  return l
}

const nelPeriodo = (data, lunedi) => data >= lunedi && data <= addGiorni(lunedi, 6)

// Gare diverse (stesso nome e giorno = una sola), in ordine di data
export function elencoGare(righe = []) {
  const m = new Map()
  righe.forEach((g) => {
    const nome = g.nome_gara || g.nome
    const data = g.data_gara || g.data
    if (!nome || !data) return
    const chiave = `${data}|${nome}`
    const c = m.get(chiave) || { chiave, nome, data, luogo: null, orario: null, note: null }
    c.luogo ||= g.luogo || null
    c.note ||= g.note || g.nota || null
    if (g.orario && (!c.orario || g.orario < c.orario)) c.orario = g.orario
    m.set(chiave, c)
  })
  return [...m.values()].sort((a, b) => a.chiave.localeCompare(b.chiave))
}

// Una riga per settimana: km scritti (tutti i piani), km fatti (pubblicati agli atleti fino a oggi) e gare
export function righeStagione({ lunedi, piani = [], gare = [], oggi }) {
  const elenco = elencoGare(gare)
  return lunedi.map((l) => {
    const suoi = piani.filter((p) => nelPeriodo(p.data, l))
    return {
      lunedi: l,
      previsti: suoi.reduce((s, p) => s + metriPiano(p.righe || []), 0),
      fatti: suoi.filter((p) => p.pubblicato && p.visibilita !== 'coach' && p.data <= oggi).reduce((s, p) => s + metriPiano(p.righe || []), 0),
      allenamenti: suoi.filter((p) => p.righe?.length).length,
      gare: elenco.filter((g) => nelPeriodo(g.data, l)),
    }
  })
}

const SIGLE = { 'Stile libero': 'SL', Dorso: 'DO', Rana: 'RA', Farfalla: 'FA', Delfino: 'FA', Misti: 'MX' }
export const provaBreve = (g) => `${g.distanza} ${SIGLE[g.stile] || g.stile}`
const stessaProva = (a, b) => a.distanza === b.distanza && a.stile === b.stile && (a.vasca || 25) === (b.vasca || 25)

// Il tempo migliore già nuotato in gara in quella prova (stessa vasca) prima di quel giorno
export function personale(gare, g) {
  const tempi = gare.filter((x) => x.atleta_id === g.atleta_id && x.data_gara < g.data_gara && stessaProva(x, g) && tempoInSecondi(x.tempo) !== null)
  return tempi.sort((a, b) => tempoInSecondi(a.tempo) - tempoInSecondi(b.tempo))[0]?.tempo || null
}

// Chi fa cosa nelle gare in arrivo: { gare, celle: { 'atleta|chiave gara': [prove] } }
export function tabellone(righe, oggi) {
  const future = righe.filter((g) => g.data_gara >= oggi)
  const celle = {}
  ;[...future].sort((a, b) => String(a.orario || '99').localeCompare(String(b.orario || '99')) || (a.ordine ?? 0) - (b.ordine ?? 0))
    .forEach((g) => {
      const k = `${g.atleta_id}|${g.data_gara}|${g.nome_gara}`
      ;(celle[k] ||= []).push({
        id: g.id, prova: provaBreve(g), orario: g.orario?.slice(0, 5) || null, iscrizione: g.tempo_iscrizione || null,
        personale: personale(righe, g), daConfermare: !!g.da_confermare,
      })
    })
  return { gare: elencoGare(future), celle }
}

// Le prove con almeno un tempo, dalla più nuotata
export function proveNuotate(gare, atleti) {
  const n = new Map()
  gare.filter((g) => atleti.includes(g.atleta_id) && tempoInSecondi(g.tempo) !== null).forEach((g) => {
    const chiave = `${g.distanza}|${g.stile}|${g.vasca || 25}`
    const c = n.get(chiave) || { chiave, etichetta: `${provaBreve(g)} · vasca ${g.vasca || 25}`, volte: 0 }
    c.volte += 1
    n.set(chiave, c)
  })
  return [...n.values()].sort((a, b) => b.volte - a.volte || a.etichetta.localeCompare(b.etichetta, 'it', { numeric: true }))
}

// Per il grafico: una riga per data con il tempo (in secondi) di ogni atleta; per la tabella: primo, ultimo e migliore
export function confronto(gare, atleti, prova) {
  const tempi = gare.filter((g) => atleti.includes(g.atleta_id) && `${g.distanza}|${g.stile}|${g.vasca || 25}` === prova && tempoInSecondi(g.tempo) !== null)
    .map((g) => ({ atleta: g.atleta_id, data: g.data_gara, sec: tempoInSecondi(g.tempo) }))
    .sort((a, b) => a.data.localeCompare(b.data))
  const perData = new Map()
  tempi.forEach((t) => {
    const riga = perData.get(t.data) || { data: t.data }
    riga[t.atleta] = Math.min(t.sec, riga[t.atleta] ?? Infinity)
    perData.set(t.data, riga)
  })
  const riepilogo = atleti.map((id) => {
    const suoi = tempi.filter((t) => t.atleta === id)
    if (!suoi.length) return { id, gare: 0 }
    return { id, gare: suoi.length, primo: suoi[0].sec, ultimo: suoi[suoi.length - 1].sec, migliore: Math.min(...suoi.map((t) => t.sec)) }
  })
  return { punti: [...perData.values()], riepilogo }
}
