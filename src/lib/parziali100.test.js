import { describe, expect, it, vi } from 'vitest'
import { parziali100 } from './parziali100'

vi.mock('./supabaseClient', () => ({ supabase: {} }))

const p = (g) => parziali100(g).map((x) => `${x.a}:${x.tempo}`)

describe('tempo di ogni 100 m in gara', () => {
  it('passaggi ogni 50 m', () => {
    expect(p({ distanza: 200, tempo: `2'10"00`, passaggi: [`30"00`, `1'03"00`, `1'36"50`] }))
      .toEqual([`100:1'03"00`, `200:1'07"00`])
  })
  it('gare vecchie con i passaggi ogni 25 m', () => {
    const passaggi = [`14"00`, `30"00`, `46"00`, `1'02"00`, `1'18"00`, `1'35"00`, `1'52"00`]
    expect(p({ distanza: 200, tempo: `2'08"00`, passaggi })).toEqual([`100:1'02"00`, `200:1'06"00`])
  })
  it('se manca un passaggio salta solo i 100 che non si possono calcolare', () => {
    expect(p({ distanza: 400, tempo: `4'40"00`, passaggi: [`32"00`, `1'07"00`, `1'42"00`, `2'18"00`] }))
      .toEqual([`100:1'07"00`, `200:1'11"00`])
  })
  it('sotto i 200 m o senza tempi non mostra nulla', () => {
    expect(p({ distanza: 100, tempo: `1'00"00`, passaggi: [`29"00`] })).toEqual([])
    expect(p({ distanza: 200, tempo: null, passaggi: [] })).toEqual([])
  })
})
