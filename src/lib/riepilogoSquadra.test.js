import { describe, expect, it, vi } from 'vitest'
import { fineConfronto, intervalloSettimana, riepilogoPeriodo, settimanaDaRaccontare } from './riepilogo'
import { mesiPresenze, recordPerProva, riassuntoSquadra, tabellaCsv, testoSquadra } from './riepilogoSquadra'

// i test provano solo i calcoli: niente database
vi.mock('./supabaseClient', () => ({ supabase: {} }))

const piano = (data, x = {}) => ({ data, pubblicato: true, righe: [{ tipo_lavoro: 'A2', distanza: 100, ripetizioni: 20, stile: 'Stile libero' }], ...x })
const gara = (id, atleta_id, data_gara, tempo) => ({ id, atleta_id, data_gara, tempo, distanza: 50, stile: 'Stile libero', vasca: 25, nome_gara: 'Trofeo' })
const dati = {
  da: '2026-12-14', a: '2026-12-20',
  atleti: [{ id: 'a', nome: 'Anna', cognome: 'Prova' }, { id: 'b', nome: 'Luca', cognome: 'Esempio' }, { id: 'c', nome: 'Sara', cognome: 'Finta' }],
  piani: [piano('2026-12-14'), piano('2026-12-15', { pubblicato: false }), piano('2026-12-16', { visibilita: 'coach' }), piano('2026-12-07')],
  presenze: [
    { atleta_id: 'a', data: '2026-12-14', stato: 'presente' }, { atleta_id: 'a', data: '2026-12-15', stato: 'presente' },
    { atleta_id: 'b', data: '2026-12-14', stato: 'assente' }, { atleta_id: 'b', data: '2026-12-15', stato: 'assente' },
    { atleta_id: 'c', data: '2026-12-14', stato: 'non_penale' }, { atleta_id: 'c', data: '2026-12-15', stato: 'non_penale' },
    { atleta_id: 'a', data: '2026-12-08', stato: 'presente' }, // settimana prima: fuori
  ],
  gare: [gara('1', 'a', '2026-11-01', '32"00'), gara('2', 'a', '2026-12-19', '31"50')],
}

describe('riassunto della squadra', () => {
  const r = riassuntoSquadra(dati)
  it('conta presenze solo su quelle segnate, senza le giustificate', () => {
    expect([r.presenti, r.segnati, r.percentuale]).toEqual([2, 4, 50])
    expect(r.atleti.map((x) => x.percentuale)).toEqual([100, 0, null])
  })
  it('mai visti: due assenze e nessuna presenza, non chi è giustificato', () => {
    expect(r.maiVisti.map((x) => x.nome)).toEqual(['Luca'])
  })
  it('i km contano solo gli allenamenti che vedono anche gli atleti, e dice quanti ne mancano', () => {
    expect(r.metriTotali).toBe(2000)
    expect(r.metriMedi).toBe(2000)
    expect([r.sedute, r.seduteSenzaPiano]).toEqual([2, 1])
  })
  it('record con il nome dell\'atleta', () => {
    expect(r.record).toHaveLength(1)
    expect(r.record[0]).toMatchObject({ atleta: 'Anna P.', sec: 31.5, meglio: 0.5 })
  })
  it('il messaggio per la squadra ha i record ma non chi è mancato', () => {
    const t = testoSquadra(r, 'Titolo')
    expect(t).toContain('Presenze: 50%')
    expect(t).toContain('Km nuotati insieme: 2,0 (allenamenti contati: 1 su 2)')
    expect(t).toContain('Anna P.: 50 stile libero in gara')
    expect(t).not.toContain('Luca')
  })
  it('squadra vuota o senza dati: nessun numero inventato', () => {
    const v = riassuntoSquadra({ da: dati.da, a: dati.a })
    expect([v.percentuale, v.metriMedi, v.record.length]).toEqual([null, 0, 0])
  })
})

it('più record sulla stessa prova diventano uno, con tutto il miglioramento', () => {
  const r = riassuntoSquadra({ ...dati, gare: [...dati.gare, gara('3', 'a', '2026-12-20', '31"00')] })
  expect(r.record).toHaveLength(2)
  expect(recordPerProva(r.record)).toMatchObject([{ sec: 31, meglio: 1 }])
})

it('tabella per Excel: virgola decimale e nessuna formula nei nomi', () => {
  const r = riassuntoSquadra({ ...dati, atleti: [{ id: 'a', nome: '=1+1;"x"', cognome: '' }] })
  const [, riga] = tabellaCsv(r).split('\r\n')
  expect(riga).toBe('"\'=1+1;""x""";2;0;0;100;2,0;1;1')
})

it('presenze per mese', () => {
  expect(mesiPresenze([{ data: '2026-11-02', stato: 'assente' }, { data: '2026-10-02', stato: 'presente' }]).map((m) => [m.mese, m.percentuale]))
    .toEqual([['2026-10', 100], ['2026-11', 0]])
})

describe('la settimana', () => {
  it('presenze segnate anche senza allenamento scritto: mai "2 su 1"', () => {
    const r = riepilogoPeriodo({ ...dati, presenze: dati.presenze.filter((p) => p.atleta_id === 'a'), piani: [piano('2026-12-14')], gare: [] })
    expect([r.presenti, r.segnati, r.allenamentiProgramma, r.presentiSenzaKm]).toEqual([2, 2, 1, 1])
  })
  it('in Oggi: sabato e domenica quella in corso, lunedì (solo oggi) quella finita', () => {
    const l = '2026-12-14'
    expect(settimanaDaRaccontare('2026-12-19', '2026-12-19')).toBe(l)
    expect(settimanaDaRaccontare('2026-12-20', '2026-12-22')).toBe(l)
    expect(settimanaDaRaccontare('2026-12-21', '2026-12-21')).toBe(l)
    expect(settimanaDaRaccontare('2026-12-21', '2026-12-22')).toBe(null)
    expect(settimanaDaRaccontare('2026-12-22', '2026-12-22')).toBe(null)
    expect(settimanaDaRaccontare('2026-12-26', '2026-12-22')).toBe(null)
  })
  it('il confronto si ferma allo stesso giorno se la settimana è in corso', () => {
    expect(fineConfronto('2026-12-27', '2026-12-22')).toBe('2026-12-15')
    expect(fineConfronto('2026-12-20', '2026-12-22')).toBe('2026-12-13')
  })
  it('intervallo a cavallo di due mesi', () => {
    expect(intervalloSettimana('2026-12-14')).toBe('14 – 20 dicembre')
    expect(intervalloSettimana('2026-12-28')).toBe('28 dicembre – 3 gennaio')
  })
})
