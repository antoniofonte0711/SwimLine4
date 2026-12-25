import { describe, expect, it } from 'vitest'
import { daTesto, persone } from './importa'

describe('importa atleti', () => {
  it('legge le celle incollate da Excel con i titoli in altro ordine', () => {
    const r = persone(daTesto('Email\tCognome\tNome\nA@x.it\tRossi\tAnna\n\nsenza\tBo\tLuca'))
    expect(r.valide).toEqual([{ nome: 'Anna', cognome: 'Rossi', email: 'a@x.it' }])
    expect(r.scartate).toBe(1)
  })
  it('legge un CSV senza titoli e salta le email doppie', () => {
    const r = persone(daTesto('Anna;Rossi;a@x.it\nAnna;Rossi;a@x.it'))
    expect(r.valide).toHaveLength(1)
    expect(r.scartate).toBe(1)
  })
})
