import { describe, expect, it, vi } from 'vitest'
import { confronto, elencoGare, giorniSettimana, proveNuotate, righeStagione, settimaneStagione, tabellone } from './campo'

vi.mock('./supabaseClient', () => ({ supabase: {} }))

const gara = (x) => ({ id: Math.random(), atleta_id: 'a', nome_gara: 'Trofeo', data_gara: '2027-01-10', distanza: 100, stile: 'Stile libero', vasca: 25, tempo: null, ...x })

describe('settimane', () => {
  it('lunedì-domenica, anche a cavallo dell\'anno', () => {
    const g = giorniSettimana('2027-01-01')
    expect([g[0], g[6], g.length]).toEqual(['2026-12-28', '2027-01-03', 7])
  })
  it('tutta la stagione, dalla settimana del 1° settembre', () => {
    const s = settimaneStagione({ inizio: '2026-09-01', fine: '2027-07-31' })
    expect([s[0], s.at(-1), s.length]).toEqual(['2026-08-31', '2027-07-26', 48])
  })
  it('km scritti, km fatti (solo pubblicati e già passati) e gare della settimana', () => {
    const p = (data, x) => ({ data, righe: [{ distanza: 100, ripetizioni: 10 }], pubblicato: true, visibilita: 'squadra', ...x })
    const [r] = righeStagione({ lunedi: ['2027-01-04'], oggi: '2027-01-06', piani: [p('2027-01-04'), p('2027-01-05', { pubblicato: false }), p('2027-01-08')], gare: [gara({}), gara({ atleta_id: 'b' })] })
    expect([r.previsti, r.fatti, r.allenamenti, r.gare.length]).toEqual([3000, 1000, 3, 1])
  })
})

describe('tabellone', () => {
  const righe = [
    gara({ data_gara: '2026-11-01', tempo: `1'05"00` }), gara({ data_gara: '2026-12-01', tempo: `1'04"00` }),
    gara({ data_gara: '2026-12-02', tempo: `59"00`, vasca: 50 }),
    gara({ tempo_iscrizione: `1'03"50`, orario: '09:30:00' }),
  ]
  it('solo gare future, col migliore nella stessa vasca', () => {
    const t = tabellone(righe, '2026-12-25')
    expect(t.gare.map((g) => [g.nome, g.orario])).toEqual([['Trofeo', '09:30:00']])
    expect(t.celle['a|2027-01-10|Trofeo']).toMatchObject([{ prova: '100 SL', orario: '09:30', iscrizione: `1'03"50`, personale: `1'04"00` }])
  })
  it('gare senza nome non entrano', () => {
    expect(elencoGare([{ nome_gara: '', data_gara: '2027-01-01' }])).toEqual([])
  })
})

describe('confronto', () => {
  const righe = [gara({ data_gara: '2026-10-01', tempo: `1'06"00` }), gara({ data_gara: '2026-11-01', tempo: `1'04"00` }), gara({ atleta_id: 'b', data_gara: '2026-11-01', tempo: `1'02"00` })]
  it('prove nuotate e andamento', () => {
    const [p] = proveNuotate(righe, ['a', 'b'])
    expect([p.chiave, p.volte]).toEqual(['100|Stile libero|25', 3])
    const c = confronto(righe, ['a', 'b', 'c'], p.chiave)
    expect(c.punti).toEqual([{ data: '2026-10-01', a: 66 }, { data: '2026-11-01', a: 64, b: 62 }])
    expect(c.riepilogo).toEqual([{ id: 'a', gare: 2, primo: 66, ultimo: 64, migliore: 64 }, { id: 'b', gare: 1, primo: 62, ultimo: 62, migliore: 62 }, { id: 'c', gare: 0 }])
  })
})
