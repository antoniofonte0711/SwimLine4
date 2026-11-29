// I quadratini di un giorno nel calendario del coach: "Gara" e le categorie scelte per l'allenamento.
const BREVI = { Riscaldamento: 'Risc.', Attivazione: 'Attiv.', Tecnica: 'Tecn.', Ipossia: 'Ipos.', Defaticamento: 'Defat.', Sciolto: 'Sciol.' }
export const siglaBreve = (s = '') => (s.startsWith('Passo gara') ? `PG${s.split(' ').pop()}` : BREVI[s] || s)

export const categorieDi = (piano) => (Array.isArray(piano?.categorie) ? piano.categorie.filter(Boolean) : [])

// [{ testo, tipo, bozza }] — tipo '' = gara. Senza categoria scelta non compare nulla (non la si indovina).
export function etichetteGiorno(piano, gara) {
  const bozza = !!piano && !piano.pubblicato
  return [
    gara ? { testo: 'Gara', tipo: '', bozza: false } : null,
    ...categorieDi(piano).map((tipo) => ({ testo: siglaBreve(tipo), tipo, bozza })),
  ].filter(Boolean)
}

// Raccoglie per data: { '2026-11-25': [etichette] }
export function etichettePerData(piani = [], gare = []) {
  const perPiano = Object.fromEntries(piani.map((p) => [p.data, p]))
  const diGara = new Set(gare.map((g) => g.data_gara))
  const out = {}
  new Set([...Object.keys(perPiano), ...diGara]).forEach((d) => {
    const l = etichetteGiorno(perPiano[d], diGara.has(d))
    if (l.length) out[d] = l
  })
  return out
}
