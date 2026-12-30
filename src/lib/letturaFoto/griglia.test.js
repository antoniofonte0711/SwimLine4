import { expect, it, vi } from 'vitest'
import { leggiGriglia } from './griglia'
import { correggiPeriodi } from './correggiPeriodi'
import { leggiPeriodi } from '../leggiPeriodi'

vi.mock('../supabaseClient', () => ({ supabase: {} }))
const oggi = '2026-12-29'
// disegna un foglio: ogni riga è [altezza, { x: testo }]
const foglio = (righe) => righe.map(([y, celle]) => ({ testo: 'x', sicurezza: 0.9, pezzi: Object.entries(celle).map(([x, testo]) => ({ testo, sicurezza: 0.9, cx: Number(x), cy: y, w: testo.length * 14, h: 30 })) }))
const testo = (f) => leggiGriglia(foglio(f), { oggi })?.testo.split('\n')
const testa = [100, { 200: 'L', 300: 'M', 400: 'M', 500: 'G', 600: 'V', 700: 'S', 800: 'D' }]

it('calendario del mese: numeri, sigle sotto, periodo di fianco', () => {
  expect(testo([[40, { 500: 'DICEMBRE' }], testa,
    [160, { 300: '1', 400: '2', 500: '3', 600: '4', 700: '5', 800: '6' }], [200, { 300: 'C1', 500: 'A2', 920: 'carico' }],
    [260, { 200: '7', 300: '8', 400: '9', 500: '70', 600: '11', 700: '12', 800: '13' }], [300, { 200: 'B1', 300: 'CI', 600: 'C1+A2', 920: 'scarico' }],
  ])).toEqual(['dicembre 2026', '30/11 - 6/12 carico: mar C1, gio A2', '7/12 - 13/12 scarico: lun B1, mar C1, ven C1+A2'])
})
it('tabella con le date a sinistra', () => {
  expect(testo([[100, { 380: 'Lun', 480: 'Mar', 580: 'Mer', 680: 'Gio', 780: 'Ven' }],
    [160, { 60: '7-13 dic', 220: 'carico', 380: 'C1', 480: 'B1', 780: 'A2' }], [220, { 60: '14-20 dic', 220: 'PG', 380: 'A2', 580: 'C3' }],
  ])).toEqual(['7-13 dic carico: lun C1, mar B1, ven A2', '14-20 dic PG: lun A2, mer C3'])
})
it('settimane senza date, e settimane in colonna', () => {
  expect(testo([[40, { 500: 'Gennaio 2027' }], testa, [160, { 200: 'C1', 400: 'B1', 920: 'C' }], [220, { 300: 'A2', 920: 'S' }]]))
    .toEqual(['gennaio 2027', 'Settimana 1 carico: lun C1, mer B1', 'Settimana 2 scarico: mar A2'])
  expect(testo([[40, { 300: '7-13 dic', 500: '14-20 dic' }], [80, { 300: 'carico', 500: 'scarico' }], [120, { 60: 'Lun', 300: 'C1', 500: 'A2' }],
    [160, { 60: 'Mar', 300: 'B1' }], [200, { 60: 'Mer', 500: 'B1' }], [240, { 60: 'Gio', 300: 'C1', 500: 'A2' }]]))
    .toEqual(['7-13 dic carico: lun C1, mar B1, gio C1', '14-20 dic scarico: lun A2, mer B1, gio A2'])
})
it('date con la barra letta male', () => {
  const con = (d) => testo([[100, { 380: 'Lun', 480: 'Mar', 580: 'Mer', 680: 'Gio' }], [160, { 60: d, 220: 'carico', 380: 'C1' }]])[0]
  expect(con('14112-20112')).toBe('14/12 - 20/12 carico: lun C1')
  expect(con('3011-6112')).toBe('30/11 - 6/12 carico: lun C1')
  expect(con('28112-311')).toBe('28/12 - 3/1 carico: lun C1')
  expect(con('1W12-20/12')).toBe('14/12 - 20/12 carico: lun C1')
  expect(con('14/12-18/12')).toBe('14/12 - 20/12 carico: lun C1')
  expect(con('15/12-17/12')).toBe('15/12-17/12 carico: lun C1')
})
it('una lettera dei giorni non letta non sposta le colonne', () => {
  expect(testo([[40, { 500: 'DICEMBRE' }], [100, { 200: 'L', 400: 'M', 500: 'G', 600: 'V', 800: 'D' }], [160, { 200: '7', 300: '8', 400: '9' }], [200, { 300: 'C1' }]]))
    .toEqual(['dicembre 2026', '7/12 - 13/12: mar C1'])
})
it('un elenco normale non è una griglia', () => {
  expect(leggiGriglia(foglio([[40, { 200: '14/12 - 20/12 carico' }], [80, { 200: '21/12 - 27/12 scarico' }]]), { oggi })).toBe(null)
  expect(correggiPeriodi([{ testo: '14/12 - 20/12 carico', sicurezza: 0.9 }], { oggi }).testo).toBe('14/12 - 20/12 carico')
})

it('dal testo della griglia ai giorni', () => {
  const r = leggiPeriodi('dicembre 2026\n30/11 - 6/12 carico: mar C1, gio A2\n7/12 - 13/12 scarico: lun B1, ven C1+A2\n14/12 - 20/12: dom Tecnica', { oggi })
  expect(r.trovati).toEqual([{ da: '2026-11-30', a: '2026-12-06', tipo: 'C' }, { da: '2026-12-07', a: '2026-12-13', tipo: 'S' }])
  expect(r.giorni).toEqual([{ data: '2026-12-01', categorie: ['C1'] }, { data: '2026-12-03', categorie: ['A2'] }, { data: '2026-12-07', categorie: ['B1'] }, { data: '2026-12-11', categorie: ['C1', 'A2'] }, { data: '2026-12-20', categorie: ['Tecnica'] }])
  expect(r.nonCapite).toEqual([])
  expect(leggiPeriodi('gennaio 2027\nSettimana 1 carico: lun C1', { oggi }).giorni).toEqual([{ data: '2026-12-28', categorie: ['C1'] }])
  expect(leggiPeriodi('Settimana 1 carico: lun C1', { oggi })).toMatchObject({ servePrima: true, giorni: [] })
  expect(leggiPeriodi('7-13 carico: lun C1', { oggi })).toMatchObject({ serveMese: true, giorni: [] })
  expect(leggiPeriodi('7-13 dic carico: lunedì C1, mar X9', { oggi })).toMatchObject({ nonCapite: ['mar x9'], giorni: [{ data: '2026-12-07', categorie: ['C1'] }] })
  expect(leggiPeriodi('dicembre carico: lun C1', { oggi })).toMatchObject({ giorni: [] })
})
