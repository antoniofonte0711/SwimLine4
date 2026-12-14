import { describe, expect, it } from 'vitest'
import { eventiVuoti, schedaAl, scriviCronometro, segna, velocitaMassima } from './vasche'

// due vasche: Via a 2 s, si muove dopo 0,7 s, muri a 20 s e 39 s
function prova() {
  let e = eventiVuoti()
  e = segna(e, 'via', 2)
  e = segna(e, 'movimento', 2.7)
  e = segna(e, 'uscita', 6, 8.5)
  for (const t of [7, 8.4, 9.9]) e = segna(e, 'bracciata', t)
  e = segna(e, 'muro', 20)
  e = segna(e, 'uscita', 23, 19) // ritorno: esce a 19 m dal muro di partenza = 6 m dal muro opposto
  for (const t of [25, 26.5]) e = segna(e, 'bracciata', t)
  return segna(e, 'muro', 39)
}

describe('scheda delle vasche', () => {
  const e = prova()
  it('prima del Via non c\'è cronometro; la reazione compare quando si muove', () => {
    expect(schedaAl(e, 1).cronometro).toBeNull()
    expect(schedaAl(e, 2.3).reazione).toBeNull()
    expect(schedaAl(e, 2.7).reazione).toBeCloseTo(0.7)
  })
  it('le bracciate salgono una alla volta e ripartono da zero a ogni vasca', () => {
    expect(schedaAl(e, 6.9).bracciate).toBe(0)
    expect(schedaAl(e, 8.4).bracciate).toBe(2)
    expect(schedaAl(e, 19).bracciate).toBe(3)
    expect(schedaAl(e, 21).bracciate).toBe(0)
    expect(schedaAl(e, 45).parziali.map((p) => p.bracciate)).toEqual([3, 2])
  })
  it('il cronometro va avanti fino in fondo e a ogni muro resta il parziale', () => {
    const s = schedaAl(e, 50)
    expect(s.cronometro).toBeCloseTo(48)
    expect(s.parziali.map((p) => p.tempo)).toEqual([18, 19])
    expect(s.parziali.map((p) => p.totale)).toEqual([18, 37])
    expect(schedaAl(e, 30).media).toBeCloseTo(25 / 18)
  })
  it('subacquea: la linea cresce dal muro e si ferma sull\'uscita, anche al ritorno', () => {
    expect(schedaAl(e, 4).subacquea).toMatchObject({ finita: false, muro: 0, metri: 4.25 })
    expect(schedaAl(e, 10).subacquea).toMatchObject({ finita: true, metri: 8.5 })
    expect(schedaAl(e, 24).subacquea).toMatchObject({ finita: true, muro: 25, metri: 6, arrivo: 19 })
    expect(schedaAl(e, 45).parziali.map((p) => p.subacquea)).toEqual([8.5, 6])
  })
  it('senza Via la prima vasca non inventa un tempo', () => {
    const s = schedaAl(segna(eventiVuoti(), 'muro', 20), 25)
    expect(s.parziali[0].tempo).toBeNull()
    expect(s.cronometro).toBeNull()
  })
  it('una seconda uscita nella stessa vasca sostituisce la prima; doppio tocco ignorato', () => {
    const x = segna(e, 'uscita', 6.5, 9)
    expect(schedaAl(x, 10).subacquea.metri).toBe(9)
    expect(segna(e, 'bracciata', 7.05).bracciate).toHaveLength(e.bracciate.length)
  })
  it('scrive i tempi come in piscina', () => {
    expect(scriviCronometro(0.7)).toBe('0"70')
    expect(scriviCronometro(74.329)).toBe('1\'14"33')
    expect(scriviCronometro(null)).toBe('—')
  })
})

describe('arrivo', () => {
  it("dopo l'ultimo muro non conta una vasca in più e tiene il totale delle bracciate", () => {
    const e = { via: 1, movimento: null, muri: [20, 40], bracciate: [5, 8, 25, 28, 31], uscite: [] }
    expect(schedaAl(e, 45)).toMatchObject({ arrivato: true, vasca: 2, bracciate: 3 })
    // alla virata, con altre cose segnate dopo, è la vasca nuova che parte da zero
    expect(schedaAl(e, 21)).toMatchObject({ arrivato: false, vasca: 2, bracciate: 0 })
  })
})

describe('senza Via', () => {
  it('il cronometro parte dal primo movimento e la reazione resta vuota', () => {
    const e = { via: null, movimento: 5.85, muri: [22.5], bracciate: [], uscite: [] }
    const s = schedaAl(e, 30)
    expect(s.reazione).toBeNull()
    expect(s.daMovimento).toBe(true)
    expect(s.cronometro).toBeCloseTo(24.15)
    expect(s.parziali[0].tempo).toBeCloseTo(16.65)
  })
})

describe('velocità massima', () => {
  const e = { via: 0, movimento: 0.5, muri: [], bracciate: [], uscite: [{ t: 3, d: 6 }] }
  it('ignora la subacquea e le misure poco affidabili', () => {
    const serie = { t: [1, 4, 5, 6], v: [2.5, 1.6, 2.9, 1.8], aff: ['alta', 'alta', 'bassa', 'media'], fase: [] }
    expect(velocitaMassima(serie, e, 10)).toBe(1.8)
    expect(velocitaMassima(serie, e, 4.5)).toBe(1.6)
  })
  it('senza misure buone resta vuota', () => {
    expect(velocitaMassima({ t: [4], v: [1.5], aff: ['bassa'] }, e, 10)).toBeNull()
    expect(velocitaMassima(null, e, 10)).toBeNull()
    // un solo punto "medio" in mezzo a misure sbagliate: non è credibile
    const quasiTutteCattive = { t: [4, 5, 6, 7, 8], v: [1.7, 0.4, 3, 0.2, 2.2], aff: ['media', 'bassa', 'bassa', 'bassa', 'bassa'] }
    expect(velocitaMassima(quasiTutteCattive, e, 10)).toBeNull()
  })
})

describe('arrivo senza bracciate segnate', () => {
  it('dopo la virata resta la vasca in corso', () => {
    const e = { via: null, movimento: 5.85, muri: [22.5], bracciate: [], uscite: [] }
    expect(schedaAl(e, 30)).toMatchObject({ arrivato: false, vasca: 2, bracciateSegnate: false })
  })
})
