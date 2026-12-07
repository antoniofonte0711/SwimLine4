import { describe, expect, it } from 'vitest'
import { calendarioIcs, collegamenti } from './calendarioPersonale'
import { etichettePerData } from './etichetteGiorno'

const piano = {
  id: 'p1', data: '2026-12-02', pubblicato: true, categorie: ['C1', 'Passo gara 100'], titolo: '',
  righe: [{ tipo_lavoro: 'C1', distanza: 75, ripetizioni: 12, stile: 'Stile libero', ripartenza: `1'30"` }],
}

describe('quadratini del calendario', () => {
  it('gara prima, poi le categorie scelte; senza categoria nulla', () => {
    const e = etichettePerData(
      [piano, { data: '2026-12-03', pubblicato: false, categorie: ['B2'], righe: [] }, { data: '2026-12-04', pubblicato: true, righe: piano.righe }],
      [{ data_gara: '2026-12-02' }, { data_gara: '2026-12-02' }],
    )
    expect(e['2026-12-02'].map((x) => x.testo)).toEqual(['Gara', 'C1', 'PG100'])
    expect(e['2026-12-03']).toEqual([{ testo: 'B2', tipo: 'B2', bozza: true }])
    expect(e['2026-12-04']).toBeUndefined()
  })
  it('gare del calendario FIN: "Gara" se si partecipa, "FIN?" tratteggiato se non si è risposto', () => {
    const e = etichettePerData([piano], [], { '2026-12-02': 'forse', '2026-12-05': 'si', '2026-12-08': 'forse' })
    expect(e['2026-12-02'].map((x) => x.testo)).toEqual(['FIN?', 'C1', 'PG100'])
    expect(e['2026-12-05']).toEqual([{ testo: 'Gara', tipo: '', bozza: false }])
    expect(e['2026-12-08']).toEqual([{ testo: 'FIN?', tipo: '', bozza: true }])
  })
})

describe('calendario personale', () => {
  it('eventi di un giorno intero, con categoria, programma e gare', () => {
    const t = calendarioIcs({
      squadra: 'Squadra Prova',
      allenamenti: [piano, { id: 'p2', data: '2026-12-31', pubblicato: false, righe: [] }],
      gare: [{ data: '2026-12-06', nome: 'Trofeo, prova', luogo: 'Lodi' }],
    })
    const unito = t.replace(/\r\n /g, '')
    expect(unito).toContain('X-WR-CALNAME:SwimLine4 Squadra Prova')
    expect(unito).toContain('SUMMARY:🏊 C1 · Passo gara 100')
    expect(unito).toContain(`12×75 Stile libero · C1 · rip. 1'30"`)
    expect(unito).toContain('SUMMARY:🏊 Allenamento (bozza)')
    expect(unito).toContain('SUMMARY:🏆 Gara: Trofeo\\, prova')
    expect(unito).toContain('UID:gara-2026-12-06-trofeo-prova@swimline4')
    expect(unito).toContain('DTEND;VALUE=DATE:20270101')
    expect(unito.match(/BEGIN:VEVENT/g)).toHaveLength(3)
  })
  it('collegamenti per Apple e Google', () => {
    const c = collegamenti('abc', 'https://esempio.it')
    expect(c.apple).toBe('webcal://esempio.it/api/calendario?k=abc')
    expect(c.google).toContain(encodeURIComponent(c.apple))
  })
})

describe('gare non FIN nel calendario del coach', () => {
  it('quadratino UISP, anche insieme a una gara FIN e prima dei lavori', () => {
    const e = etichettePerData(
      [{ data: '2027-01-17', pubblicato: true, categorie: ['A2'] }],
      [], { '2027-01-17': 'si' },
      [{ data: '2027-01-17', ente: 'UISP' }, { data: '2027-02-21', ente: 'UISP' }],
    )
    expect(e['2027-01-17'].map((x) => x.testo)).toEqual(['Gara', 'UISP', 'A2'])
    expect(e['2027-02-21'].map((x) => x.testo)).toEqual(['UISP'])
  })
})
