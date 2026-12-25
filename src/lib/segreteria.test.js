import { describe, expect, it, vi } from 'vitest'
import { chiaveSegno, contaMese, cosaDaFare, csvAtleti, csvMese, daAvvisare, giorniDelMese, perUrgenza, percentualePresenze, spostaMese, statoCertificato } from './segreteria'

vi.mock('./supabaseClient', () => ({ supabase: {} }))

const OGGI = '2026-12-25'
const atleta = (x) => ({ id: x.nome, cognome: 'Rossi', certificato: null, avvisato_il: null, presenti: 0, assenti: 0, giustificati: 0, ...x })

describe('certificati', () => {
  it('scaduto, in scadenza entro 30 giorni, in regola o mancante', () => {
    expect(['2026-12-24', '2026-12-25', '2027-01-24', '2027-01-25', null].map((d) => statoCertificato(d, OGGI)))
      .toEqual(['scaduto', 'in_scadenza', 'in_scadenza', 'ok', 'manca'])
  })
  it('i più urgenti stanno in alto', () => {
    const l = [atleta({ nome: 'ok', certificato: '2027-06-01' }), atleta({ nome: 'manca' }), atleta({ nome: 'presto', certificato: '2027-01-02' }), atleta({ nome: 'scaduto', certificato: '2026-11-01' })]
    expect(perUrgenza(l, OGGI).map((a) => a.nome)).toEqual(['scaduto', 'presto', 'manca', 'ok'])
  })
  it('non si avvisa due volte in 3 giorni, né chi è in regola', () => {
    const adesso = Date.parse('2026-12-25T10:00:00Z')
    expect(daAvvisare(atleta({ nome: 'a' }), OGGI, adesso)).toBe(true)
    expect(daAvvisare(atleta({ nome: 'a', avvisato_il: '2026-12-24T10:00:00Z' }), OGGI, adesso)).toBe(false)
    expect(daAvvisare(atleta({ nome: 'a', avvisato_il: '2026-12-22T09:00:00Z' }), OGGI, adesso)).toBe(true)
    expect(daAvvisare(atleta({ nome: 'a', certificato: '2027-12-01' }), OGGI, adesso)).toBe(false)
  })
})

describe('presenze del mese', () => {
  it('giorni e mesi, anche a cavallo dell\'anno', () => {
    expect(giorniDelMese('2027-02')).toHaveLength(28)
    expect(giorniDelMese('2028-02').at(-1)).toBe('2028-02-29')
    expect([spostaMese('2026-12', 1), spostaMese('2027-01', -1)]).toEqual(['2027-01', '2026-12'])
  })
  it('conta il mese: le giustificate non pesano', () => {
    const segni = { [chiaveSegno('a', '2026-12-01')]: 'presente', [chiaveSegno('a', '2026-12-02')]: 'assente', [chiaveSegno('a', '2026-12-03')]: 'non_penale' }
    expect(contaMese('a', giorniDelMese('2026-12'), segni)).toEqual({ presenti: 1, assenti: 1, nonPenale: 1, percentuale: 50 })
    expect(csvMese([atleta({ id: 'a', nome: 'Anna' })], ['2026-12-01', '2026-12-02'], segni).split('\r\n')[1]).toBe('Rossi Anna;P;A;1;1;0;50')
  })
  it('senza presenze la percentuale resta vuota', () => {
    expect(percentualePresenze(atleta({ nome: 'a' }))).toBeNull()
  })
})

it('il file per Excel del capo non contiene anno e tesserini', () => {
  const a = [atleta({ nome: 'Anna', anno: 2012, id_fin: '123', certificato: '2027-03-01' })]
  expect(csvAtleti(a, false, OGGI)).not.toContain('123')
  expect(csvAtleti(a, true, OGGI)).toContain('Rossi;Anna;2012;')
})

describe('da fare', () => {
  const squadra = { persone_si: true, richieste: [{}], coach: [{ stato: 'in_attesa' }, { stato: 'primo' }] }
  it('mette insieme richieste, certificati e presenze', () => {
    const dati = { atleti: [atleta({ nome: 'Anna', certificato: '2026-01-01' }), atleta({ nome: 'Luca', certificato: '2027-09-01' })], scoperti: [{ data: '2026-12-22', segnati: 3, atleti: 20 }] }
    expect(cosaDaFare(squadra, dati, OGGI).map((c) => [c.id, c.titolo])).toEqual([
      ['richieste', '2 persone da approvare'], ['scaduto', '1 certificato scaduto'], ['presenze', '1 giorno con presenze da segnare'],
    ])
  })
  it('tutto a posto = niente da fare', () => {
    expect(cosaDaFare({ ...squadra, richieste: [], coach: [] }, { atleti: [], scoperti: [] }, OGGI)).toEqual([])
  })
})
