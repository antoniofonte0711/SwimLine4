import { describe, expect, it } from 'vitest'
import {
  FINALI, NP, applica, arriviFinale, classifica, completa, componi, daCreare, esito, estrai, inCorso, provaDi, pariDaDecidere, percorso, ripescaggioDaRifare, sorteggia, statoVuoto, vincitore,
} from './australiana'
import { normalizzaTempo, secondiInTempo } from './tempo'

const atleti = (n) => Array.from({ length: n }, (_, i) => ({ id: 'a' + (i + 1), nome: 'Atleta ' + (i + 1) }))
function casuale(seme) { return () => { seme = (seme * 16807) % 2147483647; return seme / 2147483647 } }
const scrivi = (s, fase, tempo) => s.batterie[fase].flat().reduce((x, id, i) => applica(x, { tipo: 'tempo', fase, id, valore: tempo(id, i) }), s)
const avanti = (s, fase) => applica(s, { tipo: 'crea', fase, batterie: componi(s, fase) })
const inizio = (n, caso = casuale(7)) => applica(statoVuoto(atleti(n)), { tipo: 'crea', fase: 't1', batterie: sorteggia(atleti(n), caso) })
const numero = (id) => Number(id.slice(1))
// tempi diversi per tutti: a1 il più veloce
const perBravura = (id) => secondiInTempo(30 + numero(id) / 10)

function giocaTutta(s, tempo, controlla = () => {}) {
  for (let giri = 0; giri < 40; giri++) {
    const aperte = inCorso(s)
    if (aperte.length) {
      aperte.forEach((f) => {
        s = scrivi(s, f, (id, i) => tempo(id, i, f))
        pariDaDecidere(s, f).forEach((g) => { s = applica(s, { tipo: 'spareggio', fase: f, ordine: g }) })
        controlla(s, f)
      })
    } else if (daCreare(s).length) s = avanti(s, daCreare(s)[0])
    else return s
  }
  throw new Error('la gara non finisce')
}

describe('australiana', () => {
  it('20 atleti: turni, scambi, ripescaggio e finali come da regolamento', () => {
    let s = inizio(20)
    expect(s.batterie.t1.map((b) => b.length)).toEqual([5, 5, 5, 5])
    expect(componi(s, 't2')).toBe(null)
    s = avanti(scrivi(s, 't1', perBravura), 't2')
    expect(s.batterie.t2).toEqual([[1, 2, 3, 4, 5], [6, 7, 8, 9, 10], [11, 12, 13, 14, 15], [16, 17, 18, 19, 20]].map((b) => b.map((n) => 'a' + n)))
    s = avanti(scrivi(s, 't2', perBravura), 't3')
    expect(s.batterie.t3).toEqual([['a1', 'a2', 'a3', 'a4', 'a6'], ['a5', 'a7', 'a8', 'a9', 'a11'], ['a10', 'a12', 'a13', 'a14', 'a16'], ['a15', 'a17', 'a18', 'a19', 'a20']])
    s = avanti(scrivi(s, 't3', perBravura), 'rip')
    expect(s.batterie.rip).toEqual([['a4', 'a6', 'a9', 'a10', 'a15']])
    expect(esito(s, 't3', 2, 'a16')).toBe('Eliminato')
    expect(esito(s, 't3', 3, 'a20')).toBe('Eliminato')
    expect(esito(s, 't3', 1, 'a11')).toBe('Turno 4, batteria C')
    s = avanti(scrivi(s, 'rip', perBravura), 't4')
    expect(s.batterie.t4).toEqual([['a1', 'a2', 'a3', 'a4'], ['a5', 'a7', 'a8', 'a6'], ['a11', 'a12', 'a13', 'a14', 'a9'], ['a17', 'a18', 'a19', 'a10', 'a15']])
    s = scrivi(s, 't4', perBravura)
    expect(componi(s, 'oro1')[0].sort()).toEqual(['a1', 'a2', 'a3', 'a5', 'a6'])
    expect(componi(s, 'arg1')[0].sort()).toEqual(['a10', 'a11', 'a12', 'a15', 'a9'])
    s = giocaTutta(s, perBravura)
    expect(FINALI.oro.map((f) => s.batterie[f][0].length)).toEqual([5, 4, 3, 2])
    expect(arriviFinale(s, 'oro')).toEqual(['a1', 'a2', 'a3', 'a5', 'a6'])
    expect(arriviFinale(s, 'arg')).toEqual(['a9', 'a10', 'a11', 'a12', 'a15'])
    expect(Object.values(s.batterie).flat().length).toBe(25)
  })

  it('molte gare a caso, da 12 a 20 atleti, con pari tempo e ritirati: finiscono sempre e nessuno è in due batterie', () => {
    for (let seme = 1; seme <= 120; seme++) {
      const caso = casuale(seme * 7919)
      const n = 12 + (seme % 9)
      let s = inizio(n, caso)
      s = giocaTutta(s, () => (caso() < 0.06 ? NP : secondiInTempo(30 + Math.floor(caso() * 12) / 10)), (x, f) => {
        const ids = x.batterie[f].flat()
        expect(new Set(ids).size).toBe(ids.length)
        x.batterie[f].forEach((b) => expect(b.length).toBeLessThanOrEqual(5))
        expect(completa(x, f)).toBe(true)
        x.batterie[f].forEach((b, i) => b.forEach((id) => expect(esito(x, f, i, id)).toBeTruthy()))
      })
      if (n === 20) {
        expect(s.batterie.t4.map((b) => b.length)).toEqual([4, 4, 5, 5])
      }
      // quello che l'app annuncia deve essere quello che succede
      s.batterie.t3.forEach((b, i) => b.forEach((id) => {
        const e = esito(s, 't3', i, id)
        expect(s.batterie.rip.flat().includes(id)).toBe(e === 'Ripescaggio')
        if (e.startsWith('Turno 4')) expect(s.batterie.t4['ABCD'.indexOf(e.slice(-1))]).toContain(id)
        if (e === 'Eliminato') expect(s.batterie.t4.flat()).not.toContain(id)
      }))
      s.batterie.rip[0].forEach((id) => expect(s.batterie.t4['ABCD'.indexOf(esito(s, 'rip', 0, id).slice(-1))]).toContain(id))
      s.batterie.t2.forEach((b, i) => b.forEach((id) => expect(s.batterie.t3['ABCD'.indexOf(esito(s, 't2', i, id).slice(-1))]).toContain(id)))
      for (const k of ['oro', 'arg']) {
        const primi = s.batterie[k + '1']?.[0] || []
        expect([...arriviFinale(s, k)].sort()).toEqual([...primi].sort())
        if (primi.length) expect(vincitore(s, k)).toBeTruthy()
      }
    }
  })

  it('pari tempo: si ferma solo se cambia qualcosa, e vale la scelta del coach', () => {
    let s = inizio(20)
    s = scrivi(s, 't1', (id) => secondiInTempo(30 + (numero(id) === 6 ? 5 : numero(id)) / 10))
    expect(pariDaDecidere(s, 't1')).toHaveLength(1)
    expect(completa(s, 't1')).toBe(false)
    s = applica(s, { tipo: 'spareggio', fase: 't1', ordine: ['a6', 'a5'] })
    expect(componi(s, 't2')[0]).toContain('a6')
    // 2° e 3° a pari tempo non cambiano niente
    let q = scrivi(inizio(20), 't1', (id) => secondiInTempo(30 + (numero(id) === 3 ? 2 : numero(id)) / 10))
    expect(completa(q, 't1')).toBe(true)
    // correggere il tempo azzera lo spareggio
    s = applica(s, { tipo: 'tempo', fase: 't1', id: 'a6', valore: '31"00' })
    expect(s.spareggi.t1).toBeUndefined()
  })

  it('due telefoni che creano lo stesso turno non cancellano i tempi; rifarlo sì', () => {
    let s = avanti(scrivi(inizio(20), 't1', perBravura), 't2')
    s = applica(s, { tipo: 'tempo', fase: 't2', id: 'a1', valore: '30"00' })
    const ancora = applica(s, { tipo: 'crea', fase: 't2', batterie: componi(s, 't2') })
    expect(ancora.tempi.t2.a1).toBe('30"00')
    const rifatto = applica(s, { tipo: 'crea', fase: 't2', batterie: componi(s, 't2'), rifai: true })
    expect(rifatto.tempi.t2).toBeUndefined()
    expect(rifatto.tempi.t1.a1).toBeTruthy()
  })

  it('passaggio di livello automatico: il turno dopo nasce con l\'ultimo tempo e segue le correzioni finché non si nuota', () => {
    let s = scrivi(inizio(20), 't1', perBravura)
    expect(s.batterie.t2[0]).toEqual(['a1', 'a2', 'a3', 'a4', 'a5'])
    // tempo corretto prima di nuotare il Turno 2: le batterie si aggiornano
    s = applica(s, { tipo: 'tempo', fase: 't1', id: 'a20', valore: '29"00' })
    expect(s.batterie.t2[0]).toEqual(['a20', 'a1', 'a2', 'a3', 'a4'])
    // tempo tolto: il Turno 2 aspetta
    expect(applica(s, { tipo: 'tempo', fase: 't1', id: 'a20', valore: '' }).batterie.t2).toBeUndefined()
    // uno scambio a mano resta anche se si scrivono i tempi di altri
    let q = applica(s, { tipo: 'scambia', fase: 't2', a: 'a1', b: 'a19' })
    // Turno 2 iniziato: correggere il Turno 1 non lo rimescola più
    q = applica(q, { tipo: 'tempo', fase: 't2', id: 'a2', valore: '30"00' })
    q = applica(q, { tipo: 'tempo', fase: 't1', id: 'a20', valore: '59"00' })
    expect(q.batterie.t2[0]).toEqual(['a20', 'a19', 'a2', 'a3', 'a4'])
  })

  it('Turno 3 corretto dopo il ripescaggio: si chiede di rifarlo, nessuno finisce in due batterie', () => {
    let s = ['t1', 't2', 't3', 'rip'].reduce((x, f) => scrivi(x, f, perBravura), inizio(20))
    expect(s.batterie.t4).toBeTruthy()
    s = applica(s, { tipo: 'tempo', fase: 't3', id: 'a4', valore: '29"00' }) // a4 era 4° in A, ora è 1°
    expect(s.batterie.t4).toBeUndefined()
    expect(ripescaggioDaRifare(s)).toBe(true)
    s = applica(s, { tipo: 'crea', fase: 'rip', batterie: componi(s, 'rip'), rifai: true })
    s = scrivi(s, 'rip', perBravura)
    expect(new Set(s.batterie.t4.flat()).size).toBe(18)
  })

  it('gara del turno: estratta senza ripetere, cambiabile, non tocca le batterie', () => {
    let s = inizio(20)
    const prima = estrai(s, () => 0)
    s = applica(s, { tipo: 'prova', fase: 't1', testo: prima })
    expect(provaDi(s, 't1')).toBe(prima)
    expect(estrai(s, () => 0)).not.toBe(prima)
    expect(applica(s, { tipo: 'prova', fase: 't1', testo: '' }).prove.t1).toBeUndefined()
  })

  it('gara vera: i 20 del foglio, tempi scritti come in allenamento, tutto automatico fino ai due vincitori', () => {
    const nomi = ['Franzon', 'Galbiati', 'Friggi', 'Certa', 'Bisiacchi', 'Fonte', 'Brena', 'Buzzi', 'Bucciarelli C.', 'Peduzzi',
      'Castellana', 'Bucciarelli T.', 'Centini', 'Gramegna', 'Iovino', 'Bertoletti', 'Bologni', 'Scalia', 'De Palma', 'Righetti']
    const at = nomi.map((nome, i) => ({ id: 'a' + (i + 1), nome }))
    const sorteggio = [0, 1, 2, 3].map((b) => at.slice(b * 5, b * 5 + 5).map((a) => a.id))
    let s = applica(statoVuoto(at), { tipo: 'crea', fase: 't1', batterie: sorteggio })
    // formati diversi, come si scrivono in allenamento: 3045, 30"45, 1'05"20, 59,5 senza virgolette
    const scritto = (id, k) => {
      const sec = 28 + numero(id) * 0.37 + (k % 3) * 0.01
      const [m, r] = [Math.floor(sec / 60), sec % 60]
      const cc = String(Math.round((r % 1) * 100)).padStart(2, '0')
      const ss = String(Math.floor(r)).padStart(2, '0')
      return [`${m ? m : ''}${m ? ss : Math.floor(r)}${cc}`, `${m ? m + "'" : ''}${ss}"${cc}`][k % 2]
    }
    const visti = new Set()
    for (let giro = 0; giro < 60 && !(vincitore(s, 'oro') && vincitore(s, 'arg')); giro++) {
      const aperte = inCorso(s)
      expect(aperte.length).toBeGreaterThan(0) // ogni turno nasce da solo: nessuna creazione a mano
      aperte.forEach((f) => {
        visti.add(f)
        s.batterie[f].flat().forEach((id, k) => {
          const v = normalizzaTempo(scritto(id, k))
          s = applica(s, { tipo: 'tempo', fase: f, id, valore: v })
        })
        pariDaDecidere(s, f).forEach((g) => { s = applica(s, { tipo: 'spareggio', fase: f, ordine: g }) })
      })
    }
    expect([...visti]).toEqual(expect.arrayContaining(['t1', 't2', 't3', 'rip', 't4', 'arg1', 'oro1']))
    expect(s.batterie.t1.every((b) => b.length === 5)).toBe(true)
    expect(s.batterie.t4.flat().length).toBe(18)
    const oro = arriviFinale(s, 'oro'), arg = arriviFinale(s, 'arg')
    expect(oro).toHaveLength(5)
    expect(arg).toHaveLength(5)
    expect(new Set([...oro, ...arg]).size).toBe(10)
    expect(vincitore(s, 'oro')).toBe(oro[0])
    expect(vincitore(s, 'arg')).toBe(arg[0])
  })

  it('rifare una finale non tocca l\'altra', () => {
    const s = giocaTutta(inizio(20), perBravura)
    const x = applica(s, { tipo: 'annulla', fase: 'arg2' })
    expect(x.batterie.arg2).toBeUndefined()
    expect(x.batterie.arg1).toBeTruthy()
    expect(x.batterie.oro4).toBeTruthy()
  })

  it('ritirato: vale come ultimo senza scrivere altro', () => {
    let s = applica(inizio(20), { tipo: 'ritira', id: 'a1', si: true })
    s = scrivi(s, 't1', (id) => (id === 'a1' ? '' : perBravura(id)))
    expect(completa(s, 't1')).toBe(true)
    expect(classifica(s, 't1', s.batterie.t1.flat()).at(-1)).toBe('a1')
  })

  it('chi arriva tardi entra nella batteria più corta; scambio e strada dell\'atleta', () => {
    let s = inizio(18)
    s = applica(s, { tipo: 'aggiungi', atleta: { id: 'x', nome: 'Tardi' } })
    expect(s.batterie.t1.map((b) => b.length).sort()).toEqual([4, 5, 5, 5])
    const [a, b] = [s.batterie.t1[0][0], s.batterie.t1[1][0]]
    s = applica(s, { tipo: 'scambia', fase: 't1', a, b })
    expect(s.batterie.t1[0][0]).toBe(b)
    expect(percorso(s, 'x')).toHaveLength(1)
  })
})
