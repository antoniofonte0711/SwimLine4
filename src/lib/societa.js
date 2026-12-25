import { testoCsv } from './csv'
import { dataLocale } from './lavori'
import { percentualePresenze, statoCertificato } from './segreteria'

// Il quadro della società nel gestionale: atleti, presenze e certificati, squadra per squadra

const conto = (atleti, oggi) => {
  const c = { atleti: atleti.length, presenti: 0, assenti: 0, ok: 0, in_scadenza: 0, scaduto: 0, manca: 0 }
  atleti.forEach((a) => {
    c.presenti += a.presenti
    c.assenti += a.assenti
    c[statoCertificato(a.certificato, oggi)] += 1
  })
  return { ...c, presenze: percentualePresenze(c) }
}

// squadre: quelle della società (gestione_dati); dati: gestione_segreteria per squadra
export function quadroSocieta(squadre, dati, oggi = dataLocale()) {
  const righe = squadre.map((s) => ({
    id: s.id, nome: s.nome,
    coach: s.coach.filter((c) => c.stato !== 'in_attesa').map((c) => c.nome).join(', '),
    ...conto(dati[s.id]?.atleti || [], oggi),
  }))
  return { righe, totale: conto(squadre.flatMap((s) => dati[s.id]?.atleti || []), oggi) }
}

export const csvQuadro = ({ righe, totale }) => testoCsv([
  ['Squadra', 'Coach', 'Atleti', 'Presenze %', 'Certificati in regola', 'In scadenza', 'Scaduti', 'Mancanti'],
  ...[...righe, { ...totale, nome: 'Totale', coach: '' }].map((r) => [r.nome, r.coach, r.atleti, r.presenze, r.ok, r.in_scadenza, r.scaduto, r.manca]),
])
