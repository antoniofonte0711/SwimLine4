import { describe, expect, it, vi } from 'vitest'
vi.mock('./supabaseClient', () => ({ supabase: {} }))
import { applicaPeriodo, meseDi, periodoDi, pulisciPeriodi, settimanaDi } from './periodi'

describe('periodi del calendario', () => {
  it('trova la settimana da lunedì a domenica', () => {
    expect(settimanaDi('2026-12-16')).toEqual({ da: '2026-12-14', a: '2026-12-20' })
    expect(settimanaDi('2026-12-20')).toEqual({ da: '2026-12-14', a: '2026-12-20' })
  })
  it('trova il mese intero', () => {
    expect(meseDi('2026-02-10')).toEqual({ da: '2026-02-01', a: '2026-02-28' })
  })
  it('segna un periodo e lo ritrova', () => {
    const p = applicaPeriodo([], '2026-12-14', '2026-12-20', 'C')
    expect(periodoDi(p, '2026-12-17')).toBe('C')
    expect(periodoDi(p, '2026-12-21')).toBe(null)
  })
  it('una settimana dentro un mese taglia il mese in due', () => {
    const mese = applicaPeriodo([], '2026-12-01', '2026-12-31', 'C')
    const p = applicaPeriodo(mese, '2026-12-14', '2026-12-20', 'S')
    expect(periodoDi(p, '2026-12-10')).toBe('C')
    expect(periodoDi(p, '2026-12-15')).toBe('S')
    expect(periodoDi(p, '2026-12-25')).toBe('C')
  })
  it('togliere il periodo lascia il resto', () => {
    const mese = applicaPeriodo([], '2026-12-01', '2026-12-31', 'PG')
    const p = applicaPeriodo(mese, '2026-12-14', '2026-12-20', null)
    expect(periodoDi(p, '2026-12-15')).toBe(null)
    expect(periodoDi(p, '2026-12-21')).toBe('PG')
  })
  it('scarta i dati storti', () => {
    expect(pulisciPeriodi([{ da: 'x', a: 'y', tipo: 'C' }, { da: '2026-12-01', a: '2026-12-02', tipo: 'Z' }, null])).toEqual([])
    expect(pulisciPeriodi(null)).toEqual([])
  })
})
