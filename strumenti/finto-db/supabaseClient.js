// FINTO database in memoria per vedere il layout senza toccare nessun Supabase.
// Dati = copia del backup di produzione dell'8 ottobre. Le scritture restano in memoria.
import dati from 'C:/Users/maipa/Documents/Progetti/SwimLine4-backup/2026-10-08/dati-produzione.json'

const tabelle = {}
for (const [k, v] of Object.entries(dati)) if (Array.isArray(v)) tabelle[k] = structuredClone(v)
const UTENTI = {
  admin: '66341edd-f376-4474-84e2-f053b48793a5',
  coach: '354b286b-f344-4717-95c4-b698863bd3b2',
  atleta: 'e0c63c5a-989a-4d92-a5d0-11e62e6e1832', // Atleta Uno
  genitore: '4a22335f-d5d6-47a9-9253-f9a9215386d6', // Genitore Uno
  attesa: 'coach-attesa', // coach in attesa del primo coach (migrazione 61)
}
// Dati inventati per provare genitori, record e gare: Genitore Uno collegato ad Atleta Uno
{
  const A = UTENTI.atleta
  const g = (gg) => { const d = new Date(); d.setDate(d.getDate() + gg); return d.toISOString().slice(0, 10) }
  const t = (s) => `${Math.floor(s / 60)}'${String(Math.floor(s % 60)).padStart(2, '0')}"${String(Math.round((s % 1) * 100)).padStart(2, '0')}`
  tabelle.genitori_figli = [{ id: 'gf1', genitore_id: UTENTI.genitore, atleta_id: A, stato: 'approvato' }]
  tabelle.gare = [65.4, 64.8, 64.1, 63.2].map((s, i) => ({
    id: 'gara' + i, atleta_id: A, nome_gara: 'Trofeo ' + (i + 1), distanza: 100, stile: 'Stile libero', tempo: t(s), data_gara: g(-80 + i * 25), passaggi: [],
  })).concat([32.9, 32.7, 32.75, 32.55, 32.62].map((s, i) => ({
    // 50 SL con tempi vicini: per vedere la scala ai decimi del grafico
    id: 'gara50-' + i, atleta_id: A, nome_gara: 'Meeting ' + (i + 1), distanza: 50, stile: 'Stile libero', vasca: 25, tempo: t(s), data_gara: g(-60 + i * 12), passaggi: [],
  }))).concat([{ id: 'gara9', atleta_id: A, nome_gara: "Trofeo d'Autunno", distanza: 100, stile: 'Stile libero', tempo: null, data_gara: g(8), orario: '09:30:00', luogo: 'Piscina Comunale', note: 'Ritrovo 8:45', passaggi: [], ordine: 0 }]).map((r) => ({ da_confermare: false, ...r }))
  // un risultato arrivato dal sito ufficiale (migrazione 56), per vedere posto in batteria e in classifica
  Object.assign(tabelle.gare[3], { passaggi: [t(30.4)], piazzamento: { batteria: 4, posto_batteria: 3, categoria: 'Unica Femmine', posizione: 19, classificati: 70 } })
  tabelle.allenamenti = [0, 1, 2].map((i) => ({
    id: 'all' + i, atleta_id: A, tipo_lavoro: 'C1', distanza: 100, ripetizioni: 4, stile: 'Stile libero',
    passaggi: [t(70 - i), t(70.5 - i), t(71 - i), t(71.2 - i)], data_allenamento: g(-12 + i * 4),
  })).concat([0, 1, 2].map((i) => ({
    // stessi 100 SL ma in A2 (più lenti per scelta): per provare il filtro "Lavoro" nei progressi
    id: 'allA2-' + i, atleta_id: A, tipo_lavoro: 'A2', distanza: 100, ripetizioni: 8, stile: 'Stile libero',
    passaggi: [t(82 - i), t(82.5 - i)], data_allenamento: g(-14 + i * 5),
  })))
  // società "Test Team" con i suoi gruppi (come vorremmo nel database vero)
  tabelle.societa = [{ id: 'soc1', nome: 'Test Team', capo_id: UTENTI.admin, created_at: g(0) }]
  tabelle.squadre.forEach((s) => { if (s.nome === 'Test Team') s.societa_id = 'soc1' })
  tabelle.squadre.push(
    { id: 'gr-mauri', nome: 'Test team Mauri', coach_id: null, societa_id: 'soc1', created_at: g(0) },
    { id: 'gr-paura', nome: 'Test team Paura', coach_id: null, societa_id: 'soc1', created_at: g(0) },
  )
  // allenamento di oggi della squadra di Atleta Uno (righe del piano vero del 12/10 di Test team Mauri), pubblicato
  const sqA = tabelle.profiles.find((p) => p.id === A)?.squadra_id
  if (sqA) {
    ;(tabelle.allenamenti_squadra ||= []).push({
      id: 'piano-oggi', squadra_id: sqA, coach_id: UTENTI.coach, data: g(0), titolo: null, categorie: ['C1'], pubblicato: true, visibilita: 'squadra',
      righe: [
        { tipo_lavoro: 'B1', distanza: 200, ripetizioni: 4, stile: 'A scelta', note: '', minuti: null, ripartenza: null, ripartenze: null, serie: { id: 's1', giri: 2, recupero: null, minuti: null } },
        { tipo_lavoro: 'B1', distanza: 100, ripetizioni: 2, stile: 'A scelta', note: '', minuti: null, ripartenza: null, ripartenze: null, serie: { id: 's1', giri: 2, recupero: null, minuti: null } },
        { tipo_lavoro: 'C1', distanza: 75, ripetizioni: 4, stile: 'Stile libero', stili: ['', 'Proprio stile', '', 'Proprio stile'], note_rip: ['forte', 'piano', 'forte', 'piano'], note: '', minuti: null, ripartenza: null, ripartenze: null },
        { tipo_lavoro: 'Tecnica', distanza: 50, ripetizioni: 16, stile: 'Misti', note: '', minuti: null, ripartenza: null, ripartenze: null },
        { tipo_lavoro: 'A2', distanza: 400, ripetizioni: 4, stile: 'Stile libero', note: '', minuti: null, ripartenza: '6\'00"', ripartenze: null },
        { tipo_lavoro: 'C3', distanza: 25, ripetizioni: 12, stile: 'Stile libero', note: '', minuti: null, ripartenza: '40"', ripartenze: null },
        // l'atleta sceglie lo stile che ha fatto
        { tipo_lavoro: 'C1', distanza: 100, ripetizioni: 3, stile: 'A scelta', note: '', minuti: null, ripartenza: null, ripartenze: null },
      ],
    })
  }
  // certificato medico di Atleta Uno in scadenza tra 10 giorni (per provare "Da fare" del coach)
  ;(tabelle.atleta_riferimenti ||= []).push({ atleta_id: A, certificato_scadenza: g(10) })
  tabelle.notifiche = [
    { id: 'n1', destinatario_id: A, tipo: 'record', titolo: 'Nuovo primato!', testo: 'Hai nuotato i 100 SL in gara in 1\'03"20, -0"90 rispetto al record precedente.', link: '/gare', letta: false, created_at: new Date().toISOString() },
    { id: 'n2', destinatario_id: UTENTI.genitore, tipo: 'gara_nuova', titolo: 'Nuova gara in calendario', testo: "Trofeo d'Autunno, ore 09:30, Piscina Comunale.", link: '/gare', letta: false, created_at: new Date().toISOString() },
  ]
  // migrazione 43: Atleta Uno con 1240 punti, premi con costo e probabilità, una voce del coach
  if (sqA) {
    tabelle.punti_config = [{ squadra_id: sqA, punti_presenza: 10, punti_risultati: 5, punti_gara: 15, punti_miglioramento: 0, soglia_premio: 1000 }]
    tabelle.punti_movimenti = [{ id: 'pm1', atleta_id: A, squadra_id: sqA, punti: 1240, motivo: 'Presenze di ottobre', riferimento: 'prova', data: g(-1), created_at: new Date().toISOString() }]
    tabelle.premi_catalogo = [
      ['Scegli lo stile del defaticamento', 6, 900], ['Un 50 in meno nel riscaldamento', 6, 950], ['Scegli la tua corsia', 4, 1000],
      ['Tuffi a fine allenamento', 3, 1000], ['Salta un 400', 1, 1000],
    ].map(([nome, peso, costo], i) => ({ id: 'pr' + i, squadra_id: sqA, nome, peso, costo, attivo: true, created_at: g(-5 + i) }))
    tabelle.punti_voci = [{ id: 'v1', squadra_id: sqA, nome: 'Allenamento extra', punti: 20, created_at: g(-2) }]
    tabelle.premi_atleta = []
  }
}

// migrazione 58: calendario FIN (come lo scrive la funzione "calendario-fin") e risposte del coach
{
  const g = (gg) => { const d = new Date(); d.setDate(d.getDate() + gg); return d.toISOString().slice(0, 10) }
  const ev = (n, nome, chiave, gg, citta, impianto, x = {}) => ({ id: 'ev' + n, fonte: 'lombardia:' + n, regione: 'Lombardia', gruppo: `${chiave}|${g(x.primo ?? gg)}`, nome, data: g(gg), citta, impianto, vasca: 25, livello: 'regionale', dettaglio_letto: true, ...x })
  tabelle.squadre.forEach((s) => { s.regione = 'Lombardia' })
  tabelle.eventi_fin = [
    ...['Monza', 'Lodi', 'Brescia', 'Novara'].flatMap((c, i) => [ev(10 + i, '2^Coppa Los Angeles', '2coppalosangeles', 5, c, 'PISCINA ' + c.toUpperCase()), ev(20 + i, '2^Coppa Los Angeles', '2coppalosangeles', 6, c, 'PISCINA ' + c.toUpperCase(), { primo: 5 })]),
    ev(30, 'Distanze Lunghe Categoria', 'distanzelunghecategoria', 8, 'Lodi', 'FAUSTINA SPORTING CLUB'),
    ev(31, 'Distanze Lunghe Categoria', 'distanzelunghecategoria', 8, 'Cremona', 'PISCINA COMUNALE CREMONA'),
    ev(40, '2^Manifestazione Provinciale Esordienti B', '2manifestazioneprovincialeesordientib', 12, 'Lodi', 'FAUSTINA SPORTING CLUB'),
    ev(50, '5°Laus Christmas Cup', '5lauschristmascup', 19, 'Lodi', 'FAUSTINA SPORTING CLUB', { livello: 'societa' }),
    ev(60, 'Criteria Nazionali Giovanili', 'criterianazionaligiovanili', 107, 'Riccione', 'STADIO DEL NUOTO', { regione: null, livello: 'nazionale', vasca: 50 }),
  ]
  // migrazione 67: gare UISP della squadra
  tabelle.gare_squadra = [
    { id: 'u1', squadra_id: tabelle.squadre[0]?.id, data: g(8), ente: 'UISP', nome: '2ª Giornata Gare UISP', luogo: 'Monza', nota: 'Esclusi partecipanti Distanze Speciali' },
    { id: 'u2', squadra_id: tabelle.squadre[0]?.id, data: g(40), ente: 'UISP', nome: '4ª Giornata Gare UISP', luogo: null, nota: null },
  ]
  // migrazione 76: tempi UISP di chi non ha un account (nomi inventati)
  tabelle.tempi_uisp = [['Prova Anna', 25, 'Stile libero', '22"55', 'Esordienti C · Femminile', 4], ['Esempio Luca', 50, 'Rana', '46"11', 'Esordienti A · Maschile', 5], ['Prova Anna', 25, 'Dorso', '25"41', 'Esordienti C · Femminile', 8]]
    .map(([atleta, distanza, stile, tempo, categoria, posizione], i) => ({ id: 't' + i, squadra_id: tabelle.squadre[0]?.id, data: g(-1), manifestazione: '1ª Giornata Gare UISP', atleta, distanza, stile, tempo, categoria, posizione, classificati: 20 }))
  tabelle.partecipazioni_fin = [{ squadra_id: tabelle.squadre[0]?.id, gruppo: `distanzelunghecategoria|${g(8)}`, partecipa: true, stato: 'in_attesa_programma' }]
  tabelle.profiles.push({ id: 'coach-attesa', nome: 'Coach', cognome: 'Attesa', role: 'coach_in_attesa', squadra_id: null })
  tabelle.coach_squadra = [{ squadra_id: tabelle.squadre.find((s) => s.coach_id === '354b286b-f344-4717-95c4-b698863bd3b2')?.id, coach_id: 'vice-finto', nome: 'Laura', cognome: 'Vice', stato: 'in_attesa' }]
  tabelle.controlli_fin = [{ chiave: 'planning', ultimo: new Date().toISOString(), esito: '{}' }]
}
// interruttori del Pannello come sul sito vero: Archivio gare acceso
tabelle.impostazioni_app = [{ chiave: 'funzioni', valore: { punti: true, archivio: true } }]
const RPC_FIN = {
  // migrazione 72: orario di pubblicazione fisso della squadra
  imposta_orario_squadra({ p_squadra, p_orario }) {
    const l = (tabelle.impostazioni_squadra ||= [])
    const r = l.find((x) => x.squadra_id === p_squadra)
    if (r) r.orario_visibile = p_orario
    else l.push({ squadra_id: p_squadra, orario_visibile: p_orario, permessi: {} })
    return null
  },
  rispondi_gara_fin({ p_squadra, p_gruppo, p_partecipa }) {
    const l = tabelle.partecipazioni_fin
    const i = l.findIndex((r) => r.squadra_id === p_squadra && r.gruppo === p_gruppo)
    if (p_partecipa == null) { if (i >= 0) l.splice(i, 1); return null }
    if (i >= 0) Object.assign(l[i], { partecipa: p_partecipa, stato: l[i].stato === 'caricata' ? 'caricata' : null })
    else l.push({ squadra_id: p_squadra, gruppo: p_gruppo, partecipa: p_partecipa, stato: null })
    return null
  },
  // migrazione 59: un secondo coach finto che chiede di allenare la squadra del coach
  allenatori_squadra({ p_squadra }) {
    const s = tabelle.squadre.find((x) => x.id === p_squadra)
    const p = (id) => tabelle.profiles.find((x) => x.id === id) || {}
    const primo = s?.coach_id ? [{ coach_id: s.coach_id, nome: p(s.coach_id).nome, cognome: p(s.coach_id).cognome, primo: true, stato: 'approvato' }] : []
    return [...primo, ...(tabelle.coach_squadra || []).filter((c) => c.squadra_id === p_squadra).map((c) => ({ coach_id: c.coach_id, nome: c.nome, cognome: c.cognome, primo: false, stato: c.stato }))]
  },
  mie_richieste_coach() { return utente.id === 'coach-attesa' ? [{ squadra_id: 'x', squadra_nome: 'Test Team', stato: 'in_attesa' }] : [] },
  // migrazione 62: codice titolare
  admin_codice_titolare({ p_squadra, p_nuovo }) {
    const l = (tabelle.codici_titolare ||= {})
    if (p_nuovo || !l[p_squadra]) l[p_squadra] = p_nuovo ? 'M3QZ8HTA' : 'K7MP2QXD'
    return l[p_squadra]
  },
  controlla_codice_titolare({ p_codice }) { return p_codice.replace(/[^A-Z0-9]/gi, '').toUpperCase() === 'K7MP2QXD' ? 'Squadra di prova' : null },
  usa_codice_titolare() { return 'Squadra di prova' },
  rispondi_coach_squadra({ p_squadra, p_coach, p_accetta }) {
    const l = tabelle.coach_squadra || []
    const i = l.findIndex((c) => c.squadra_id === p_squadra && c.coach_id === p_coach)
    if (i >= 0) { if (p_accetta) l[i].stato = 'approvato'; else l.splice(i, 1) }
    return null
  },
  togli_coach_squadra({ p_squadra, p_coach }) {
    tabelle.coach_squadra = (tabelle.coach_squadra || []).filter((c) => !(c.squadra_id === p_squadra && c.coach_id === p_coach))
    return null
  },
  chiedi_di_allenare({ p_nome }) { return p_nome },
  imposta_regione_squadra({ p_squadra, p_regione }) { const s = tabelle.squadre.find((x) => x.id === p_squadra); if (s) s.regione = p_regione; return null },
}

const chi = (() => { try { return localStorage.getItem('mock-utente') || 'admin' } catch { return 'admin' } })()
const utente = { id: UTENTI[chi] || UTENTI.admin, email: 'mock@locale' }

function query(nome) {
  const filtri = []
  let ordine = null, limite = null, modo = 'lista', azione = null, valori = null, conflitto = ['id']
  const q = {
    select() { return q }, eq(c, v) { filtri.push((r) => r[c] === v); return q }, neq(c, v) { filtri.push((r) => r[c] !== v); return q },
    in(c, vs) { filtri.push((r) => vs.includes(r[c])); return q }, gte(c, v) { filtri.push((r) => r[c] >= v); return q },
    lte(c, v) { filtri.push((r) => r[c] <= v); return q }, gt(c, v) { filtri.push((r) => r[c] > v); return q }, lt(c, v) { filtri.push((r) => r[c] < v); return q },
    is(c, v) { filtri.push((r) => (r[c] ?? null) === v); return q }, not() { return q }, or() { return q }, ilike() { return q }, range() { return q },
    order(c, o = {}) { ordine = [c, o.ascending !== false]; return q }, limit(n) { limite = n; return q },
    single() { modo = 'uno'; return q }, maybeSingle() { modo = 'forse'; return q },
    insert(v) { azione = 'ins'; valori = v; return q }, upsert(v, o = {}) { azione = 'ups'; valori = v; conflitto = (o.onConflict || 'id').split(','); return q },
    update(v) { azione = 'upd'; valori = v; return q }, delete() { azione = 'del'; return q },
    then(ok, ko) { return Promise.resolve(esegui()).then(ok, ko) },
  }
  function esegui() {
    // la vista compagni_squadra: atleti della mia squadra
    if (nome === 'compagni_squadra') {
      const io = (tabelle.profiles || []).find((p) => p.id === utente.id)
      // come la vista vera: la categoria sì, la data di nascita no
      tabelle.compagni_squadra = (tabelle.profiles || []).filter((p) => ['atleta', 'admin'].includes(p.role) && p.squadra_id && p.squadra_id === io?.squadra_id)
        .map(({ data_nascita, ...p }) => ({ ...p, categoria: data_nascita ? 'Ragazzi o Juniores' : null }))
    }
    // migrazione 75: le gare dei compagni, senza note, luogo e orario
    if (nome === 'gare_compagni') {
      const io = (tabelle.profiles || []).find((p) => p.id === utente.id)
      const squadra = new Set((tabelle.profiles || []).filter((p) => p.squadra_id && p.squadra_id === io?.squadra_id).map((p) => p.id))
      tabelle.gare_compagni = (tabelle.gare || []).filter((x) => squadra.has(x.atleta_id) && !x.da_confermare).map(({ note: _n, luogo: _l, orario: _o, ...x }) => x)
    }
    const t = (tabelle[nome] ||= [])
    if (azione === 'ups') {
      ;[].concat(valori).forEach((r) => {
        const c = t.find((x) => conflitto.every((k) => x[k] === r[k]))
        if (c) Object.assign(c, r)
        else t.push({ id: crypto.randomUUID(), ...r })
      })
      return { data: null, error: null }
    }
    if (azione === 'ins') { const lista = [].concat(valori).map((r) => ({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...r })); t.push(...lista); return { data: modo === 'lista' ? lista : structuredClone(lista[0]), error: null } }
    let righe = t.filter((r) => filtri.every((f) => f(r)))
    if (azione === 'upd') { righe.forEach((r) => Object.assign(r, valori)); return { data: righe, error: null } }
    if (azione === 'del') { tabelle[nome] = t.filter((r) => !righe.includes(r)); return { data: null, error: null } }
    if (ordine) righe = [...righe].sort((a, b) => (a[ordine[0]] > b[ordine[0]] ? 1 : -1) * (ordine[1] ? 1 : -1))
    if (limite) righe = righe.slice(0, limite)
    righe = structuredClone(righe) // come il vero Supabase: ogni lettura dà oggetti nuovi
    if (modo !== 'lista') return { data: righe[0] ?? null, error: null }
    return { data: righe, error: null, count: righe.length }
  }
  return q
}

// Funzioni del database usate dal Profilo: imitate in memoria
const RPC = {
  ...RPC_FIN,
  admin_statistiche() { return { nuovi_utenti_7gg: 0, accessi_7gg: 3, coach_in_attesa: 0, allenamenti_in_programma: 0, segnalazioni: 0 } },
  coach_da_approvare() { return [] },
  admin_crea_squadra({ p_nome, p_coach }) {
    const id = crypto.randomUUID()
    tabelle.squadre.push({ id, nome: p_nome.trim(), coach_id: p_coach, created_at: new Date().toISOString() })
    const p = tabelle.profiles.find((x) => x.id === p_coach)
    if (p) Object.assign(p, { squadra_id: id, role: p.role === 'admin' ? 'admin' : 'coach' })
    return id
  },
  aggiorna_mio_profilo({ p_nome, p_cognome, p_tempi_visibili }) {
    const p = (tabelle.profiles || []).find((r) => r.id === utente.id)
    if (p) Object.assign(p, { nome: p_nome.trim(), cognome: p_cognome?.trim() || null }, p_tempi_visibili == null ? {} : { tempi_visibili: p_tempi_visibili })
  },
  // migrazione 30
  mie_richieste() {
    return (tabelle.richieste_squadra || []).filter((r) => r.persona_id === utente.id && r.stato === 'in_attesa')
      .map((r) => ({ ...r, squadra_nome: tabelle.squadre.find((s) => s.id === r.squadra_id)?.nome, coach_nome: 'Coach Prova' }))
  },
  chiedi_di_entrare({ p_nome }) {
    const s = tabelle.squadre.find((x) => x.nome.toLowerCase() === p_nome.trim().toLowerCase())
    if (!s) return null
    ;(tabelle.richieste_squadra ||= []).push({ id: crypto.randomUUID(), squadra_id: s.id, persona_id: utente.id, tipo: 'domanda', stato: 'in_attesa', created_at: new Date().toISOString() })
    return s.nome
  },
  annulla_mia_domanda({ p_richiesta }) { tabelle.richieste_squadra = (tabelle.richieste_squadra || []).filter((r) => r.id !== p_richiesta) },
  domande_squadra() { return [] },
  // migrazione 75
  chi_mi_segue() {
    return (tabelle.genitori_figli || []).filter((r) => r.atleta_id === utente.id && r.stato !== 'rifiutato').map((r) => {
      const p = tabelle.profiles.find((x) => x.id === r.genitore_id) || {}
      return { ...r, nome: p.nome, cognome: p.cognome }
    })
  },
  genitori_della_squadra({ p_squadra }) {
    const di = (id) => tabelle.profiles.find((x) => x.id === id) || {}
    const nome = (p) => `${p.nome || ''} ${p.cognome || ''}`.trim()
    return (tabelle.genitori_figli || []).filter((r) => di(r.atleta_id).squadra_id === p_squadra && r.stato !== 'rifiutato' && r.genitore_id !== r.atleta_id)
      .map((r) => ({ id: r.id, genitore: nome(di(r.genitore_id)), atleta: nome(di(r.atleta_id)), stato: r.stato, in_squadra: di(r.genitore_id).squadra_id === p_squadra }))
  },
  silenzia_notifiche({ p_ore }) {
    const p = tabelle.profiles.find((r) => r.id === utente.id)
    const fino = p_ore == null ? null : p_ore < 0 ? '2999-12-31T00:00:00Z' : new Date(Date.now() + p_ore * 3600000).toISOString()
    if (p) p.notifiche_silenzio_fino = fino
    return fino
  },
  imposta_sesso({ p_persona, p_sesso }) { const p = tabelle.profiles.find((r) => r.id === p_persona); if (p) p.sesso = p_sesso },
  proponi_allenamento_extra({ p_data, p_metri, p_minuti, p_descrizione }) {
    const io = tabelle.profiles.find((r) => r.id === utente.id)
    const id = crypto.randomUUID()
    ;(tabelle.allenamenti_extra ||= []).push({ id, atleta_id: utente.id, squadra_id: io?.squadra_id, data: p_data, metri: p_metri, minuti: p_minuti, descrizione: p_descrizione, stato: 'in_attesa', created_at: new Date().toISOString() })
    return id
  },
  rispondi_allenamento_extra({ p_id, p_accetta }) {
    const e = (tabelle.allenamenti_extra || []).find((r) => r.id === p_id)
    if (e) e.stato = p_accetta ? 'accettato' : 'rifiutato'
  },
  admin_account_eliminati() { return [] },
  // migrazione 50: gare FIN (come crea_gare_fin, semplificata)
  pubblica_manifestazione_fin({ p_id }) {
    const m = (tabelle.manifestazioni_fin || []).find((x) => x.id === p_id)
    if (!m) return 0
    m.pubblicata = true
    return creaGareFin(m)
  },
  conferma_iscrizioni_fin({ p_manifestazione, p_societa }) {
    tabelle.iscrizioni_fin = (tabelle.iscrizioni_fin || []).filter((i) => !(i.manifestazione_id === p_manifestazione && i.atleta_id === utente.id
      && i.stato === 'da_confermare' && (p_societa == null || i.societa !== p_societa)))
    tabelle.iscrizioni_fin.forEach((i) => { if (i.manifestazione_id === p_manifestazione && i.atleta_id === utente.id) i.stato = 'confermata' })
    return creaGareFin((tabelle.manifestazioni_fin || []).find((x) => x.id === p_manifestazione), utente.id)
  },
  // migrazione 43: premi a scelta (estrazione semplificata: i primi 3 premi attivi a caso)
  proponi_premi() {
    const io = tabelle.profiles.find((r) => r.id === utente.id)
    const gia = (tabelle.premi_proposte ||= []).find((r) => r.atleta_id === utente.id)
    if (gia) return gia.opzioni
    const opzioni = (tabelle.premi_catalogo || []).filter((p) => p.squadra_id === io?.squadra_id && p.attivo)
      .sort(() => Math.random() - 0.5).slice(0, 3).map((p) => ({ id: p.id, nome: p.nome, costo: p.costo || 1000 }))
    tabelle.premi_proposte.push({ atleta_id: utente.id, squadra_id: io?.squadra_id, opzioni })
    return opzioni
  },
  scegli_premio({ p_premio }) {
    const prop = (tabelle.premi_proposte || []).find((r) => r.atleta_id === utente.id)
    const o = prop?.opzioni.find((x) => x.id === p_premio)
    const r = { id: crypto.randomUUID(), atleta_id: utente.id, squadra_id: prop.squadra_id, premio_nome: o.nome, costo: o.costo, usato: false, ottenuto_il: new Date().toISOString() }
    ;(tabelle.premi_atleta ||= []).push(r)
    tabelle.premi_proposte = tabelle.premi_proposte.filter((x) => x !== prop)
    return r
  },
  admin_elimina_squadra({ p_squadra }) { tabelle.squadre = tabelle.squadre.filter((s) => s.id !== p_squadra) },
  // migrazione 41: proprio stile
  imposta_proprio_stile({ p_persona, p_stile }) {
    const p = tabelle.profiles.find((x) => x.id === p_persona)
    if (p) p.proprio_stile = p_stile
    ;(tabelle.allenamenti || []).forEach((a) => { if (a.atleta_id === p_persona && a.stile === 'Proprio stile') a.stile = p_stile })
  },
  // migrazione 40: copia della forma dei dati veri del 25/10 (tutto a zero, poi 1 e 2 persone negli ultimi 5 minuti)
  admin_in_diretta({ p_minuti }) {
    const ora = Math.floor(Date.now() / 60000) * 60000
    const coda = [[UTENTI.coach], [UTENTI.coach], [UTENTI.coach, UTENTI.admin], [UTENTI.coach, UTENTI.admin], [UTENTI.coach, UTENTI.admin]]
    return Array.from({ length: p_minuti }, (_, i) => {
      const persone = coda[i - (p_minuti - coda.length)] || []
      return { minuto: new Date(ora - (p_minuti - 1 - i) * 60000).toISOString(), utenti: persone.length, persone }
    })
  },
  // migrazione 31: società e gruppi
  admin_salva_societa({ p_id, p_nome, p_capo }) {
    const t = (tabelle.societa ||= [])
    if (p_id) { Object.assign(t.find((s) => s.id === p_id), { nome: p_nome.trim(), capo_id: p_capo }); return p_id }
    const id = crypto.randomUUID()
    t.push({ id, nome: p_nome.trim(), capo_id: p_capo, created_at: new Date().toISOString() })
    return id
  },
  admin_elimina_societa({ p_id }) {
    tabelle.squadre.forEach((s) => { if (s.societa_id === p_id) s.societa_id = null })
    tabelle.societa = (tabelle.societa || []).filter((s) => s.id !== p_id)
  },
  admin_gruppo_societa({ p_squadra, p_societa }) { const s = tabelle.squadre.find((x) => x.id === p_squadra); if (s) s.societa_id = p_societa },
  admin_rinomina_squadra({ p_squadra, p_nome }) { const s = tabelle.squadre.find((x) => x.id === p_squadra); if (s) s.nome = p_nome.trim() },
  admin_sposta_persona({ p_persona, p_squadra }) {
    tabelle.squadre.forEach((s) => { if (s.coach_id === p_persona && s.id !== p_squadra) s.coach_id = null })
    const p = tabelle.profiles.find((x) => x.id === p_persona); if (p) p.squadra_id = p_squadra
  },
  imposta_giorni_squadra({ p_squadra, p_giorni }) {
    const t = (tabelle.impostazioni_squadra ||= [])
    const r = t.find((x) => x.squadra_id === p_squadra)
    if (r) r.giorni = p_giorni
    else t.push({ squadra_id: p_squadra, permessi: {}, giorni: p_giorni })
  },
  // ricerca e inviti (versione semplice di cerca_persone / chiedi_ingresso, migrazione 48)
  cerca_persone({ p_testo, p_squadra }) {
    const t = String(p_testo || '').trim().toLowerCase()
    return tabelle.profiles.filter((p) => ['atleta', 'genitore', 'admin'].includes(p.role)
      && `${p.nome || ''} ${p.cognome || ''}`.toLowerCase().includes(t)).slice(0, 20)
      .map((p) => ({ id: p.id, nome: p.nome, cognome: p.cognome, ruolo: p.role,
        squadra_id: p.squadra_id === p_squadra ? p.squadra_id : null,
        squadra_nome: p.squadra_id === p_squadra ? 'questa' : p.squadra_id ? "un'altra squadra" : null, richiesta_in_attesa: false }))
  },
  chiedi_ingresso() { return 'invitato' },
  togli_da_squadra({ p_persona }) { const p = tabelle.profiles.find((x) => x.id === p_persona); if (p) p.squadra_id = null },
  // migrazione 69 (i permessi veri si provano sul database)
  togli_e_cancella_attivita({ p_persona }) {
    for (const t of ['iscrizioni_fin', 'gare', 'allenamenti', 'allenamenti_extra', 'presenze', 'riscaldamenti', 'premi_proposte', 'premi_atleta', 'punti_movimenti']) {
      if (tabelle[t]) tabelle[t] = tabelle[t].filter((r) => r.atleta_id !== p_persona)
    }
    RPC.togli_da_squadra({ p_persona })
  },
  admin_cambia_ruolo({ p_persona, p_ruolo }) { const p = tabelle.profiles.find((x) => x.id === p_persona); if (p) p.role = p_ruolo },
  admin_imposta_coach({ p_squadra, p_coach }) {
    if (p_coach) {
      tabelle.squadre.forEach((s) => { if (s.coach_id === p_coach && s.id !== p_squadra) s.coach_id = null })
      const p = tabelle.profiles.find((x) => x.id === p_coach)
      if (p) Object.assign(p, { squadra_id: p_squadra, role: ['admin', 'coach'].includes(p.role) ? p.role : 'coach' })
    }
    const s = tabelle.squadre.find((x) => x.id === p_squadra); if (s) s.coach_id = p_coach
  },
}

function creaGareFin(m, atleta) {
  if (!m?.pubblicata) return 0
  let n = 0
  ;(tabelle.iscrizioni_fin || []).filter((i) => i.manifestazione_id === m.id && i.stato === 'confermata' && !i.gara_id && (!atleta || i.atleta_id === atleta))
    .forEach((i) => {
      const id = crypto.randomUUID()
      ;(tabelle.gare ||= []).push({ id, atleta_id: i.atleta_id, nome_gara: m.nome, distanza: i.distanza, stile: i.stile, data_gara: i.data, orario: i.orario,
        luogo: m.citta + (m.impianto ? ' · ' + m.impianto : ''), vasca: m.vasca, tempo_iscrizione: i.tempo_iscrizione, passaggi: [], ordine: n, note: 'FIN · ' + (i.societa || ''), tempo: null, created_at: new Date().toISOString() })
      i.gara_id = id
      n++
    })
  return n
}

// migrazione 57: chiave finta del calendario personale
RPC.mio_calendario = () => 'chiavefinta'.repeat(4)

// migrazioni 35 e 78: interruttori che sceglie il coach (i controlli veri si provano sul database)
const interruttore = (colonna) => ({ p_squadra, p_chiave, p_valore }) => {
  const l = (tabelle.impostazioni_squadra ||= [])
  let r = l.find((x) => x.squadra_id === p_squadra)
  if (!r) l.push(r = { squadra_id: p_squadra, permessi: {} })
  r[colonna] = { ...r[colonna], [p_chiave]: p_valore }
  return null
}
RPC.imposta_funzione_squadra = interruttore('permessi')
RPC.coach_imposta_interruttore = interruttore('permessi_coach')

// migrazione 86: "Com'è andata?" (i controlli veri si provano sul database: verifiche/copia-locale/benessere.mjs)
RPC.stato_benessere = ({ p_atleta }) => {
  const p = tabelle.profiles.find((x) => x.id === p_atleta) || {}
  const i = (tabelle.impostazioni_squadra || []).find((x) => x.squadra_id === p.squadra_id)
  const limite = new Date()
  limite.setFullYear(limite.getFullYear() - 14)
  return {
    acceso: i?.permessi?.a_benessere === true && i?.permessi_coach?.a_benessere !== false,
    sotto14: p.data_nascita ? p.data_nascita > limite.toISOString().slice(0, 10) : null,
    consenso: (tabelle.benessere_consensi || []).find((x) => x.atleta_id === p_atleta)?.dato_il || null,
    genitori: (tabelle.genitori_figli || []).filter((x) => x.atleta_id === p_atleta && x.stato === 'approvato').length,
  }
}
RPC.consenso_benessere = ({ p_atleta, p_si }) => {
  tabelle.benessere_consensi = (tabelle.benessere_consensi || []).filter((x) => x.atleta_id !== p_atleta)
  if (p_si) tabelle.benessere_consensi.push({ atleta_id: p_atleta, dato_il: new Date().toISOString() })
  else tabelle.benessere = (tabelle.benessere || []).filter((x) => x.atleta_id !== p_atleta)
}

// migrazione 87: informativa privacy (per rivedere la richiesta: localStorage.removeItem('swimline4:privacyAccettata') e ricarica)
RPC.stato_privacy = () => ({ versione: null, chiedi: true })

// per le prove: le tabelle si leggono dalla console con __fintoDb
globalThis.__fintoDb = tabelle

let fattori = []
export const supabase = {
  from: query,
  rpc: async (nome, args) => ({ data: RPC[nome]?.(args) ?? null, error: null }),
  functions: { invoke: async () => ({ data: { publicKey: null }, error: { message: 'finto-db: niente funzioni' } }) },
  auth: {
    // mock-utente = 'nessuno': nessuno è entrato (per vedere la schermata d'ingresso)
    getSession: async () => ({ data: { session: chi === 'nessuno' ? null : { user: utente } } }),
    getUser: async () => ({ data: { user: utente } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: async () => ({ error: null }),
    updateUser: async () => ({ data: { user: utente }, error: null }),
    // codice dal telefono: quello giusto è 123456
    mfa: {
      listFactors: async () => ({ data: { all: fattori, totp: fattori.filter((f) => f.status === 'verified') }, error: null }),
      enroll: async ({ friendlyName }) => {
        fattori.push({ id: 'f' + fattori.length, status: 'unverified', factor_type: 'totp', friendly_name: friendlyName })
        return { data: { id: fattori.at(-1).id, totp: { uri: 'otpauth://totp/SwimLine4:prova?secret=PROVAPROVAPROVA&issuer=SwimLine4', secret: 'PROVAPROVAPROVA' } }, error: null }
      },
      challengeAndVerify: async ({ factorId, code }) => {
        if (code !== '123456') return { data: null, error: { code: 'mfa_verification_failed' } }
        fattori.find((f) => f.id === factorId).status = 'verified'
        return { data: {}, error: null }
      },
      unenroll: async ({ factorId }) => { fattori = fattori.filter((f) => f.id !== factorId); return { data: {}, error: null } },
    },
    // registrazione e codici dell'email: il codice giusto è 123456
    signUp: async () => ({ data: { user: utente, session: null }, error: null }),
    signInWithPassword: async ({ email } = {}) => (String(email).startsWith('nonconfermato')
      ? { data: {}, error: { code: 'email_not_confirmed', message: 'Email not confirmed' } }
      : { data: { session: { user: utente } }, error: null }),
    resetPasswordForEmail: async () => ({ data: {}, error: null }),
    resend: async () => ({ data: {}, error: null }),
    verifyOtp: async ({ token }) => (token === '123456'
      ? { data: { session: { user: utente } }, error: null }
      : { data: {}, error: { code: 'otp_expired', message: 'Token has expired or is invalid' } }),
  },
  storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }), upload: async () => ({ error: null }) }) },
  channel: () => ({ on() { return this }, subscribe() { return this } }),
  removeChannel() {},
}
