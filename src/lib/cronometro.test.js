import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./supabaseClient', () => ({ supabase: {} }))
import { abbinaTempiAtleta, blocchiPiano, letturaRiga } from './pianoSquadra'
import {
  aggiornaOrdine, annulla, corsiaLibera, iniziata, toccaLibero, conRipartenza, corsiaFinita, daSalvare, esce, ferma, giorniInSospeso, inSospeso, inviaTempi, lavoriDaScrivere, nuovaCorsia,
  passiDiBlocco, prossimaPartenza, prossimoVia, pulisciSessioni, rientra, ritarda, salta, scriviSessione, segnaSalvati, statoAtleta, tempoCorrente, tocca, via,
} from './cronometro'

const riga = (x = {}) => ({ tipo_lavoro: 'C1', distanza: 100, ripetizioni: 4, stile: 'Stile libero', ripartenza: '1\'30"', ripartenze: null, ...x })
const passi = (...righe) => passiDiBlocco(blocchiPiano(righe)[0])
const T0 = 1_800_000_000_000
const s = (sec) => T0 + sec * 1000
// corsia con Anna, Bea e Carlo a 10" uno dall'altro, partita a T0
const corsia = (x, ordine = ['a', 'b', 'c']) => via(nuovaCorsia(passi(riga(x)), ordine, 10), T0)
const tocchi = (c, ...lista) => lista.reduce((n, [id, sec]) => tocca(n, id, s(sec)), c)

describe('passi del lavoro', () => {
  it('ripetute semplici: una ripetizione per casella, tutte con la stessa ripartenza', () => {
    const p = passi(riga())
    expect(p).toHaveLength(4)
    expect(p.map((x) => x.ripartenza)).toEqual([90, 90, 90, 90])
    expect(p[2].tratti).toEqual([{ chiave: '0-2', da: 0, a: 100 }])
  })
  it('ripartenze che scalano e ripartenza diversa per una corsia', () => {
    const p = passi(riga({ ripartenze: ['1\'30"', '1\'25"', '1\'20"', '1\'15"'] }))
    expect(p.map((x) => x.ripartenza)).toEqual([90, 85, 80, 75])
    expect(conRipartenza(p, '1\'40"').map((x) => x.ripartenza)).toEqual([100, 95, 90, 85])
    expect(conRipartenza(passi(riga({ ripartenza: null })), '130').map((x) => x.ripartenza)).toEqual([90, 90, 90, 90])
    expect(conRipartenza(p, '')).toBe(p)
  })
  it('serie a giri: giro per giro, col recupero in più a fine giro', () => {
    const serie = { id: 'x', giri: 2, recupero: '20"' }
    const p = passi(riga({ distanza: 200, ripetizioni: 2, ripartenza: '3\'00"', serie }), riga({ distanza: 50, ripetizioni: 4, ripartenza: '1\'00"', serie }))
    expect(p.map((x) => x.distanza)).toEqual([200, 50, 50, 200, 50, 50])
    expect(p.map((x) => x.tratti[0].chiave)).toEqual(['0-0', '1-0', '1-1', '0-1', '1-2', '1-3'])
    expect(p.map((x) => x.ripartenza)).toEqual([180, 60, 80, 180, 60, 80])
  })
})

describe('ripartenze con atleti scaglionati', () => {
  it('un tocco per arrivo: il tempo parte dalla partenza di ognuno', () => {
    const c = tocchi(corsia(), ['a', 65.4], ['b', 78.25], ['c', 91])
    expect(c.atleti.a.tempi).toEqual({ '0-0': '1\'05"40' })
    expect(c.atleti.b.tempi).toEqual({ '0-0': '1\'08"25' })
    expect(c.atleti.c.tempi).toEqual({ '0-0': '1\'11"00' })
  })
  it('la seconda ripetizione parte da sola a 1\'30" più il distacco', () => {
    let c = tocchi(corsia(), ['a', 65], ['b', 78], ['c', 91])
    expect(statoAtleta(c, 'a', s(80))).toEqual({ stato: 'pronto', tra: 10000 })
    expect(statoAtleta(c, 'b', s(101))).toEqual({ stato: 'nuota', da: 1000 })
    expect(prossimaPartenza(c, s(80))).toEqual({ passo: 1, tra: 10000 })
    c = tocchi(c, ['a', 156], ['b', 169])
    expect(c.atleti.a.tempi['0-1']).toBe('1\'06"00')
    expect(c.atleti.b.tempi['0-1']).toBe('1\'09"00')
  })
  it('chi arriva vicino alla partenza di un altro non lo disturba (corsie mescolate)', () => {
    const c = tocchi(corsia(), ['b', 75], ['a', 88], ['c', 89])
    expect([c.atleti.a, c.atleti.b, c.atleti.c].map((x) => x.tempi['0-0'])).toEqual(['1\'28"00', '1\'05"00', '1\'09"00'])
  })
  it('doppio tocco per sbaglio, o tocco prima che sia partito: non conta', () => {
    const c = tocchi(corsia(), ['a', 65], ['a', 65.3], ['a', 91])
    expect(c.atleti.a.tempi).toEqual({ '0-0': '1\'05"00' })
    expect(c.atleti.a.passo).toBe(1)
  })
  it('finite le ripetizioni l\'atleta è finito, e la corsia quando lo sono tutti', () => {
    const c = tocchi(corsia({ ripetizioni: 2 }, ['a', 'b']), ['a', 65], ['b', 76], ['a', 155], ['b', 166])
    expect(corsiaFinita(c)).toBe(true)
    expect(statoAtleta(c, 'a', s(200)).stato).toBe('finito')
  })
})

describe('chi arriva dopo la sua ripartenza', () => {
  const tardi = () => tocchi(corsia(), ['a', 95])
  it('il tempo è giusto e il tocco dopo dice quando riparte', () => {
    let c = tardi()
    expect(c.atleti.a.tempi['0-0']).toBe('1\'35"00')
    expect(statoAtleta(c, 'a', s(96)).stato).toBe('ritardo')
    c = tocchi(c, ['a', 100], ['a', 170])
    expect(c.atleti.a.tempi['0-1']).toBe('1\'10"00')
    // dalla ripetizione dopo torna con il suo gruppo
    expect(statoAtleta(c, 'a', s(175))).toEqual({ stato: 'pronto', tra: 5000 })
  })
  it('se non riparte rientra da solo con la partenza dopo, e quella saltata resta vuota', () => {
    const c = tardi()
    expect(statoAtleta(c, 'a', s(185))).toEqual({ stato: 'nuota', da: 5000 })
    const d = tocchi(c, ['a', 250])
    expect(d.atleti.a.tempi).toEqual({ '0-0': '1\'35"00', '0-2': '1\'10"00' })
  })
  it('se il coach non ha toccato la ripartenza, l\'arrivo resta senza tempo invece di uno sbagliato', () => {
    const c = tocchi(tardi(), ['a', 165])
    expect(c.atleti.a.tempi).toEqual({ '0-0': '1\'35"00' })
    expect(c.atleti.a.passo).toBe(2)
  })
  it('un arrivo non toccato non rovina quello dopo', () => {
    const c = tocchi(corsia(), ['a', 156])
    expect(c.atleti.a.tempi).toEqual({ '0-1': '1\'06"00' })
  })
})

describe('comandi della corsia', () => {
  it('senza ripartenza scritta ogni ripetizione vuole il suo VIA', () => {
    let c = corsia({ ripartenza: null })
    expect(prossimoVia(c)).toBe(1)
    expect(via(c, s(2))).toBe(c) // doppio tocco sul VIA
    c = tocchi(c, ['a', 65])
    expect(statoAtleta(c, 'a', s(100)).stato).toBe('attesa')
    c = tocchi(via(c, s(120)), ['a', 184], ['b', 197])
    expect(c.atleti.a.tempi['0-1']).toBe('1\'04"00')
    expect(c.atleti.b.tempi).toEqual({ '0-1': '1\'07"00' }) // il suo primo arrivo non era stato toccato
  })
  it('recupero in più: si spostano solo le partenze che devono ancora esserci', () => {
    const c = ritarda(corsia(), 30, s(70))
    expect(c.partenze.map((t) => (t - T0) / 1000)).toEqual([0, 120, 210, 300])
  })
  it('ferma e nuovo VIA: da lì le ripartenze riprendono da sole', () => {
    const c = via(ferma(corsia(), s(100)), s(400))
    expect(c.partenze.map((t) => (t - T0) / 1000)).toEqual([0, 90, 400, 490])
  })
  it('salta, esce e rientra', () => {
    let c = salta(corsia(), 'a')
    expect(statoAtleta(c, 'a', s(20)).stato).toBe('pronto')
    c = esce(c, 'b')
    expect(tocca(c, 'b', s(80))).toBe(c)
    c = rientra(c, 'b', s(150))
    expect(c.atleti.b.passo).toBe(2)
  })
  it('un atleta aggiunto a lavoro iniziato parte in fondo con la prossima; chi è tolto tiene i tempi', () => {
    let c = aggiornaOrdine(tocchi(corsia(), ['a', 65]), ['b', 'c', 'd'], s(70))
    expect(c.ordine).toEqual(['a', 'b', 'c', 'd'])
    expect(c.atleti.a).toMatchObject({ fuori: true, tempi: { '0-0': '1\'05"00' } })
    expect(statoAtleta(c, 'd', s(70))).toEqual({ stato: 'pronto', tra: 50000 })
    c = aggiornaOrdine(c, ['a', 'b', 'c', 'd'], s(100))
    expect(c.atleti.a.fuori).toBe(false)
  })
})

describe('libero: un tocco parte, un tocco arriva', () => {
  const nuova = () => corsiaLibera(passi(riga({ ripetizioni: 2 })), ['a', 'b'])
  const libero = (c, ...lista) => lista.reduce((n, [id, sec]) => toccaLibero(n, id, s(sec)), c)
  it('il secondo tocco ferma anche dopo pochi secondi (scarta solo il doppio tocco)', () => {
    let c = libero(nuova(), ['a', 0], ['a', 0.4])
    expect(c.atleti.a.tempi).toEqual({}) // doppio tocco sulla partenza: nuota ancora
    c = libero(c, ['a', 3])
    expect(c.atleti.a.ultimo).toBe('3"00')
  })

  it('ognuno parte e arriva per conto suo, una ripetizione dopo l\'altra', () => {
    let c = nuova()
    expect(iniziata(c)).toBe(false)
    c = libero(c, ['a', 0], ['b', 12], ['a', 65.4])
    expect(iniziata(c)).toBe(true)
    expect(statoAtleta(c, 'a', s(70)).stato).toBe('attesa')
    expect(statoAtleta(c, 'b', s(70))).toEqual({ stato: 'nuota', da: 58000 })
    c = libero(c, ['b', 80], ['a', 200], ['a', 266])
    expect(c.atleti.a.tempi).toEqual({ '0-0': '1\'05"40', '0-1': '1\'06"00' })
    expect(c.atleti.b.tempi).toEqual({ '0-0': '1\'08"00' })
    expect(statoAtleta(c, 'a', s(300)).stato).toBe('finito')
  })
  it('doppio tocco sull\'arrivo non fa ripartire', () => {
    const c = libero(nuova(), ['a', 0], ['a', 60], ['a', 60.3])
    expect(c.atleti.a.partenza).toBe(null)
  })
  it('cambiando ordine i tempi restano, e chi viene tolto li conserva', () => {
    const c = corsiaLibera(nuova().passi, ['c', 'a'], libero(nuova(), ['b', 0], ['b', 60]))
    expect(c.ordine).toEqual(['c', 'a'])
    expect(c.atleti.b.tempi).toEqual({ '0-0': '1\'00"00' })
    expect(c.atleti.c.passo).toBe(0)
  })
})

describe('vasche da cronometrare', () => {
  it('ultimi 50 di un 200: un tocco ai 150 e uno all\'arrivo; le ripetizioni senza vasche si saltano', () => {
    const p = passi(riga({ distanza: 200, ripetizioni: 3, ripartenza: '4\'00"', tratti: { vasca: 50, scelte: [[3], [], [0]] } }))
    expect(p.map((x) => x.tocchi)).toEqual([[150, 200], [], [50]])
    const c = tocchi(via(nuovaCorsia(p, ['a'], 10), T0), ['a', 120], ['a', 151.5], ['a', 480 + 33])
    expect(c.atleti.a.tempi).toEqual({ '0-0': '31"50', '0-1': '33"00' })
    expect(corsiaFinita(c)).toBe(true)
  })
})

describe('salvataggio nel lavoro del giorno', () => {
  const chiama = (x) => lavoriDaScrivere({ atletaId: 'a', giorno: '2026-12-22', ...x })
  it('lavoro nuovo: una riga con i tempi al loro posto', () => {
    expect(chiama({ righe: [riga()], nuovi: { '0-0': '1\'05"00', '0-2': '1\'07"00' } })).toEqual([{
      id: null, campi: { atleta_id: 'a', tipo_lavoro: 'C1', distanza: 100, data_allenamento: '2026-12-22', stile: 'Stile libero', ripetizioni: 4, passaggi: ['1\'05"00', '', '1\'07"00'] },
    }])
  })
  it('non cancella i tempi già scritti dall\'atleta', () => {
    const esistenti = [{ id: 'z', tipo_lavoro: 'C1', distanza: 100, stile: 'Stile libero', passaggi: ['1\'04"00', '1\'05"00'] }]
    expect(chiama({ righe: [riga()], esistenti, nuovi: { '0-2': '1\'07"00' } })).toEqual([
      { id: 'z', campi: { stile: 'Stile libero', ripetizioni: 4, passaggi: ['1\'04"00', '1\'05"00', '1\'07"00'] } },
    ])
  })
  it('stili diversi nelle ripetizioni: un lavoro per stile, e "Proprio stile" diventa quello dell\'atleta', () => {
    const righe = [riga({ stili: ['', 'Proprio stile', '', 'Proprio stile'] })]
    const f = chiama({ righe, proprioStile: 'Dorso', nuovi: { '0-0': '1\'05"00', '0-1': '1\'15"00', '0-3': '1\'16"00' } })
    expect(f.map((x) => [x.campi.stile, x.campi.passaggi])).toEqual([['Stile libero', ['1\'05"00']], ['Dorso', ['1\'15"00', '1\'16"00']]])
  })
  it('tolto l\'unico tempo il lavoro vuoto si elimina, ma non se c\'è una media', () => {
    const e = { id: 'z', tipo_lavoro: 'C1', distanza: 100, stile: 'Stile libero', passaggi: ['1\'04"00'] }
    expect(chiama({ righe: [riga()], esistenti: [e], nuovi: { '0-0': '' } })).toEqual([{ id: 'z', elimina: true }])
    expect(chiama({ righe: [riga()], esistenti: [{ ...e, tempo_totale: '1\'05"00' }], nuovi: { '0-0': '' } })[0].campi.passaggi).toEqual([])
  })
  it('due lavori uguali nello stesso giorno restano separati', () => {
    const righe = [riga(), riga()]
    const esistenti = [{ id: 'z', tipo_lavoro: 'C1', distanza: 100, stile: 'Stile libero', passaggi: ['1\'04"00'] }]
    expect(chiama({ righe, esistenti, nuovi: { '1-0': '1\'07"00' } })[0].id).toBe(null)
  })
  it('"A scelta": nello stile detto dal coach, e la pagina Risultati lo rilegge uguale', () => {
    const righe = [riga({ stile: 'A scelta' })]
    const [{ campi }] = chiama({ righe, stile: 'Rana', nuovi: { '0-1': '1\'20"00' } })
    expect(campi).toMatchObject({ stile: 'Rana', passaggi: ['', '1\'20"00'] })
    expect(letturaRiga(righe[0], abbinaTempiAtleta(righe, [{ id: 'n', ...campi }])[0])).toEqual({ scelta: 'Rana', valori: ['', '1\'20"00'] })
  })
  it('l\'atleta aveva detto di aver fatto un altro stile in un passaggio: si rispetta', () => {
    const righe = [riga({ ripetizioni: 2 })]
    const esistenti = [
      { id: 'x', tipo_lavoro: 'C1', distanza: 100, stile: 'Dorso', passaggi: ['', '1\'20"00'] },
    ]
    const f = chiama({ righe, esistenti, nuovi: { '0-1': '1\'19"00' } })
    expect(f).toEqual([{ id: 'x', campi: { stile: 'Dorso', ripetizioni: 1, passaggi: ['', '1\'19"00'] } }])
  })
})

describe('sessione sul telefono', () => {
  const memoria = {}
  beforeEach(() => {
    Object.keys(memoria).forEach((k) => delete memoria[k])
    const finta = { getItem: (k) => memoria[k] ?? null, setItem: (k, v) => { memoria[k] = v }, removeItem: (k) => { delete memoria[k] } }
    vi.stubGlobal('localStorage', new Proxy(finta, { ownKeys: () => Object.keys(memoria), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }))
  })
  const sessione = () => ({
    squadraId: 'q', giorno: '2026-12-22', piano: { righe: [riga()] }, atleti: [{ id: 'a' }, { id: 'b' }],
    blocchi: { 0: { corsie: { 1: tocchi(corsia({}, ['a', 'b']), ['a', 65], ['b', 77]) } } },
  })
  const finto = (errore) => {
    const tab = []
    return {
      tab,
      from: () => ({
        select: () => { const q = { f: [], eq(k, v) { q.f.push([k, v]); return q }, order: async () => ({ data: tab.filter((r) => q.f.every(([k, v]) => r[k] === v)), error: null }) }; return q },
        insert: async (r) => { if (errore) return { error: errore }; tab.push({ id: 'r' + tab.length, ...r }); return { error: null } },
        update: (c) => ({ eq: async (_, id) => { Object.assign(tab.find((r) => r.id === id), c); return { error: null } } }),
      }),
    }
  }
  it('manda i tempi, poi manda solo quelli nuovi aggiornando la stessa riga', async () => {
    let x = sessione()
    const db = finto()
    const su = (id, n) => { x = segnaSalvati(x, id, n) }
    expect(await inviaTempi(db, x, su)).toBe(null)
    expect(db.tab).toHaveLength(2)
    expect(inSospeso(x)).toEqual({})
    x.blocchi[0].corsie[1] = tocca(x.blocchi[0].corsie[1], 'a', s(156))
    expect(daSalvare(x.blocchi[0].corsie[1].atleti.a)).toEqual({ '0-1': '1\'06"00' })
    await inviaTempi(db, x, su)
    expect(db.tab).toHaveLength(2)
    expect(db.tab[0].passaggi).toEqual(['1\'05"00', '1\'06"00'])
  })
  it('chi non ha finito non parte col salvataggio automatico; un tempo mandato e poi annullato si toglie', () => {
    const prima = sessione().blocchi[0].corsie[1]
    expect(inSospeso(sessione(), true)).toEqual({})
    const dopo = tocca(prima, 'a', s(156))
    const mandata = { ...dopo, atleti: { ...dopo.atleti, a: { ...dopo.atleti.a, salvati: { ...dopo.atleti.a.tempi } } } }
    const c = annulla(prima, mandata)
    expect(daSalvare(c.atleti.a)).toEqual({ '0-1': '' })
    expect(tocca(c, 'a', s(157)).atleti.a.tempi['0-1']).toBe('1\'07"00')
  })
  it('tempo che scorre', () => {
    expect([tempoCorrente(5430), tempoCorrente(65430)]).toEqual(['5"4', '1\'05"4'])
  })
  it('senza rete i tempi restano sul telefono e la pulizia non li tocca', async () => {
    const x = sessione()
    expect(await inviaTempi(finto({ message: 'Failed to fetch' }), x, () => {})).toBeTruthy()
    scriviSessione(x)
    pulisciSessioni({})
    expect(giorniInSospeso('q')).toEqual(['2026-12-22'])
    pulisciSessioni({ tutte: true })
    expect(giorniInSospeso('q')).toEqual([])
  })
})
