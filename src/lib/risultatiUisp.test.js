// Nomi inventati, pagine con la forma di quelle di gestionalenuoto.uisp.it
import { describe, expect, it } from 'vitest'
import { cercaGiornata, decidi, leggiElenco, leggiRisultati, stessoAtleta } from '../../supabase/functions/risultati-uisp/uisp'
import { testoPiazzamento } from './piazzamento'
import { perManifestazione } from './tempiUisp'

const riga = (pos, nome, societa, tempo) => `<tr class=""><td class="lr-col-pos"> ${pos} </td>
  <td class="lr-col-name"><strong>${nome}</strong></td><td class="lr-col-society">${societa}</td>
  <td class="lr-col-time">${tempo ? `<span class="lr-time">${tempo}</span>` : '—'}</td></tr>`
const carta = (titolo, righe, stato = 'Ufficiale') => `<div class="lr-results-card"><div class="lr-results-header"><h2>${titolo}</h2>
  <span class="badge badge-success lr-badge-official">${stato}</span><span class="lr-result-count">12 classificati</span></div>
  <table><thead><tr><th class="lr-col-pos">Pos</th></tr></thead><tbody>${righe.join('')}</tbody></table></div>`

const SOC = 'Centro di Prova'
const PAGINA = carta('100 Stile Libero — Esordienti A · Femminile', [
  riga('<span class="lr-medal lr-gold">🥇</span>', 'De Prova Anna', SOC, '1:05.31'),
  riga('2', 'D&#x27;Esempio Sara', 'Altra Società', '1:07.00'),
  riga('DNS', 'Finto Luca', SOC, ''),
])

const SITO = {
  '/risultati/': `<a class="rs-diretta" href="/gare/evento/9/live/"><strong>Manifestazione di Prova</strong><span>Lombardia · Nuoto</span></a>
    <a class="rs-diretta" href="/gare/evento/8/live/"><strong>Coppa</strong><span>Piemonte · Sincronizzato</span></a>`,
  '/risultati/manifestazioni/': `<a class="rs-man" href="/gare/evento/7/live/"><span class="rs-data"><span class="rs-data-g">29</span><span class="rs-data-m">nov</span></span><span class="lv-chip">Lombardia</span><span class="lv-chip">Nuoto</span></a>`,
  '/gare/evento/9/live/': `<h1 class="lv-title">Manifestazione di Prova</h1><p class="lv-sub">13 Dicembre 2026</p>
    <a href="?gara=1&amp;cat=1&amp;giorno=3">100</a><a href="?gara=2&amp;giorno=3">50</a>`,
  '/gare/evento/9/live/?gara=1&cat=1&giorno=3': `<a href="?gara=1&amp;cat=1&amp;giorno=3" class="lv-tab is-active">A<span class="lv-tab-dot lv-s-ufficiale"></span></a>
    <a href="?gara=1&amp;cat=2&amp;giorno=3" class="lv-tab">B<span class="lv-tab-dot lv-s-ufficiale"></span></a>${PAGINA}`,
  '/gare/evento/9/live/?gara=1&cat=2&giorno=3': carta('100 Stile Libero — Ragazzi · Femminile', [riga('1', 'Altra Persona', SOC, '1:00.00')]),
  '/gare/evento/9/live/?gara=2&giorno=3': carta('50 Rana — Esordienti A · Femminile', [riga('4', 'De Prova Anna', SOC, '47.85')], 'Provvisorio'),
}
const leggi = async (p) => {
  if (!(p in SITO)) throw new Error('non previsto: ' + p)
  return SITO[p]
}
const atleta = (x = {}) => ({ id: 'a1', nome: 'Anna ', cognome: 'De Prova', societa: SOC, ...x })
const giornata = { data: '2026-12-13', nome: '2ª Giornata Gare UISP', luogo: 'Monza' }

describe('leggere il sito UISP', () => {
  it('solo le manifestazioni di nuoto, con la data quando c\'è', () => {
    expect(leggiElenco(SITO['/risultati/']).map((e) => e.id)).toEqual([9])
    expect(leggiElenco(SITO['/risultati/manifestazioni/'])[0].giorno).toEqual({ g: 29, m: 11 })
  })

  it('tempo nel formato dell\'app, medaglie, apostrofi; salta chi non è partito', () => {
    const r = leggiRisultati(PAGINA)
    expect(r.map((x) => [x.atleta, x.tempo, x.posizione])).toEqual([['De Prova Anna', '1\'05"31', 1], ["D'Esempio Sara", '1\'07"00', 2]])
    expect(r[0]).toMatchObject({ distanza: 100, stile: 'Stile libero', classificati: 12, categoria: 'Esordienti A · Femminile' })
  })

  it('cognome intero e nome, anche solo il primo', () => {
    expect(stessoAtleta(atleta(), 'De Prova Anna Maria')).toBe(true)
    expect(stessoAtleta(atleta(), 'De Prova Annalisa')).toBe(false)
    expect(stessoAtleta(atleta(), 'Prova Anna')).toBe(false)
  })

  it('trova la manifestazione del giorno e prende solo le classifiche ufficiali della società', async () => {
    const esito = await cercaGiornata({ data: '2026-12-13', societa: [SOC], regione: 'Lombardia' }, leggi)
    expect(esito.errori).toEqual([])
    expect(esito.righe.map((r) => `${r.atleta} ${r.distanza}`)).toEqual(['De Prova Anna 100', 'Altra Persona 100'])
  })
})

describe('cosa scrivere', () => {
  const righe = leggiRisultati(PAGINA)
  const piano = (x = {}) => decidi({ righe, atleti: [atleta()], esistenti: [], giornata, ...x })

  it('crea la gara che non c\'è, con il nome del calendario e il segno UISP', () => {
    const { inserire, fuoriApp } = piano()
    expect(inserire).toHaveLength(1)
    expect(inserire[0]).toMatchObject({ atleta_id: 'a1', nome_gara: '2ª Giornata Gare UISP', tempo: '1\'05"31', vasca: 25, luogo: 'Monza' })
    expect(testoPiazzamento(inserire[0].piazzamento)).toEqual(['Esordienti A · Femminile: 1° su 12', 'Gara UISP: tempo preso a mano'])
    expect(fuoriApp).toEqual([{ atleta: "D'Esempio Sara", distanza: 100, stile: 'Stile libero', tempo: '1\'07"00', categoria: 'Esordienti A · Femminile', posizione: 2, classificati: 12 }])
  })

  it('stesso nome ma società diversa: non è il nostro atleta', () => {
    expect(piano({ atleti: [atleta({ societa: 'Un\'altra' })] }).inserire).toEqual([])
  })

  it('non cambia un tempo già scritto, riempie quello vuoto, non riscrive quello uguale', () => {
    const gia = { id: 'g1', atleta_id: 'a1', distanza: 100, stile: 'Stile libero' }
    expect(piano({ esistenti: [{ ...gia, tempo: '1\'04"00' }] }).saltate).toHaveLength(1)
    expect(piano({ esistenti: [{ ...gia, tempo: null }] }).aggiornare[0].cambi.tempo).toBe('1\'05"31')
    const uguale = piano({ esistenti: [{ ...gia, tempo: '1\'05"31', piazzamento: { ente: 'UISP' } }] })
    expect([uguale.inserire, uguale.aggiornare]).toEqual([[], []])
  })
})

describe('elenco del coach', () => {
  it('per manifestazione (la più recente prima), atleti in ordine alfabetico', () => {
    const r = (data, atleta, distanza) => ({ data, manifestazione: 'M ' + data, atleta, distanza, stile: 'Dorso' })
    const e = perManifestazione([r('2026-12-13', 'Zeta', 50), r('2027-01-17', 'Beta', 100), r('2027-01-17', 'Alfa', 50), r('2027-01-17', 'Beta', 50)])
    expect(e.map((m) => m.data)).toEqual(['2027-01-17', '2026-12-13'])
    expect(e[0].atleti.map((a) => [a.nome, a.gare.map((g) => g.distanza)])).toEqual([['Alfa', [50]], ['Beta', [50, 100]]])
  })
})
