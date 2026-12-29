import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabaseClient', () => ({ supabase: {} }))
import { blocchiDa, lavoriDaScrivere } from './cronometro'
import { componiTempi, correggiFoglioTempi, leggiFoglioTempi, leggiTempo, leggiNota, tempiDaSalvare, tempoStrano, trovaAtleta } from './leggiTempi'

const atleti = [
  { id: 'r', nome: 'Luca', cognome: 'Rossi' }, { id: 'b', nome: 'Luca', cognome: 'Bianchi' },
  { id: 'v', nome: 'Niccolò', cognome: 'Verdi' }, { id: 'd', nome: 'Sara', cognome: "D'Angelo" }, { id: 'g', nome: 'Giulia', cognome: 'De Luca' },
]
const piano = { righe: [
  { tipo_lavoro: 'Riscaldamento', distanza: 400, ripetizioni: 1, stile: 'Stile libero' },
  { tipo_lavoro: 'B1', distanza: 100, ripetizioni: 4, stile: 'Stile libero' },
  { tipo_lavoro: 'C1', distanza: 50, ripetizioni: 4, stile: 'Dorso' },
  { tipo_lavoro: 'A2', distanza: 200, ripetizioni: 2, stile: 'Stile libero', serie: { id: 's', giri: 2 } },
  { tipo_lavoro: 'A2', distanza: 100, ripetizioni: 2, stile: 'Stile libero', serie: { id: 's', giri: 2 } },
] }
const blocchi = blocchiDa(piano)
const leggi = (testo, blocco = null, extra = {}) => {
  const f = leggiFoglioTempi(testo, { atleti, blocchi, blocco })
  const righe = componiTempi(f.righe, { atleti, blocchi, ...extra })
  return { ...f, righe, salva: tempiDaSalvare(righe) }
}

describe('leggiTempo', () => {
  it('i modi in cui si scrive un tempo', () => {
    for (const [scritto, metri, giusto] of [["1'05", 100, `1'05"00`], ['1:05', 100, `1'05"00`], ['1.05', 100, `1'05"00`], ["1'05\"3", 100, `1'05"30`],
      ['1.05.3', 100, `1'05"30`], ['1:05.32', 100, `1'05"32`], ['32.4', 50, '32"40'], ['32"4', 50, '32"40'], ['32', 50, '32"00'], ['32"', 50, '32"00'],
      ['105', 100, `1'05"00`], ['3245', 50, '32"45'], ['10532', 100, `1'05"32`], ["1'05\"", 100, `1'05"00`]]) {
      expect(leggiTempo(scritto, metri), scritto).toEqual({ tempo: giusto, dubbio: false, strano: false })
    }
  })
  it('se così non ha senso prova un altro modo e lo segnala', () => {
    expect(leggiTempo('324', 50)).toEqual({ tempo: '32"40', dubbio: true, strano: false })
    expect(leggiTempo("32'40", 50)).toEqual({ tempo: '32"40', dubbio: true, strano: false })
    expect(leggiTempo('1105', 100, { daFoto: true })).toEqual({ tempo: `1'05"00`, dubbio: true, strano: false })
    expect(leggiTempo('1053', 100)).toEqual({ tempo: `1'05"30`, dubbio: true, strano: false })
    expect(leggiTempo('65', 100).tempo).toBe(`1'05"00`)
    expect(leggiTempo('75.4', 100).tempo).toBe(`1'15"40`)
  })
  it('strano o non è un tempo', () => {
    expect(leggiTempo('12"30', 200, {}).strano).toBe(false) // 2'12"30, segnalato
    expect(leggiTempo("9'59", 100).strano).toBe(true)
    expect(leggiTempo("1'75", 100).tempo).toBe(null)
    expect(leggiTempo('1234567', 100).tempo).toBe(null)
    expect(tempoStrano('10"50', 25)).toBe(false)
  })
})

describe('trovaAtleta', () => {
  it('nome, cognome, iniziali, accenti', () => {
    for (const [s, id] of [['Rossi', 'r'], ['ROSSI L.', 'r'], ['Luca B.', 'b'], ['rossi luca', 'r'], ['Niccolo', 'v'], ["D'Angelo", 'd'], ['De Luca', 'g']]) {
      expect(trovaAtleta(s, atleti), s).toMatchObject({ id, sicuro: true })
    }
  })
  it('due con lo stesso nome li sceglie il coach; uno simile si propone soltanto', () => {
    expect(trovaAtleta('Luca', atleti)).toEqual({ id: null, sicuro: false, possibili: ['r', 'b'] })
    expect(trovaAtleta('Rosi', atleti)).toMatchObject({ id: 'r', sicuro: false })
    expect(trovaAtleta('Esposito', atleti)).toEqual({ id: null, sicuro: false, possibili: [] })
  })
})

describe('foglio dei tempi', () => {
  it('una riga per atleta nel lavoro scelto', () => {
    const f = leggi(`Rossi 1'05 1'06 1'04 1'07\n2) Bianchi: 1.10, 1.11, - 1.12\nVerdi 1'20-1'21`, 1)
    expect(f.nonCapite).toEqual([])
    expect(f.salva).toEqual({
      r: { 1: { '1-0': `1'05"00`, '1-1': `1'06"00`, '1-2': `1'04"00`, '1-3': `1'07"00` } },
      b: { 1: { '1-0': `1'10"00`, '1-1': `1'11"00`, '1-3': `1'12"00` } },
      v: { 1: { '1-0': `1'20"00`, '1-1': `1'21"00` } },
    })
  })
  it('più lavori sullo stesso foglio, nome sopra e tempi sotto', () => {
    const f = leggi(`Tempi di oggi\n4x100 sl B1\nRossi 1'05 1'06\n\n4x50 do\nBianchi\n32.4 33.1\n33.0\n8x25 fa\nVerdi 15.2`)
    expect(f.salva).toEqual({ r: { 1: { '1-0': `1'05"00`, '1-1': `1'06"00` } }, b: { 2: { '2-0': '32"40', '2-1': '33"10', '2-2': '33"00' } } })
    expect(f.nonCapite).toEqual(['Tempi di oggi', "8x25 fa (non è nell'allenamento di questo giorno)", 'Verdi 15.2'])
  })
  it('tutta la giornata scritta per atleta, sotto o accanto al nome', () => {
    const tutto = { r: { 0: { '0-0': `5'10"00` }, 1: { '1-0': `1'05"00`, '1-1': `1'06"00` }, 2: { '2-0': '33"20', '2-1': '34"00' } } }
    expect(leggi("ROSSI\n400 sl 5'10\n4x100 sl 1'05 1'06\n4x50 do: 33.2 34").salva).toEqual(tutto)
    expect(leggi("Rossi\n400 sl\n5'10\n4x100 sl B1 rip 1'30\n1'05 1'06\n4x50 do\n33.2 34").salva).toEqual(tutto)
    expect(leggi("Rossi 400 sl 5'10 4x100 1'05 1'06 4x50 33.2 34").salva).toEqual(tutto)
    const due = leggi("Rossi\n4x100 1'05\n4x50 33\n\nVerdi\n4x100 1'15\n8x25 15.2\n4x50 38")
    expect(due.salva).toEqual({ r: { 1: { '1-0': `1'05"00` }, 2: { '2-0': '33"00' } }, v: { 1: { '1-0': `1'15"00` }, 2: { '2-0': '38"00' } } })
    expect(due.nonCapite).toEqual(["8x25 (non è nell'allenamento di questo giorno)", '15.2'])
  })
  it('tipo davanti al lavoro', () => {
    const f = leggi("Risc 400 sl\nRossi 5'10")
    expect([f.salva, f.nonCapite]).toEqual([{ r: { 0: { '0-0': `5'10"00` } } }, []])
  })
  it('più foto: le righe uguali contano una volta, una riletta sostituisce la prima', () => {
    const f = leggi("4x100 sl\nRossi 1'05 1'06\nVerdi 1'15 1'16 1'17 1'18\n\n4x100 sl\nRossi 1'05 1'06\nVerdi 1'15 1'16 1'17 1'19\nBianchi 1'10")
    expect(f.salva).toEqual({ r: { 1: { '1-0': `1'05"00`, '1-1': `1'06"00` } }, b: { 1: { '1-0': `1'10"00` } },
      v: { 1: { '1-0': `1'15"00`, '1-1': `1'16"00`, '1-2': `1'17"00`, '1-3': `1'19"00` } } })
  })
  it('nelle serie si va giro per giro', () => {
    expect(leggi("Rossi 2'20 1'08 2'22 1'09", 3).salva.r[3]).toEqual({ '3-0': `2'20"00`, '4-0': `1'08"00`, '3-1': `2'22"00`, '4-1': `1'09"00` })
  })
  it('il trattino dopo il nome divide, se non manca proprio la prima ripetizione', () => {
    expect(Object.keys(leggi("Rossi - 1'05 1'06", 1).salva.r[1])).toEqual(['1-0', '1-1'])
    expect(Object.keys(leggi("Rossi - 1'05 1'06 1'07", 1).salva.r[1])).toEqual(['1-1', '1-2', '1-3'])
  })
  it('quello che non è sicuro resta fuori finché il coach non decide', () => {
    const f = leggi("Luca 1'05\nEsposito 1'06\n1'07", 1)
    expect(f.salva).toEqual({})
    expect(f.righe.map((r) => r.chiave)).toEqual(['luca', 'esposito', 'riga-2'])
    expect(leggi("Luca 1'05\nEsposito 1'06", 1, { scelte: { luca: 'b' } }).salva).toEqual({ b: { 1: { '1-0': `1'05"00` } } })
    expect(leggi("Rossi 1'05").salva).toEqual({}) // lavoro non scelto
  })
  it('avvisi: tempi in più, strani, parole', () => {
    const [r] = leggi("Rossi 1'05 1'06 1'07 1'08 1'09 stanco", 1).righe
    expect(r.avvisi).toEqual(['Non ho capito "stanco": resta fuori', 'Ci sono più tempi che ripetizioni (4): gli ultimi restano fuori'])
    expect(leggi("Rossi 9'50", 1).righe[0].avvisi[0]).toMatch(/strano/)
  })
  it('si salvano con le stesse regole del cronometro, senza toccare gli altri passaggi', () => {
    const { salva } = leggi("Rossi - - 1'04", 1)
    expect(lavoriDaScrivere({ righe: piano.righe, nuovi: salva.r[1], atletaId: 'r', giorno: '2026-12-29',
      esistenti: [{ id: 'x', atleta_id: 'r', tipo_lavoro: 'B1', distanza: 100, stile: 'Stile libero', ripetizioni: 4, passaggi: [`1'09"00`] }] }))
      .toEqual([{ id: 'x', campi: { passaggi: [`1'09"00`, '', `1'04"00`], ripetizioni: 4, stile: 'Stile libero' } }])
  })
})

describe('nota del coach', () => {
  const conNota = (nota, testo) => {
    const n = leggiNota(nota, { atleti, blocchi })
    return { n, ...leggi(testo, n.blocco, {}), ...(() => {
      const f = leggiFoglioTempi(testo, { atleti, blocchi, ...n })
      return { salva: tempiDaSalvare(componiTempi(f.righe, { atleti, blocchi, minuto: n.minuto })) }
    })() }
  }
  it('sigle di atleti e di lavori', () => {
    const f = conNota('RO = Rossi, BI = Bianchi; A sta per 4x100 sl', "A\nRO 1'05\nBI 1'10")
    expect(f.salva).toEqual({ r: { 1: { '1-0': `1'05"00` } }, b: { 1: { '1-0': `1'10"00` } } })
    expect(f.n.capito).toEqual(['RO = Rossi', 'BI = Bianchi', 'A = 4x100 sl'])
  })
  it('lavoro, minuto sottinteso, ordine degli atleti', () => {
    const f = conNota('è tutto 4x100. Manca il minuto\nin ordine: Rossi, Bianchi e Verdi', '05 06\n10 11.5\n15')
    expect(f.salva).toEqual({ r: { 1: { '1-0': `1'05"00`, '1-1': `1'06"00` } }, b: { 1: { '1-0': `1'10"00`, '1-1': `1'11"50` } }, v: { 1: { '1-0': `1'15"00` } } })
    expect(f.n.nonCapito).toEqual([])
  })
  it('quello che non capisce lo dice', () => {
    expect(leggiNota('scritto di fretta', { atleti, blocchi }).nonCapito).toEqual(['scritto di fretta'])
    expect(leggiNota('ZZ = Esposito', { atleti, blocchi }).nonCapito).toEqual(['ZZ = Esposito'])
  })
})

describe('tabella con i nomi in alto', () => {
  it('ogni colonna è un atleta', () => {
    const f = leggi("4x100 sl\nRossi  Luca B.  Verdi\n1'05 1'10 1'15\n1'06 - 1'16\n1'07 1'12")
    expect(f.salva).toEqual({ r: { 1: { '1-0': `1'05"00`, '1-1': `1'06"00` } }, b: { 1: { '1-0': `1'10"00` } }, v: { 1: { '1-0': `1'15"00`, '1-1': `1'16"00` } } })
    expect(f.nonCapite).toEqual(["1'07 1'12"])
  })
})

describe('dalla foto', () => {
  it('cifre al posto delle lettere nei nomi', () => {
    expect(correggiFoglioTempi([{ testo: "VERD1 1'15", sicurezza: 0.9 }, { testo: 'R0551 105 110', sicurezza: 0.9 }]).testo).toBe("VERDI 1'15\nR0551 105 110")
    expect(correggiFoglioTempi([{ testo: "COL0MB0 36.4", sicurezza: 0.9 }])).toEqual({ testo: 'COLOMBO 36.4', dubbi: [] })
  })
  it('lettere al posto delle cifre, tempi attaccati, titolo del lavoro', () => {
    const r = (testo, sicurezza = 0.99) => ({ testo, sicurezza })
    const c = correggiFoglioTempi([r('4xl00 sl'), r("Rossi l'0S 1'06"), r("Bianchi 1'101'11"), r("Verdi 1'20", 0.6)])
    expect(c.testo).toBe("4x100 sl\nRossi 1'05 1'06\nBianchi 1'10 1'11\nVerdi 1'20")
    expect(c.dubbi.map((d) => d.scritto)).toEqual(['4x100 sl', "Rossi 1'05 1'06", "Verdi 1'20"])
  })
})
