// I quadratini di un giorno nel calendario del coach: "Gara" e le categorie scelte per l'allenamento.
import { programmato } from './programmazione.js'

const BREVI = { Riscaldamento: 'Risc.', Attivazione: 'Attiv.', Tecnica: 'Tecn.', Ipossia: 'Ipos.', Defaticamento: 'Defat.', Sciolto: 'Sciol.' }
export const siglaBreve = (s = '') => (s.startsWith('Passo gara') ? `PG${s.split(' ').pop()}` : BREVI[s] || s)

export const categorieDi = (piano) => (Array.isArray(piano?.categorie) ? piano.categorie.filter(Boolean) : [])

// [{ testo, tipo, bozza, programmato? }] — tipo '' = gara. Senza categoria scelta non compare nulla (non la si indovina).
export function etichetteGiorno(piano, gara) {
  const bozza = !!piano && !piano.pubblicato
  const attesa = programmato(piano) ? { programmato: true } : {}
  return [
    gara ? { testo: 'Gara', tipo: '', bozza: false } : null,
    ...categorieDi(piano).map((tipo) => ({ testo: siglaBreve(tipo), tipo, bozza, ...attesa })),
  ].filter(Boolean)
}

// Raccoglie per data: { '2026-11-25': [etichette] }
// fin: gare del calendario FIN { '2026-12-05': 'si' | 'forse' } — "si" = la squadra partecipa (come una gara),
// "forse" = il coach non ha ancora risposto (quadratino tratteggiato "FIN?")
// altre: gare non FIN della squadra [{ data, ente }] — quadratino con il nome dell'ente ("UISP")
export function etichettePerData(piani = [], gare = [], fin = {}, altre = []) {
  const perPiano = Object.fromEntries(piani.map((p) => [p.data, p]))
  const diGara = new Set([...gare.map((g) => g.data_gara), ...Object.keys(fin).filter((d) => fin[d] === 'si')])
  const out = {}
  new Set([...Object.keys(perPiano), ...diGara, ...Object.keys(fin), ...altre.map((a) => a.data)]).forEach((d) => {
    const l = etichetteGiorno(perPiano[d], diGara.has(d))
    if (!diGara.has(d) && fin[d] === 'forse') l.unshift({ testo: 'FIN?', tipo: '', bozza: true })
    const enti = [...new Set(altre.filter((a) => a.data === d).map((a) => a.ente))]
    l.splice(l.filter((x) => !x.tipo).length, 0, ...enti.map((testo) => ({ testo, tipo: '', bozza: false })))
    if (l.length) out[d] = l
  })
  return out
}
