// L'orologio da vasca: a ogni istante, dove stanno le quattro lancette.
// Non si contano i secondi uno per uno (gli errori si sommerebbero): la posizione si ricava ogni volta dall'ora.
// L'ora del telefono si legge all'apertura e a ogni ritorno sull'app; in mezzo si va avanti col contatore interno
// del telefono, che non salta se il sistema corregge l'ora mentre si nuota.

// Una lancetta ogni 15 secondi, come sull'orologio appeso in piscina: la nera segna i secondi dell'ora vera
export const LANCETTE = [
  { colore: '#0a0a0a', avanti: 0 },
  { colore: '#d19a14', avanti: 15 },
  { colore: '#d2161c', avanti: 30 },
  { colore: '#04703a', avanti: 45 },
]

export const nuovoOrologio = (ora = Date.now, contatore = () => performance.now()) => {
  let scarto = ora() - contatore()
  return {
    adesso: () => scarto + contatore(), // millisecondi, come Date.now()
    rileggi: () => { scarto = ora() - contatore() },
  }
}

// Gradi in senso orario a partire dallo 0 in alto: un giro intero in 60 secondi
export const gradi = (ms, avanti = 0) => (((ms % 60000) + avanti * 1000) % 60000) * 0.006
