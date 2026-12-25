import { describe, expect, it } from 'vitest'
import { aperte, COLONNE, diSocieta, inOrdine, puoDireAncora } from './assistenza'

const s = (id, extra) => ({ id, stato: 'nuova', urgente: false, societa_id: null, created_at: '2026-12-25T10:00:00Z', ...extra })

describe('assistenza', () => {
  it('mette prima le urgenti, poi chi aspetta da più tempo', () => {
    const lista = [s(1, { created_at: '2026-12-25T12:00:00Z' }), s(2), s(3, { urgente: true, created_at: '2026-12-25T13:00:00Z' })]
    expect(inOrdine(lista).map((x) => x.id)).toEqual([3, 2, 1])
  })
  it('conta le aperte e filtra per società', () => {
    const lista = [s(1, { societa_id: 'a' }), s(2, { stato: 'risolta' }), s(3)]
    expect(aperte(lista)).toBe(2)
    expect(diSocieta(lista, '')).toHaveLength(3)
    expect(diSocieta(lista, 'a').map((x) => x.id)).toEqual([1])
    expect(diSocieta(lista, 'senza').map((x) => x.id)).toEqual([2, 3])
  })
  it('lascia dire "c’è ancora" solo dopo la presa in carico', () => {
    expect(COLONNE.filter((c) => puoDireAncora({ stato: c.id })).map((c) => c.id)).toEqual(['vista', 'in_corso', 'risolta'])
  })
})
