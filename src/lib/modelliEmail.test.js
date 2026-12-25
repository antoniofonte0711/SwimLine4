import { describe, expect, it } from 'vitest'
import { riempi, sconosciute } from './modelliEmail'

describe('modelli email', () => {
  it('mette gli esempi al posto delle variabili', () => {
    expect(riempi('Ciao {{nome}}, benvenuto in {{ societa }}')).toBe('Ciao Giulia, benvenuto in Nuoto Club Esempio')
  })
  it('lascia visibili e segnala quelle che non esistono', () => {
    expect(riempi('{{cognome}}')).toBe('{{cognome}}')
    expect(sconosciute('{{nome}} {{cognome}} {{cognome}}')).toEqual(['cognome'])
  })
})
