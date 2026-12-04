// Calendario FIN: lettura del Planning, gruppi, comunicati, lavoro del server (con rete e database finti) e regole dell'app.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cercaComunicato, somiglianza } from '../../../supabase/functions/calendario-fin/programmi'
import { confronta, ricontrolla } from '../../../supabase/functions/calendario-fin/ricontrollo'
import { chiaveNome, conGruppo, delComitato, leggiDettaglio, leggiPlanning, nomeDaComunicato, senzaData, titoloIntero, trovaComunicato } from '../../../supabase/functions/calendario-fin/planning'
import { aggiornaCalendario, caricaProgrammi } from '../../../supabase/functions/calendario-fin/lavoro'
import { leggiLineeGuida, leggiProgramma } from './leggi'
import { frasePartecipazione, giorniGara, manifestazioni, quando } from './calendario'

// righe come quelle della pagina vera (dati inventati)
const tr = (id, giorno, data, orario, nome, impianto, pdf = '') => `
  <tr id="M${id}" onclick="window.location = 'PLN-PlanningNew-dett.php?Id=${id}'">
    <td class="text-nowrap"><div class="fw-medium">${giorno}</div><div class="fw-medium">${data}</div></td>
    <td class="text-center"><i class="bi bi-clock"></i> ${orario} </td>
    <td class="text-center" onclick="event.stopPropagation();">${pdf ? `<a href="${pdf}" target="_blank"><i></i></a>` : ''}</td>
    <td class="fw-semibold"><i class="bi bi-water" title="Nuoto"></i> ${nome} </td>
    <td class="text-secondary"><i class="bi bi-geo-alt"></i> ${impianto} </td>
  </tr>`
const pagina = (...righe) => `<html><table><thead><tr><th>Data</th></tr></thead><tbody>${righe.join('')}</tbody></table></html>`
const dettaglio = (vasca, luogo, referente) => `<h6>Impianto Sportivo</h6><div class="fw-bold text-dark fs-5 mb-1">PISCINA</div>
  <span class="badge"><i></i>Vasca: ${vasca}m</span><div class="text-secondary small"><div>VIA ROMA 1</div>
  <div class="fw-medium text-dark mt-1">${luogo}</div></div><!-- Referente --><h6 class="fw-bold">
  <i></i>Referente</h6><div class="fw-bold text-dark mb-2">${referente}</div>`

describe('planning FIN', () => {
  it('legge data, turni, documento, nome e impianto', () => {
    const r = leggiPlanning(pagina(
      tr(1, 'Sabato', '5 Dic 2026', '- 15:00', '2^Coppa Test', 'FAUSTINA SPORTING CLUB'),
      tr(2, 'Domenica', '6 Dic 2026', '09:45 - 16:30', '2^Coppa Test', 'PISCINA COMUNALE LAMARMORA'),
      tr(3, 'Domenica', '10 Gen 2027', '09:00', 'Trofeo d&#039;Inverno', 'SALO&#039;', 'PDF/PLN2027-3-Trofeo%20X.pdf'),
    ))
    expect(r).toEqual([
      { id: 1, data: '2026-12-05', turno1: null, turno2: '15:00', documento: null, nome: '2^Coppa Test', impianto: 'FAUSTINA SPORTING CLUB' },
      { id: 2, data: '2026-12-06', turno1: '09:45', turno2: '16:30', documento: null, nome: '2^Coppa Test', impianto: 'PISCINA COMUNALE LAMARMORA' },
      { id: 3, data: '2027-01-10', turno1: '09:00', turno2: null, documento: 'https://portale.federnuoto.lombardia.it/PLN/PDF/PLN2027-3-Trofeo%20X.pdf', nome: "Trofeo d'Inverno", impianto: "SALO'" },
    ])
  })
  it('pagina senza tabella: nessuna riga', () => {
    expect(leggiPlanning('<html>errore</html>')).toEqual([])
  })
  it('dettaglio: vasca, città, provincia e chi organizza', () => {
    expect(leggiDettaglio(dettaglio(25, 'Lodi (LO)', 'FIN CRL'))).toEqual({ vasca: 25, citta: 'Lodi', provincia: 'LO', organizzatore: 'FIN CRL' })
    expect(leggiDettaglio(dettaglio(50, 'SESTO CALENDE (va)', 'Nuoto Club'))).toMatchObject({ vasca: 50, citta: 'Sesto Calende', provincia: 'VA' })
    expect(delComitato('FIN CRL')).toBe(true)
    expect(delComitato('Fiorenzuola Nuoto 90')).toBe(false)
  })
})

describe('stessa manifestazione', () => {
  it('nome del comunicato e del planning diventano uguali', () => {
    expect(chiaveNome('27-70 Linee Guida 1^ Prova Coppa Los Angeles')).toBe(chiaveNome('1^Coppa Los Angeles'))
    expect(chiaveNome('2^Coppa Los Angeles')).not.toBe(chiaveNome('1^Coppa Los Angeles'))
  })
  it('stesso nome entro 3 giorni = un gruppo; dopo = un altro', () => {
    const g = conGruppo([
      { id: 2, data: '2026-12-06', nome: '2^Coppa Test' }, { id: 1, data: '2026-12-05', nome: '2^Coppa Test' },
      { id: 3, data: '2027-01-23', nome: '2^Coppa Test' }, { id: 4, data: '2026-12-05', nome: 'Altra' },
    ])
    const per = Object.fromEntries(g.map((x) => [x.id, x.gruppo]))
    expect(per[1]).toBe(per[2])
    expect(per[1]).toBe('2coppatest|2026-12-05')
    expect(per[3]).toBe('2coppatest|2027-01-23')
    expect(per[4]).not.toBe(per[1])
  })
  it('trova il comunicato con i programmi uscito nei 30 giorni prima', () => {
    const com = (titolo, data, programmi = [{ nome: 'Lodi', url: 'x' }]) => ({ titolo, data, sezioni: programmi ? { Programmi: programmi } : {} })
    const lista = [
      com('27-70 Linee Guida 1^ Prova Coppa Test', '2026-11-23'),
      com('27-80 Linee Guida 2^ Prova Coppa Test', '2026-11-30', null), // ancora senza programmi
      com('27-62 Linee Guida 1^ Manifestazione Provinciale Esordienti', '2026-11-16'),
    ]
    expect(trovaComunicato(lista, '1^Coppa Test', '2026-11-28')?.data).toBe('2026-11-23')
    expect(trovaComunicato(lista, '2^Coppa Test', '2026-12-05')).toBeNull()
    expect(trovaComunicato(lista, '1^Manifestazione Provinciale Esordienti B', '2026-11-21')?.data).toBe('2026-11-16')
    expect(trovaComunicato(lista, '1^Man. Prov. Esordienti A', '2026-11-22')?.data).toBe('2026-11-16') // abbreviato nel planning
    expect(trovaComunicato(lista, '1^Coppa Test', '2027-01-23')).toBeNull() // troppo lontano
  })
})

// ---------- lavoro del server con rete e database finti ----------
function finti({ partecipazioni = [], gare = [], atleti = [] } = {}) {
  const st = { eventi: [], partecipazioni, manifestazioni: [], iscrizioni: [], avvisi: [], avvisiAdmin: [], gare }
  const db = {
    avvisaAdmin: async (n) => st.avvisiAdmin.push(n),
    eventiSalvati: async () => st.eventi.map((e) => ({ fonte: e.fonte, dettaglio_letto: !!e.dettaglio_letto })),
    salvaEventi: async (base, completi) => [...base, ...completi].forEach((e) => {
      const i = st.eventi.findIndex((x) => x.fonte === e.fonte)
      if (i >= 0) st.eventi[i] = { ...st.eventi[i], ...e }
      else st.eventi.push(e)
    }),
    partecipazioniInAttesa: async () => st.partecipazioni.filter((p) => p.partecipa && p.stato !== 'caricata'),
    eventiDeiGruppi: async (g) => st.eventi.filter((e) => g.includes(e.gruppo)),
    atletiSquadra: async () => atleti,
    gareEsistenti: async () => st.gare,
    creaManifestazione: async (m, isc) => { st.manifestazioni.push(m); st.iscrizioni.push(...isc) },
    aggiornaPartecipazione: async (a, c) => Object.assign(st.partecipazioni.find((p) => p.gruppo === a.gruppo), c),
    avvisaCoach: async (s, n) => st.avvisi.push(n),
  }
  return { st, db }
}
const PLANNING_HTML = pagina(
  tr(10, 'Sabato', '5 Dic 2026', '- 15:00', '2^Coppa Test', 'FAUSTINA SPORTING CLUB'),
  tr(11, 'Sabato', '5 Dic 2026', '- 15:00', '2^Coppa Test', 'ACQUA HUB MONZA'),
  tr(12, 'Domenica', '6 Dic 2026', '09:00 - 15:00', '2^Coppa Test', 'FAUSTINA SPORTING CLUB'),
)
const COMUNICATI_HTML = `<div class="row datagara"><span class="categoria">30/11/2026 - NUOTO</span>
  <div class="competizione">27-80 Linee Guida 2^ Prova Coppa Test</div><span class="corpo">
  <p><a href="https://www.finlombardia.net/Public/DATI/linee.pdf">27-80 Linee Guida</a></p><p>Programmi:</p>
  <p><a href="https://www.finlombardia.net/Public/DATI/monza.pdf">Monza</a></p><p><a href="https://www.finlombardia.net/Public/DATI/lodi.pdf">Lodi</a></p></span></div>`
const riga = (y, ...celle) => celle.map(([x, str]) => ({ x, y, str, pagina: 1 }))
const PDF = {
  'linee.pdf': [...riga(700, [40, 'Lodi – Faustina (10 corsie)']), ...riga(680, [40, '05/12/2026 15:30 SL100 M Assoluti 80'])],
  'lodi.pdf': [...riga(800, [40, '100 m Stile Libero Maschi Assoluti']), ...riga(780, [40, '1.'], [60, 'ROSSI MARIO'], [200, '2008'], [240, 'Squadra Uno'], [500, '58.10'])],
  'monza.pdf': [...riga(800, [40, '100 m Stile Libero Maschi Assoluti']), ...riga(780, [40, '1.'], [60, 'BIANCHI LUCA'], [200, '2009'], [240, 'Altra'], [500, '59.00'])],
}
const rete = {
  testo: async (url) => {
    if (url.includes('dett.php')) return { testo: url.endsWith('=11') ? dettaglio(50, 'Monza (MB)', 'FIN CRL') : dettaglio(25, 'Lodi (LO)', 'FIN CRL') }
    if (url.includes('submit=reset')) return { testo: PLANNING_HTML, cookie: 'PHPSESSID=x' }
    if (url.includes('submit=avanti')) return { testo: pagina() }
    if (url.includes('federnuoto.lombardia.it/categoria_sportiva')) return { testo: COMUNICATI_HTML }
    throw new Error('indirizzo inatteso ' + url)
  },
  documento: async (url, tipo) => (tipo === 'linee' ? leggiLineeGuida : leggiProgramma)(PDF[url.split('/').pop()]),
}

describe('tempi sopra i 10 minuti mescolati al nome della società', () => {
  it('non perde le prime cifre', () => {
    // posizioni come nel PDF vero (nomi inventati): società lunga e tempo "21.43.40" sovrapposti
    const celle = [[51, '57.'], [74, 'PROVA MARIO'], [273, '2013'], [306, 'Società Lunga Sportiva'], [483, 'Diletta'], [506, '2n'], [511.5, '1'], [516.2, 't'], [516.7, '.'], [519, 'i4'], [521, 's'], [525.1, '3'], [526, 't'], [528.7, 'i'], [530.4, '.'], [530.9, 'c'], [533.3, '4'], [535.9, 'a'], [538.6, '0']]
    const pezzi = [...riga(800, [40, '1500 m Stile Libero Maschi Assoluti']), ...riga(780, ...celle)]
    expect(leggiProgramma(pezzi)[0].iscritti[0]).toMatchObject({ nome: 'PROVA MARIO', tempo: `21'43"40`, societa: 'Società Lunga Sportiva Dilettantistica' })
  })
})

describe('programma trovato anche se il nome è diverso', () => {
  const man = { nome: 'Distanze Lunghe Categoria', inizio: '2026-12-08', fine: '2026-12-08', eventi: [{ data: '2026-12-08', citta: 'Lodi', livello: 'regionale' }] }
  const com = (titolo, url) => ({ titolo, data: '2026-12-01', sezioni: { Programmi: [{ nome: 'LODI - Assoluti', url: 'p' }] }, documento: { nome: titolo, url } })
  const cal = (data) => ({ Lodi: { impianto: 'x', gare: [{ data }], riscaldamenti: [] } })
  const leggi = (mappa) => async (url) => mappa[url]
  it('lo riconosce da date e piscina', async () => {
    const c = com('27-99 Linee Guida Gare Distanze Lunghe Regionali Invernali', 'a')
    expect(await cercaComunicato([c], man, leggi({ a: cal('2026-12-08') }))).toMatchObject({ com: c, modo: 'date' })
  })
  it('date di un\'altra gara o nome senza niente in comune: non lo prende', async () => {
    const c = com('27-99 Linee Guida Gare Distanze Lunghe Regionali', 'a')
    expect(await cercaComunicato([c], man, leggi({ a: cal('2026-12-20') }))).toBeNull()
    expect(await cercaComunicato([com('Coppa Brema', 'b')], man, leggi({ b: cal('2026-12-08') }))).toBeNull()
    expect(somiglianza('2^Coppa Los Angeles', '27-70 Linee Guida 1^ Prova Coppa Los Angeles')).toBe(0)
  })
  it('due possibili uguali: non sceglie a caso', async () => {
    const r = await cercaComunicato([com('Distanze Lunghe Alfa', 'a'), com('Distanze Lunghe Beta', 'b')], man, leggi({ a: cal('2026-12-08'), b: cal('2026-12-08') }))
    expect(r.dubbi).toHaveLength(2)
  })
})

describe('ricontrollo del giorno prima', () => {
  const s = (x) => ({ id: 'i1', atleta_id: 'a1', distanza: 800, stile: 'Stile libero', societa: 'S', stato: 'confermata', data: '2026-12-08', orario: '09:00', tempo_iscrizione: '10"00', citta: 'Lodi', ...x })
  const n = (x) => ({ ...s(x), id: undefined })
  it('niente di cambiato: nessuna segnalazione', () => {
    expect(confronta([s()], [n()], ['Lodi'])).toEqual({ cambiate: [], sparite: [], aggiunte: [] })
  })
  it('orario cambiato, gara nuova, gara sparita', () => {
    const d = confronta([s(), s({ id: 'i2', distanza: 1500 })], [n({ orario: '09:30' }), n({ distanza: 400 })], ['Lodi'])
    expect(d.cambiate[0].cosa).toEqual(['ore 09:00 → 09:30'])
    expect(d.aggiunte.map((x) => x.distanza)).toEqual([400])
    expect(d.sparite.map((x) => x.id)).toEqual(['i2'])
  })
  it('città non letta: non dice che è sparita', () => {
    expect(confronta([s()], [], []).sparite).toEqual([])
  })
})

describe('ricontrollo: giro completo con database finto', () => {
  it('orario cambiato: aggiorna e avvisa una volta; gara sparita non ripetuta', async () => {
    const st = { part: { squadra_id: 's', gruppo: 'g', stato: 'caricata' }, avvisi: [], agg: [], isc: [
      { id: 'i1', atleta_id: 'a1', distanza: 100, stile: 'Stile libero', societa: 'Squadra Uno', stato: 'confermata', data: '2026-12-05', orario: '15:00', tempo_iscrizione: '58"10' },
      { id: 'i2', atleta_id: 'a1', distanza: 200, stile: 'Rana', societa: 'Squadra Uno', stato: 'confermata', data: '2026-12-05', orario: '16:00' },
    ] }
    const db = {
      partecipazioniCaricate: async () => [st.part],
      eventiDeiGruppi: async () => [{ gruppo: 'g', nome: '2^Coppa Test', data: '2026-12-05', citta: 'Lodi', livello: 'regionale' }],
      manifestazioniDi: async () => [{ id: 'm', citta: 'Lodi', iscrizioni: st.isc }],
      atletiSquadra: async () => [{ id: 'a1', nome: 'Mario', cognome: 'Rossi', sesso: 'M' }],
      aggiornaIscrizione: async (a, s, n, cambi) => { st.agg.push(cambi); Object.assign(s, cambi); Object.assign(st.isc.find((x) => x.id === s.id), cambi) },
      aggiungiIscrizione: async () => {}, avvisaCoach: async (s, n) => st.avvisi.push(n), avvisaAdmin: async () => {},
      aggiornaPartecipazione: async (a, c) => Object.assign(st.part, c),
    }
    await ricontrolla({ rete, db, oggi: '2026-12-04', adesso: Date.parse('2026-12-04T08:00:00Z') })
    expect(st.agg[0]).toMatchObject({ orario: '15:30' })
    expect(st.avvisi).toHaveLength(1)
    expect(st.avvisi[0].testo).toMatch(/15:00 → 15:30/)
    await ricontrolla({ rete, db, oggi: '2026-12-04', adesso: Date.parse('2026-12-04T13:00:00Z') })
    expect(st.avvisi).toHaveLength(2) // resta solo la gara sparita: testo nuovo, poi basta
    await ricontrolla({ rete, db, oggi: '2026-12-04', adesso: Date.parse('2026-12-04T18:00:00Z') })
    expect(st.avvisi).toHaveLength(2)
  })
})

describe('ricontrollo: la mattina della gara', () => {
  const finto = (part, isc) => {
    const st = { part: { squadra_id: 's', gruppo: 'g', stato: 'caricata', ...part }, avvisi: [], letti: 0 }
    const db = {
      partecipazioniCaricate: async () => [st.part],
      eventiDeiGruppi: async () => [{ gruppo: 'g', nome: '2^Coppa Test', data: '2026-12-05', citta: 'Lodi', livello: 'regionale' }],
      manifestazioniDi: async () => (isc ? [{ id: 'm', citta: 'Lodi', iscrizioni: isc }] : []),
      atletiSquadra: async () => [{ id: 'a1', nome: 'Mario', cognome: 'Rossi', sesso: 'M' }],
      aggiornaIscrizione: async () => {}, aggiungiIscrizione: async () => {},
      avvisaCoach: async (s, n) => st.avvisi.push(n), avvisaAdmin: async () => {},
      aggiornaPartecipazione: async (a, c) => Object.assign(st.part, c),
    }
    const spia = { ...rete, testo: async (u) => { st.letti++; return rete.testo(u) } }
    return { st, giro: (oggi, adesso) => ricontrolla({ rete: spia, db, oggi, adesso: Date.parse(adesso) }) }
  }
  const isc = () => [{ id: 'i1', atleta_id: 'a1', distanza: 100, stile: 'Stile libero', societa: 'Squadra Uno', stato: 'confermata', data: '2026-12-05', orario: '15:00' }]
  it('la mattina rilegge e dice se cambia; il pomeriggio e il giorno dopo no', async () => {
    const { st, giro } = finto({ ricontrollato_il: '2026-12-04T18:00:00Z' }, isc())
    await giro('2026-12-05', '2026-12-05T13:00:00Z') // le 14 a Roma
    await giro('2026-12-06', '2026-12-06T05:30:00Z')
    expect(st.letti).toBe(0)
    await giro('2026-12-05', '2026-12-05T05:23:00Z') // le 6:23
    expect(st.avvisi[0].testo).toMatch(/15:00 → 15:30/)
  })
  it('gara tolta dal coach: segna comunque il giro, senza avvisi', async () => {
    const { st, giro } = finto({}, null)
    await giro('2026-12-04', '2026-12-04T08:00:00Z')
    expect(st.part.ricontrollato_il).toBe('2026-12-04T08:00:00.000Z')
    expect(st.avvisi).toHaveLength(0)
  })
})

describe('titoli tagliati e con la data', () => {
  const com = (titolo, nome) => ({ titolo, data: '2026-12-01', sezioni: { Programmi: [{ nome: 'Lodi', url: 'x' }] }, documento: { nome, url: 'y' } })
  const lunghe = com('27-79 Linee Guida Distanze Lunghe Categoria 8 Dice', '27-79 Linee Guida Distanze Lunghe Categoria 8 Dicembre 2026')
  const esordienti = com('27-62 Linee Guida 1^ Manifestazione Provinciale Es', '27-62 Linee Guida 1^ Manifestazione Provinciale Esordienti')
  it('riconosce il comunicato vero delle Distanze Lunghe e dà un nome pulito', () => {
    expect(trovaComunicato([lunghe], 'Distanze Lunghe Categoria', '2026-12-08')).toBe(lunghe)
    expect(nomeDaComunicato(titoloIntero(lunghe))).toBe('Distanze Lunghe Categoria')
    expect(trovaComunicato([lunghe], 'Distanze Lunghe Esordienti A', '2026-12-08')).toBeNull()
    expect(trovaComunicato([esordienti], '1^Man. Prov. Esordienti B', '2026-12-05')).toBe(esordienti)
    expect(senzaData('1^ Prova Coppa Test')).toBe('1^ Prova Coppa Test')
    expect(senzaData('Coppa Test 5-6/12')).toBe('Coppa Test')
  })
})

describe('lavoro del server', () => {
  it('salva il calendario con vasca e città e non rilegge i dettagli già letti', async () => {
    const { st, db } = finti()
    const e = await aggiornaCalendario({ rete, db, oggi: '2026-11-30' })
    expect(e).toMatchObject({ righe: 3, dettagli: 3 })
    expect(st.eventi.find((x) => x.fonte === 'lombardia:11')).toMatchObject({ citta: 'Monza', vasca: 50, livello: 'regionale', gruppo: '2coppatest|2026-12-05' })
    const di = await aggiornaCalendario({ rete, db, oggi: '2026-11-30' })
    expect(di.dettagli).toBe(0)
    expect(st.eventi).toHaveLength(3)
  })
  it('programma uscito: crea la gara nella piscina dove sono iscritti gli atleti e avvisa il coach', async () => {
    const atleti = [{ id: 'a1', nome: 'Mario', cognome: 'Rossi', sesso: 'M' }, { id: 'a2', nome: 'Anna', cognome: 'Verdi', sesso: 'F' }]
    const { st, db } = finti({ atleti, partecipazioni: [{ squadra_id: 's1', gruppo: '2coppatest|2026-12-05', partecipa: true, stato: null }] })
    await aggiornaCalendario({ rete, db, oggi: '2026-11-30' })
    const e = await caricaProgrammi({ rete, db, oggi: '2026-11-30' })
    expect(e.caricate).toHaveLength(1)
    expect(st.manifestazioni).toEqual([expect.objectContaining({ squadra_id: 's1', nome: '2^ Prova Coppa Test', citta: 'Lodi', vasca: 25, gruppo: '2coppatest|2026-12-05' })])
    expect(st.iscrizioni).toEqual([expect.objectContaining({ atleta_id: 'a1', distanza: 100, stile: 'Stile libero', data: '2026-12-05', orario: '15:30', tempo_iscrizione: '58"10', stato: 'confermata' })])
    expect(st.partecipazioni[0]).toMatchObject({ stato: 'caricata', nota: 'Lodi: 1 atleta' })
    expect(st.avvisi).toHaveLength(1)
  })
  it('un programma che non si legge: carica gli altri, segna errore, avvisa una volta sola e poi recupera', async () => {
    const atleti = [{ id: 'a1', nome: 'Mario', cognome: 'Rossi', sesso: 'M' }]
    const { st, db } = finti({ atleti, partecipazioni: [{ squadra_id: 's1', gruppo: '2coppatest|2026-12-05', partecipa: true }] })
    await aggiornaCalendario({ rete, db, oggi: '2026-11-30' })
    const rotta = { ...rete, documento: async (url, tipo) => { if (url.endsWith('monza.pdf')) throw new Error('rotto'); return rete.documento(url, tipo) } }
    for (let i = 0; i < 3; i++) {
      await caricaProgrammi({ rete: rotta, db, oggi: '2026-11-30' })
      st.gare = st.iscrizioni // il database vero ricorda le gare già messe
    }
    expect(st.partecipazioni[0].stato).toBe('errore')
    expect(st.partecipazioni[0].nota).toMatch(/Monza/)
    expect(st.manifestazioni).toHaveLength(1)
    expect(st.avvisiAdmin).toHaveLength(1)
    expect(st.avvisi.filter((a) => /scrivi al supporto/.test(a.titolo))).toHaveLength(1)
    await caricaProgrammi({ rete, db, oggi: '2026-11-30' })
    expect(st.partecipazioni[0].stato).toBe('caricata')
    expect(st.manifestazioni).toHaveLength(1)
  })
  it('linee guida non leggibili: non carica gare senza data e lo dice', async () => {
    const atleti = [{ id: 'a1', nome: 'Mario', cognome: 'Rossi', sesso: 'M' }]
    const { st, db } = finti({ atleti, partecipazioni: [{ squadra_id: 's1', gruppo: '2coppatest|2026-12-05', partecipa: true }] })
    await aggiornaCalendario({ rete, db, oggi: '2026-11-30' })
    await caricaProgrammi({ rete: { ...rete, documento: async () => { throw new Error('giù') } }, db, oggi: '2026-11-30' })
    expect(st.manifestazioni).toHaveLength(0)
    expect(st.partecipazioni[0]).toMatchObject({ stato: 'errore' })
    expect(st.avvisiAdmin).toHaveLength(1)
  })
  it('gara già presente: non la rimette', async () => {
    const atleti = [{ id: 'a1', nome: 'Mario', cognome: 'Rossi', sesso: 'M' }]
    const { st, db } = finti({ atleti, gare: [{ atleta_id: 'a1', data: '2026-12-05', distanza: 100, stile: 'Stile libero' }],
      partecipazioni: [{ squadra_id: 's1', gruppo: '2coppatest|2026-12-05', partecipa: true }] })
    await aggiornaCalendario({ rete, db, oggi: '2026-11-30' })
    await caricaProgrammi({ rete, db, oggi: '2026-11-30' })
    expect(st.manifestazioni).toHaveLength(0)
    expect(st.partecipazioni[0].stato).toBe('caricata')
  })
  it('nessun atleta negli iscritti: lo segna e non rilegge gli stessi programmi', async () => {
    const atleti = [{ id: 'a9', nome: 'Nessuno', cognome: 'Mai', sesso: 'M' }]
    const { st, db } = finti({ atleti, partecipazioni: [{ squadra_id: 's1', gruppo: '2coppatest|2026-12-05', partecipa: true }] })
    await aggiornaCalendario({ rete, db, oggi: '2026-11-30' })
    await caricaProgrammi({ rete, db, oggi: '2026-11-30' })
    expect(st.partecipazioni[0].stato).toBe('nessun_atleta')
    let letti = 0
    await caricaProgrammi({ rete: { ...rete, documento: async (u, t) => { letti++; return rete.documento(u, t) } }, db, oggi: '2026-11-30' })
    expect(letti).toBe(0)
  })
  it('gara lontana (oltre 14 giorni) o con risposta "no": non legge niente', async () => {
    const { st, db } = finti({ partecipazioni: [{ squadra_id: 's1', gruppo: '2coppatest|2026-12-05', partecipa: true }] })
    await aggiornaCalendario({ rete, db, oggi: '2026-11-01' })
    const e = await caricaProgrammi({ rete: { ...rete, testo: async (u) => { if (u.includes('categoria_sportiva')) throw new Error('non doveva'); return rete.testo(u) } }, db, oggi: '2026-11-01' })
    expect(e.caricate).toEqual([])
    expect(st.manifestazioni).toHaveLength(0)
  })
  it('in prova non scrive niente', async () => {
    const atleti = [{ id: 'a1', nome: 'Mario', cognome: 'Rossi', sesso: 'M' }]
    const { st, db } = finti({ atleti, partecipazioni: [{ squadra_id: 's1', gruppo: '2coppatest|2026-12-05', partecipa: true }] })
    await aggiornaCalendario({ rete, db, oggi: '2026-11-30' })
    const e = await caricaProgrammi({ rete, db, oggi: '2026-11-30', soloProva: true })
    expect(e.caricate).toHaveLength(1)
    expect(st.manifestazioni).toHaveLength(0)
    expect(st.partecipazioni[0].stato).toBeUndefined()
  })
})

describe('copie per il server', () => {
  it('leggi.js e abbina.js della funzione sono uguali a quelli dell\'app', () => {
    for (const f of ['leggi.js', 'abbina.js']) {
      const a = readFileSync(new URL('./' + f, import.meta.url), 'utf8')
      const b = readFileSync(new URL('../../../supabase/functions/calendario-fin/' + f, import.meta.url), 'utf8')
      expect(b, f).toBe(a)
    }
  })
})

describe('calendario nell\'app', () => {
  const ev = (fonte, gruppo, data, citta, x = {}) => ({ fonte, gruppo, nome: gruppo.split('|')[0], data, citta, impianto: citta.toUpperCase(), vasca: 25, regione: 'Lombardia', livello: 'regionale', ...x })
  const eventi = [
    ev(1, 'coppa|2026-12-05', '2026-12-05', 'Lodi'), ev(2, 'coppa|2026-12-05', '2026-12-06', 'Lodi'), ev(3, 'coppa|2026-12-05', '2026-12-05', 'Monza'),
    ev(4, 'lunghe|2026-12-08', '2026-12-08', 'Cremona'),
    ev(5, 'criteria|2027-03-17', '2027-03-17', 'Riccione', { regione: null, livello: 'nazionale' }),
    ev(6, 'veneto|2026-12-05', '2026-12-05', 'Padova', { regione: 'Veneto' }),
    ev(7, 'vecchia|2026-11-28', '2026-11-28', 'Lodi'),
    ev(8, 'trofeo|2026-12-20', '2026-12-20', 'Lodi', { livello: 'societa' }),
  ]
  it('solo regione della squadra e nazionali, da oggi, raggruppate per piscina', () => {
    const l = manifestazioni(eventi, [{ gruppo: 'lunghe|2026-12-08', partecipa: false }], 'Lombardia', '2026-11-30')
    expect(l.map((m) => m.gruppo)).toEqual(['coppa|2026-12-05', 'lunghe|2026-12-08', 'trofeo|2026-12-20', 'criteria|2027-03-17'])
    expect(l[0]).toMatchObject({ inizio: '2026-12-05', fine: '2026-12-06', quando: 'sab 5 – dom 6 dic', risposta: null })
    expect(l[0].sedi.map((s) => [s.citta, s.giorni])).toEqual([['Lodi', ['2026-12-05', '2026-12-06']], ['Monza', ['2026-12-05']]])
    expect(l[1].risposta).toBe(false)
    expect(l[3].nazionale).toBe(true)
    expect(giorniGara(l).has('2026-12-08')).toBe(false) // risposto no
    expect(giorniGara(l).has('2026-12-06')).toBe(true)
  })
  it('date scritte per il coach', () => {
    expect(quando('2026-12-08')).toBe('mar 8 dic')
    expect(quando('2027-01-30', '2027-02-01')).toBe('sab 30 gen – lun 1 feb')
  })
  it('frase sullo stato', () => {
    const m = { risposta: true, delComitato: true, inizio: '2026-12-05' }
    expect(frasePartecipazione(m, '2026-11-30').testo).toMatch(/Quando la FIN pubblica/)
    expect(frasePartecipazione({ ...m, stato: 'caricata', nota: 'Lodi: 9 atleti' }, '2026-11-30').testo).toMatch(/Lodi: 9 atleti/)
    expect(frasePartecipazione({ ...m, delComitato: false }, '2026-11-30').testo).toMatch(/trofeo/)
    expect(frasePartecipazione({ ...m, risposta: false }, '2026-11-30')).toBeNull()
    expect(frasePartecipazione({ ...m, stato: 'errore' }, '2026-11-30').testo).toMatch(/non riesco a leggerli/)
    const adesso = Date.parse('2026-11-30T12:00:00Z')
    expect(frasePartecipazione({ ...m, controllato: '2026-11-30T04:00:00Z' }, '2026-11-30', adesso).testo).toMatch(/è fermo/)
    expect(frasePartecipazione({ ...m, controllato: '2026-11-30T11:00:00Z' }, '2026-11-30', adesso).testo).toMatch(/Quando la FIN/)
    // a 3 giorni dalla gara senza programmi: avviso con il supporto; a 4 ancora no
    expect(frasePartecipazione(m, '2026-12-02')).toMatchObject({ tipo: 'avviso', supporto: true })
    expect(frasePartecipazione(m, '2026-12-02').testo).toMatch(/controlla manualmente.*scrivi al supporto/)
    expect(frasePartecipazione(m, '2026-12-01').supporto).toBeUndefined()
  })
})
