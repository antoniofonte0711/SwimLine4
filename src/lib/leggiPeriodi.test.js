import { describe, expect, it, vi } from 'vitest'
import { dateInsolite, inContrasto, leggiPeriodi, unisciPeriodi } from './leggiPeriodi'
import { correggiPeriodi, correggiRigaPeriodi } from './letturaFoto/correggiPeriodi'


vi.mock('./supabaseClient', () => ({ supabase: {} }))
const oggi = '2026-12-29' // stagione 2026/27
const letti = (t, x) => leggiPeriodi(t, { oggi, ...x }).trovati.map((p) => `${p.da} ${p.a} ${p.tipo}`)
const no = (t) => { const r = leggiPeriodi(t, { oggi }); expect(r.trovati).toEqual([]); return r.nonCapite }

describe('programma della stagione', () => {
  it('intervalli di date, scritti in tanti modi', () => {
    const atteso = ['2026-12-14 2026-12-20 C']
    for (const t of ['14/12 - 20/12 carico', 'dal 14 al 20 dicembre: carico', '14-20 dic C', 'Carico 14.12-20.12', 'CARICO dal 14/12/2026 al 20/12/2026',
      'lun 14/12 - dom 20/12 carico', 'settimana 14-20 dicembre carico', 'Settimana 5: 14/12-20/12 carico', '1) 14/12 – 20/12 carico', '14/12 20/12 carico', '14-20 dicembre carico 45 km', 'dal 14/12 al 20 carico']) {
      expect(letti(t), t).toEqual(atteso)
    }
    expect(letti("dall'8 al 14 marzo scarico")).toEqual(['2027-03-08 2027-03-14 S'])
  })
  it('anno della stagione, a cavallo dei mesi e di Capodanno', () => {
    expect(letti('28/12 - 3/1 scarico')).toEqual(['2026-12-28 2027-01-03 S'])
    expect(letti('28-3 gennaio scarico')).toEqual(['2026-12-28 2027-01-03 S'])
    expect(letti('28/12/2026 - 3/1 scarico')).toEqual(['2026-12-28 2027-01-03 S'])
    expect(letti('28/12 - 3/1/2027 scarico')).toEqual(['2026-12-28 2027-01-03 S'])
    expect(letti('7-13 settembre carico')).toEqual(['2026-09-07 2026-09-13 C'])
    expect(leggiPeriodi('24-30 agosto carico', { oggi: '2026-08-10' }).trovati[0].da).toBe('2026-08-24')
  })
  it('mesi interi', () => {
    expect(letti('Gennaio: carico')).toEqual(['2027-01-01 2027-01-31 C'])
    expect(letti('dicembre - febbraio carico')).toEqual(['2026-12-01 2027-02-28 C'])
    expect(letti('gennaio e marzo scarico')).toEqual(['2027-01-01 2027-01-31 S', '2027-03-01 2027-03-31 S'])
    expect(letti('Dicembre\ncarico\nGennaio\nscarico')).toEqual(['2026-12-01 2026-12-31 C', '2027-01-01 2027-01-31 S'])
  })
  it('un giorno solo vale la sua settimana', () => {
    expect(letti('settimana del 16/12 PG')).toEqual(['2026-12-14 2026-12-20 PG'])
    expect(letti('mar 15/12 carico')).toEqual(['2026-12-14 2026-12-20 C'])
  })
  it('il mese come titolo, e il mese che continua', () => {
    expect(letti('DICEMBRE\n7-13 carico\n14-20 scarico\nGENNAIO 2027\n4-10 prep. gara')).toEqual(['2026-12-07 2026-12-13 C', '2026-12-14 2026-12-20 S', '2027-01-04 2027-01-10 PG'])
    expect(letti('14/12 - 20/12 C\n21-27 S\n28-3 C\n4-10 S')).toEqual(['2026-12-14 2026-12-20 C', '2026-12-21 2026-12-27 S', '2026-12-28 2027-01-03 C', '2027-01-04 2027-01-10 S'])
  })
  it('tabelle e colonne', () => {
    expect(letti('7-13 dic C 14-20 dic S')).toEqual(['2026-12-07 2026-12-13 C', '2026-12-14 2026-12-20 S'])
    expect(letti('7/12 14/12 21/12\nC S PG')).toEqual(['2026-12-07 2026-12-13 C', '2026-12-14 2026-12-20 S', '2026-12-21 2026-12-27 PG'])
    expect(letti('Gennaio Febbraio\nC S')).toEqual(['2027-01-01 2027-01-31 C', '2027-02-01 2027-02-28 S'])
    expect(letti('CARICO\n7-13 dic\n21-27 dic\nSCARICO\n14-20 dic')).toEqual(['2026-12-07 2026-12-13 C', '2026-12-21 2026-12-27 C', '2026-12-14 2026-12-20 S'])
    expect(letti('14-20 dic\ncarico\n21-27 dic\nscarico')).toEqual(['2026-12-14 2026-12-20 C', '2026-12-21 2026-12-27 S'])
  })
  it('settimane numerate: chiede quando comincia la prima', () => {
    const t = 'Settimana 1 carico\nSettimane 2-3 carico\n4a settimana scarico'
    expect(leggiPeriodi(t, { oggi })).toMatchObject({ trovati: [], servePrima: true })
    expect(letti(t, { primaSettimana: '2027-01-05' })).toEqual(['2027-01-04 2027-01-10 C', '2027-01-11 2027-01-24 C', '2027-01-25 2027-01-31 S'])
    expect(letti('Sett. Tipo\n1 C\n2 S', { primaSettimana: '2027-01-04' })).toEqual(['2027-01-04 2027-01-10 C', '2027-01-11 2027-01-17 S'])
    expect(letti('settimane 1, 2 e 3 carico', { primaSettimana: '2027-01-04' })).toHaveLength(3)
    expect(letti('prima settimana di marzo scarico')).toEqual(['2027-03-01 2027-03-07 S'])
  })
  it('altre scritture', () => {
    expect(letti('7-13 sett C')).toEqual(['2026-09-07 2026-09-13 C'])
    expect(letti('DICEMBRE\nsettimana 1 carico\nsettimana 2 scarico')).toEqual(['2026-11-30 2026-12-06 C', '2026-12-07 2026-12-13 S'])
    expect(letti('Dicembre 7-13 carico, 14-20 scarico\nGennaio 4-10 carico')).toEqual(['2026-12-07 2026-12-13 C', '2026-12-14 2026-12-20 S', '2027-01-04 2027-01-10 C'])
    expect(letti('Carico: 7-13 dic, 21-27 dic\nScarico: 14-20 dic')).toHaveLength(3)
    expect(letti('Carico 7/12-13/12 e 21/12-27/12')).toHaveLength(2)
    expect(letti('14 dicembre / 20 dicembre 2026 preparazione alla gara')).toEqual(['2026-12-14 2026-12-20 PG'])
  })
  it('quello che non torna non si segna', () => {
    expect(no('14-20 dic')).toEqual(['14-20 dic'])
    expect(no('dal 14/12 carico')).toHaveLength(1)
    expect(no('14-20 dic carico poi scarico')).toHaveLength(1)
    expect(no('30/2 - 5/3 carico')).toHaveLength(1)
    expect(no('14-20 carico')).toHaveLength(1)
    expect(no('Stagione 2026/27\nC = carico S = scarico\nPiscina di Corsico')).toEqual([])
  })
})

it('i periodi corti restano dentro quelli lunghi, e i contrasti si vedono', () => {
  const t = leggiPeriodi('21-27 dicembre scarico\ndicembre carico', { oggi }).trovati
  expect(unisciPeriodi([], t)).toEqual([{ da: '2026-12-01', a: '2026-12-20', tipo: 'C' }, { da: '2026-12-21', a: '2026-12-27', tipo: 'S' }, { da: '2026-12-28', a: '2026-12-31', tipo: 'C' }])
  expect(inContrasto(t)).toEqual([])
  expect(inContrasto(leggiPeriodi('14-20 dic C\n18-24 dic S', { oggi }).trovati)).toHaveLength(2)
})

it('le date insolite si segnalano', () => {
  const insolite = (t) => dateInsolite(leggiPeriodi(t, { oggi }).trovati[0])
  expect(['14-20 dic C', '14-19 dic C', 'gennaio C', '14/12 - 10/1 C'].map(insolite)).toEqual([false, false, false, false])
  expect(['27/12 - 27/12 C', '17-20 dic C'].map(insolite)).toEqual([true, true])
})

it('scambi tipici della lettura', () => {
  const t = (x) => correggiRigaPeriodi(x).testo
  expect(t('l4/12 - 2O/12 5carico')).toBe('14/12 - 20/12 scarico')
  expect(t('21/12-27/12carico')).toBe('21/12-27/12 carico')
  expect(t('dal 14 a/ 2o dicembre: scarico')).toBe('dal 14 al 20 dicembre: scarico')
  expect(t('14/12 - 20112 S')).toBe('14/12 - 20/12 S')
  expect(t('Dicenbre')).toBe('dicembre')
  expect(correggiRigaPeriodi('14/12 - 20/12 carico').dubbia).toBe(false)
  expect(correggiPeriodi([{ testo: '14/12 - 20/12 5carico', sicurezza: 0.9 }]).dubbi).toHaveLength(1)
})
