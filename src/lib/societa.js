import { testoCsv } from './csv'
import { dataLocale } from './lavori'
import { dataIt, perCognome, percentualePresenze, statoCertificato } from './segreteria'

// Conti della società nel gestionale (migrazione 94): quote e quadro delle squadre

export const STATI_QUOTA = { scaduta: 'Scaduta', da_pagare: 'Da pagare', pagata: 'Pagata' }
export const statoQuota = (q, oggi = dataLocale()) => (q.pagata_il ? 'pagata' : q.scadenza < oggi ? 'scaduta' : 'da_pagare')

export const euro = (n) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' }).format(Number(n) || 0)

// "45", "45,50", "1.200,00", "45.5" -> numero; null se non è un importo
export function leggiImporto(testo) {
  let s = String(testo ?? '').replace(/[€\s]/g, '')
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null
  const n = Number(s)
  return n > 0 && n <= 100000 ? n : null
}

// in centesimi, per non sbagliare le somme
export function totaliQuote(quote, oggi = dataLocale()) {
  const t = { incassato: 0, da_incassare: 0, scaduto: 0 }
  quote.forEach((q) => {
    const c = Math.round(Number(q.importo) * 100)
    const stato = statoQuota(q, oggi)
    if (stato === 'pagata') t.incassato += c
    else t.da_incassare += c
    if (stato === 'scaduta') t.scaduto += c
  })
  return { incassato: t.incassato / 100, da_incassare: t.da_incassare / 100, scaduto: t.scaduto / 100 }
}

// Prima le scadute (le più vecchie in cima), poi da pagare, poi le pagate più recenti
export function perScadenza(quote, oggi = dataLocale()) {
  const posto = (q) => Object.keys(STATI_QUOTA).indexOf(statoQuota(q, oggi))
  return [...quote].sort((a, b) => posto(a) - posto(b)
    || (a.pagata_il ? b.scadenza.localeCompare(a.scadenza) : a.scadenza.localeCompare(b.scadenza)) || perCognome(a, b))
}

export const csvQuote = (quote, nomeSquadra, oggi = dataLocale()) => testoCsv([
  ['Cognome', 'Nome', 'Squadra', 'Causale', 'Importo', 'Scadenza', 'Stato', 'Pagata il'],
  ...quote.map((q) => [q.cognome, q.nome, nomeSquadra(q.squadra_id), q.causale, Number(q.importo).toFixed(2).replace('.', ','), dataIt(q.scadenza), STATI_QUOTA[statoQuota(q, oggi)], dataIt(q.pagata_il)]),
])

const conto = (atleti, quote, oggi) => {
  const c = { atleti: atleti.length, presenti: 0, assenti: 0, ok: 0, in_scadenza: 0, scaduto: 0, manca: 0 }
  atleti.forEach((a) => {
    c.presenti += a.presenti
    c.assenti += a.assenti
    c[statoCertificato(a.certificato, oggi)] += 1
  })
  const { scaduto, ...soldi } = totaliQuote(quote, oggi)
  return { ...c, presenze: percentualePresenze(c), ...soldi, soldi_scaduti: scaduto }
}

// squadre: quelle della società (gestione_dati); dati: gestione_segreteria per squadra
export function quadroSocieta(squadre, dati, quote, oggi = dataLocale()) {
  const righe = squadre.map((s) => ({
    id: s.id, nome: s.nome,
    coach: s.coach.filter((c) => c.stato !== 'in_attesa').map((c) => c.nome).join(', '),
    ...conto(dati[s.id]?.atleti || [], quote.filter((q) => q.squadra_id === s.id), oggi),
  }))
  // il totale conta anche le quote di chi oggi non è in nessuna squadra della società
  return { righe, totale: conto(squadre.flatMap((s) => dati[s.id]?.atleti || []), quote, oggi) }
}

export const csvQuadro = ({ righe, totale }) => testoCsv([
  ['Squadra', 'Coach', 'Atleti', 'Presenze %', 'Certificati in regola', 'In scadenza', 'Scaduti', 'Mancanti', 'Da incassare', 'Di cui scaduto', 'Incassato'],
  ...[...righe, { ...totale, nome: 'Totale', coach: '' }].map((r) => [r.nome, r.coach, r.atleti, r.presenze, r.ok, r.in_scadenza, r.scaduto, r.manca,
    ...[r.da_incassare, r.soldi_scaduti, r.incassato].map((n) => n.toFixed(2).replace('.', ','))]),
])
