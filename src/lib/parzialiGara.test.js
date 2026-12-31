import { describe, expect, it, vi } from 'vitest'
import { parzialiGara } from './parzialiGara'

vi.mock('./supabaseClient', () => ({ supabase: {} }))

const p = (g) => parzialiGara(g).map((x) => [x.a, x.passaggio, x.p50, x.p100])

describe('parziali di gara ogni 50 e ogni 100 m', () => {
  it('200 con i passaggi ogni 50 m', () => {
    expect(p({ distanza: 200, tempo: `2'12"08`, passaggi: [`29"24`, `1'02"55`, `1'37"33`] })).toEqual([
      [50, `29"24`, `29"24`, null],
      [100, `1'02"55`, `33"31`, `1'02"55`],
      [150, `1'37"33`, `34"78`, null],
      [200, `2'12"08`, `34"75`, `1'09"53`],
    ])
  })
  it('100 con il solo passaggio ai 50', () => {
    expect(p({ distanza: 100, tempo: `1'00"00`, passaggi: [`29"00`] }))
      .toEqual([[50, `29"00`, `29"00`, null], [100, `1'00"00`, `31"00`, `1'00"00`]])
  })
  it('gare vecchie con i passaggi ogni 25 m', () => {
    const passaggi = [`14"00`, `30"00`, `46"00`, `1'02"00`, `1'18"00`, `1'35"00`, `1'52"00`]
    expect(p({ distanza: 200, tempo: `2'08"00`, passaggi }).map((r) => r.slice(2)))
      .toEqual([[`30"00`, null], [`32"00`, `1'02"00`], [`33"00`, null], [`33"00`, `1'06"00`]])
  })
  it('se mancano dei passaggi non inventa i parziali', () => {
    expect(p({ distanza: 400, tempo: `4'40"00`, passaggi: [`32"00`, `1'07"00`, `1'42"00`, `2'18"00`] }).slice(-2))
      .toEqual([[200, `2'18"00`, `36"00`, `1'11"00`], [400, `4'40"00`, null, null]])
  })
  it('1500: 30 righe', () => {
    const passaggi = Array.from({ length: 29 }, (_, i) => `${Math.floor(((i + 1) * 35) / 60)}'${String(((i + 1) * 35) % 60).padStart(2, '0')}"00`.replace(/^0'/, ''))
    const r = parzialiGara({ distanza: 1500, tempo: `17'30"00`, passaggi })
    expect(r).toHaveLength(30)
    expect(r.every((x) => x.p50 === `35"00`)).toBe(true)
    expect(r[29].p100).toBe(`1'10"00`)
  })
  it('nei 50, senza passaggi o senza tempi non mostra nulla', () => {
    expect(p({ distanza: 50, tempo: `27"00`, passaggi: [`13"00`] })).toEqual([])
    expect(p({ distanza: 200, tempo: `2'10"00`, passaggi: [] })).toEqual([])
    expect(p({ distanza: 200, tempo: null, passaggi: null })).toEqual([])
  })
})
