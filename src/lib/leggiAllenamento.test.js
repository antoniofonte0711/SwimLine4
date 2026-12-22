import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./supabaseClient', () => ({ supabase: {} }))
import { leggiAllenamento, parolaInNumero } from './leggiAllenamento'
import { impostaRegistro } from './tipiLavoro'

// "8x100 Stile libero B1 1'30" | nota" per leggere le prove a colpo d'occhio
const breve = (r) => [`${r.serie ? r.serie.giri + 'g ' : ''}${r.ripetizioni}x${r.distanza} ${r.stile} ${r.tipo_lavoro}`,
  (r.ripartenze || [r.ripartenza]).filter(Boolean).join(' '), r.note].filter(Boolean).join(' | ')
const leggi = (t) => leggiAllenamento(t).righe.map(breve)

afterEach(() => impostaRegistro({}))

describe('leggiAllenamento', () => {
  it('capisce i modi di scrivere un lavoro', () => {
    for (const t of ["8x100 sl B1 rip 1'30", '8 × 100 stile libero b1 ripartenza 1:30', 'B1 8*100 crawl rip 130', "8x100m sl b 1 a 1'30\"",
      'otto per cento stile libero B uno ripartenza un minuto e trenta', '8% stile B1 ripartenza un minuto e mezzo']) {
      expect(leggi(t), t).toEqual([`8x100 Stile libero B1 | 1'30"`])
    }
    expect(leggi('4 per 50 gambe ripartenza 1 minuto')).toEqual([`4x50 Stile libero Gambe | 1'00"`])
    expect(leggi('4x100 passo gara 200 dorso rip 2\'')).toEqual([`4x100 Dorso Passo gara 200 | 2'00"`])
    expect(leggi('1500 a scelta A2')).toEqual(['1x1500 A scelta A2'])
  })

  it('numeri a parole', () => {
    expect(['otto', 'ventuno', 'trentotto', 'cento', 'duecento', 'millecinquecento', 'duemila', 'dorso', 'sciolto'].map(parolaInNumero))
      .toEqual([8, 21, 38, 100, 200, 1500, 2000, null, null])
  })

  it('titoli, elenchi puntati, totale e più lavori sulla stessa riga', () => {
    expect(leggi('Riscaldamento:\n- 400 sl\n- 4x50 tecnica\n\n1) 8x100 B1\n200 sciolto\nTotale 1600')).toEqual([
      '1x400 Stile libero Riscaldamento', '4x50 Stile libero Tecnica', '8x100 Stile libero B1', '1x200 Stile libero Sciolto'])
    expect(leggi("4x100 a2 rip 1'40 8x50 ds b1 rip 50\" poi 200 sciolto")).toEqual([
      `4x100 Stile libero A2 | 1'40"`, '8x50 Dorso B1 | 50"', '1x200 Stile libero Sciolto'])
  })

  it('la descrizione di una vasca non diventa un altro lavoro', () => {
    expect(leggi('4x100 A2 25 forte, 75 piano')).toEqual(['4x100 Stile libero A2 | 25 forte, 75 piano'])
    expect(leggi('4x100 A2 25 ds + 75 sl')).toHaveLength(1)
    expect(leggi('8x50 A2 (25 ds + 25 sl)')).toHaveLength(1)
    expect(leggi('400 A2 respirazione a 5')).toEqual(['1x400 Stile libero A2 | respirazione a 5'])
  })

  it('ripartenze che scalano o diverse', () => {
    expect(leggi("4x100 B2 rip 1'40 a scalare 5")).toEqual([`4x100 Stile libero B2 | 1'40" 1'35" 1'30" 1'25"`])
    expect(leggi("3x100 B2 rip 1'40-1'30-1'20")).toEqual([`3x100 Stile libero B2 | 1'40" 1'30" 1'20"`])
  })

  it('recupero e tempo da fare non sono la ripartenza: restano nella nota', () => {
    expect(leggi('8x50 C1 rec 20"')).toEqual(['8x50 Stile libero C1 | rec 20"'])
    expect(leggi("4x100 C1 in 1'10")).toEqual(["4x100 Stile libero C1 | in 1'10"])
  })

  it('serie a giri: ripetizioni di un giro, stessa serie per tutti', () => {
    const { righe } = leggiAllenamento("3x(4x50 + 200) B1 rec 1'\n400 sciolto")
    expect(righe.map(breve)).toEqual(['3g 4x50 Stile libero B1', '3g 1x200 Stile libero B1', '1x400 Stile libero Sciolto'])
    expect(righe[0].serie).toBe(righe[1].serie)
    expect(righe[0].serie.recupero).toBe(`1'00"`)
    expect(leggi('3 giri di 400-300-200 A2 dorso')).toEqual(['3g 1x400 Dorso A2', '3g 1x300 Dorso A2', '3g 1x200 Dorso A2'])
    expect(leggi('2x4x50 C3')).toEqual(['2g 4x50 Stile libero C3'])
    expect(leggi('3 giri:\n4x50 C2\n100 sciolto\n\n400 A2')).toEqual(['3g 4x50 Stile libero C2', '3g 1x100 Stile libero Sciolto', '1x400 Stile libero A2'])
  })

  it('quello che non è sicuro si dice', () => {
    const avvisi = (t) => leggiAllenamento(t).avvisi.map((a) => a.testo).join(' ')
    expect(avvisi('8x100 sl')).toMatch(/Tipo di lavoro non scritto/)
    expect(avvisi('8x100 A1')).toMatch(/A1 non è tra i tuoi tipi/)
    expect(avvisi("8x50 C1 1'")).toMatch(/preso come ripartenza/)
    expect(avvisi('4x100 B1 2 sl 2 dorso')).toMatch(/più stili/)
    expect(avvisi("8x100 sl B1 rip 1'30")).toBe('')
  })

  it('righe che non sono lavori o fuori misura restano fuori, senza rompere niente', () => {
    expect(leggiAllenamento('Ciao ragazzi, domani alle 18\n100x100 sl\n8x100 B1').nonCapite).toEqual(['Ciao ragazzi, domani alle 18', '100x100 sl'])
    for (const t of ['', '\n\n', 'x', '(((', '3 giri', '0x100', '8x', "'\"", '3x(', '9'.repeat(300), '8x100 '.repeat(200)]) {
      expect(() => leggiAllenamento(t), t).not.toThrow()
    }
    expect(leggiAllenamento('3 giri').righe).toEqual([])
  })

  it('le sigle aggiunte dal coach contano, quelle spente no', () => {
    impostaRegistro({ extra: [{ sigla: 'A1', origine: 'squadra' }], spunte: { B1: false } })
    expect(leggi('8x100 A1')).toEqual(['8x100 Stile libero A1'])
    expect(leggiAllenamento('8x100 B1').avvisi[0].testo).toMatch(/B1 non è tra i tuoi tipi/)
  })

  it('una riga che finisce con "1x" non si attacca a quella sotto', () => {
    expect(leggi('4x50 A2 3-3-3 c1x\n4x25 rem')).toHaveLength(2)
  })
})
