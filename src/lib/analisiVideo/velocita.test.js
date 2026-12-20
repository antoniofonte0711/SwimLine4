import { describe, expect, it } from 'vitest'
import { eventiVuoti, segna } from './vasche'
import { calcolaVelocita, controllaPunti, puntiNoti, trattoAl, velocitaTra } from './velocita'
import { applicaProposte, proposteDa, testoDaZip } from './tracciamento'
import reel from './fixture-tracciamento-reel.json'

// 50 m in vasca da 25: Via a 1 s, esce a 4 s a 9 m, passa i 15 m a 7 s e i 20 m a 9,5 s, tocca a 12 s;
// al ritorno esce a 14 s a 6 m (= 19 m dal muro di partenza), passa i 10 m e i 20 m, arriva a 24,5 s
function prova() {
  let e = eventiVuoti()
  e = segna(e, 'via', 1)
  e = segna(e, 'uscita', 4, 9)
  e = segna(e, 'passaggio', 7, 15)
  e = segna(e, 'passaggio', 9.5, 20)
  e = segna(e, 'muro', 12)
  e = segna(e, 'uscita', 14, 19)
  e = segna(e, 'passaggio', 16, 10)
  e = segna(e, 'passaggio', 21, 20)
  return segna(e, 'muro', 24.5)
}

describe('velocità dai punti noti', () => {
  it('i punti sono in metri dall\'inizio, anche al ritorno', () => {
    expect(puntiNoti(prova(), 25).map((p) => [p.t, p.d])).toEqual([
      [1, 0], [4, 9], [7, 15], [9.5, 20], [12, 25], [14, 31], [16, 35], [21, 45], [24.5, 50],
    ])
  })

  it('ogni tratto ha la sua media e il margine di errore', () => {
    const r = calcolaVelocita(prova(), 25)
    const t = r.tratti.find((x) => x.daM === 15)
    expect(t.v).toBeCloseTo(2, 5) // 5 m in 2,5 s
    expect(t.errore).toBeGreaterThan(0.05)
    expect(t.errore).toBeLessThan(0.2)
    expect(r.tratti[0].tipo).toBe('partenza')
    expect(r.tratti.find((x) => x.daT === 12).tipo).toBe('subacquea')
    expect(trattoAl(r.tratti, 8).daM).toBe(15)
  })

  it('vasca per vasca: tempo, media, subacquea e nuoto senza tuffo né arrivo', () => {
    const [v1, v2] = calcolaVelocita(prova(), 25).vasche
    expect(v1.tempo).toBeCloseTo(11)
    expect(v1.media.v).toBeCloseTo(25 / 11)
    expect(v1.subacquea).toMatchObject({ metri: 9, conTuffo: true })
    expect(v1.nuoto.v).toBeCloseTo(11 / 5.5) // da 9 m (uscita) a 20 m
    expect(v1.nuoto.conArrivo).toBe(false)
    expect(v2.subacquea.metri).toBe(6)
    expect(v2.nuoto.v).toBeCloseTo(14 / 7) // da 6 m a 20 m del ritorno
  })

  it('un punto impossibile si scarta e si dice perché', () => {
    const e = segna(prova(), 'passaggio', 7.2, 20) // 20 m a 7,2 s: 5 m in 0,2 s
    const r = calcolaVelocita(e, 25)
    expect(r.scartati).toHaveLength(1)
    expect(r.scartati[0].motivo).toMatch(/veloce|indietro|istante/)
    expect(r.tratti.every((x) => x.v < 3.2)).toBe(true)
  })

  it('i muri non si scartano mai: senza punti sbagliati non si toglie niente', () => {
    expect(controllaPunti(puntiNoti(prova(), 25)).scartati).toEqual([])
  })

  it('tratto corto = errore grande: lo stesso fotogramma pesa di più', () => {
    const a = { t: 0, d: 0, errT: 0.04, errD: 0.25 }
    const corto = velocitaTra(a, { t: 1, d: 2, errT: 0.04, errD: 0.25 })
    const lungo = velocitaTra(a, { t: 5, d: 10, errT: 0.04, errD: 0.25 })
    expect(corto.affidabilita).toBe('bassa')
    expect(lungo.errore / lungo.v).toBeLessThan(corto.errore / corto.v)
  })

  it('massima solo dai tratti di nuoto lunghi e ben misurati', () => {
    const r = calcolaVelocita(prova(), 25)
    expect(r.massima.tipo).toBe('nuoto')
    expect(r.massima.aM - r.massima.daM).toBeGreaterThanOrEqual(4.5)
  })
})

describe('file del tracciamento (reel di prova, 50 SL in vasca da 25)', () => {
  it('propone Via, virata, arrivo, uscite e passaggi ai segni', () => {
    const { proposte, avvisi } = proposteDa(reel, { vasca: 25 })
    expect(proposte.map((p) => p.tipo)).toEqual(['via', 'passaggio', 'uscita', 'muro', 'uscita', 'passaggio', 'passaggio', 'muro'])
    expect(proposte.find((p) => p.tipo === 'muro').t).toBe(10.9)
    // al ritorno l'uscita a 7,7 m dal muro di virata = 17,3 m dal muro di partenza
    expect(proposte.filter((p) => p.tipo === 'uscita')[1].d).toBeCloseTo(17.3)
    expect(avvisi.join(' ')).toMatch(/secondo del video/)
  })

  it('lo spostamento del video sposta tutti i tempi', () => {
    const { proposte } = proposteDa({ ...reel, inizio_video_s: 3 }, { vasca: 25 })
    expect(proposte[0].t).toBe(3)
  })

  it('accettati tutti, le velocità tornano con il reel (≈ 2,0 / 1,9 m/s a nuoto)', () => {
    const { proposte } = proposteDa(reel, { vasca: 25 })
    const r = calcolaVelocita(applicaProposte(eventiVuoti(), proposte, segna), 25)
    expect(r.scartati).toEqual([])
    expect(r.vasche).toHaveLength(2)
    expect(r.vasche[0].tempo).toBeCloseTo(10.9)
    expect(r.mediaTotale.v).toBeCloseTo(50 / 23.6)
    for (const v of r.vasche) {
      expect(v.nuoto.v).toBeGreaterThan(1.7)
      expect(v.nuoto.v).toBeLessThan(2.2)
    }
    // i punti del tracciamento (10 immagini al secondo) hanno più margine di quelli segnati a mano
    expect(r.vasche[0].nuoto.errore).toBeGreaterThan(0.05)
  })

  it('legge risultati.json anche dentro uno zip non compresso', async () => {
    const enc = new TextEncoder()
    const nome = enc.encode('out/risultati.json')
    const dati = enc.encode('{"a":1}')
    const loc = new Uint8Array(30 + nome.length + dati.length)
    const dl = new DataView(loc.buffer)
    dl.setUint32(0, 0x04034b50, true); dl.setUint32(18, dati.length, true); dl.setUint32(22, dati.length, true); dl.setUint16(26, nome.length, true)
    loc.set(nome, 30); loc.set(dati, 30 + nome.length)
    const cen = new Uint8Array(46 + nome.length)
    const dc = new DataView(cen.buffer)
    dc.setUint32(0, 0x02014b50, true); dc.setUint32(20, dati.length, true); dc.setUint32(24, dati.length, true); dc.setUint16(28, nome.length, true); dc.setUint32(42, 0, true)
    cen.set(nome, 46)
    const fine = new Uint8Array(22)
    const df = new DataView(fine.buffer)
    df.setUint32(0, 0x06054b50, true); df.setUint16(8, 1, true); df.setUint16(10, 1, true); df.setUint32(12, cen.length, true); df.setUint32(16, loc.length, true)
    const tutto = new Uint8Array(loc.length + cen.length + fine.length)
    tutto.set(loc); tutto.set(cen, loc.length); tutto.set(fine, loc.length + cen.length)
    expect(await testoDaZip(tutto.buffer)).toBe('{"a":1}')
  })
})
