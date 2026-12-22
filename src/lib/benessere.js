// "Com'è andata?" dopo l'allenamento (migrazione 86): tre domande, una riga di tasti ciascuna.
// Il valore salvato è un numero: le parole si possono cambiare qui senza toccare i dati.
export const DOMANDE = [
  { campo: 'fatica', nome: 'Fatica', voci: [[1, 'Facile'], [2, 'Leggera'], [3, 'Media'], [4, 'Dura'], [5, 'Al limite']] },
  { campo: 'sonno', nome: 'Sonno di stanotte', voci: [[1, 'Male'], [2, 'Così così'], [3, 'Bene']] },
  { campo: 'dolori', nome: 'Dolori', voci: [[0, 'Nessuno'], [1, 'Un po\''], [2, 'Forti']] },
]

export const GIORNI_PER_RISPONDERE = 2 // oltre a oggi, come nella banca dati

const parola = (campo, v) => DOMANDE.find((d) => d.campo === campo).voci.find(([n]) => n === v)?.[1]
const risposto = (v) => v !== null && v !== undefined

export const completo = (r) => DOMANDE.every((d) => risposto(r?.[d.campo]))

// "Fatica dura · Sonno bene · Dolori nessuno": solo le domande a cui si è risposto
export const riassunto = (r) => DOMANDE.filter((d) => risposto(r?.[d.campo]))
  .map((d) => `${d.campo === 'sonno' ? 'Sonno' : d.nome} ${parola(d.campo, r[d.campo]).toLowerCase()}`).join(' · ')

// Quanti giorni fa era (negativo = futuro)
const giorniFa = (giorno, oggi) => Math.round((new Date(oggi + 'T12:00:00') - new Date(giorno + 'T12:00:00')) / 86400000)
export const siPuoRispondere = (giorno, oggi) => {
  const n = giorniFa(giorno, oggi)
  return n >= 0 && n <= GIORNI_PER_RISPONDERE
}

// Per il coach: prima i dolori, poi chi ha fatto più fatica, poi chi ha dormito peggio
export const perIlCoach = (righe = []) => [...righe].filter((r) => riassunto(r)).sort((a, b) =>
  (b.dolori ?? 0) - (a.dolori ?? 0) || (b.fatica ?? 0) - (a.fatica ?? 0) || (a.sonno ?? 9) - (b.sonno ?? 9))
