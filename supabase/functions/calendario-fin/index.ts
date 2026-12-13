// Edge Function "calendario-fin": le gare FIN arrivano da sole.
// - una volta al giorno legge il calendario della FIN Lombardia (Planning online) e lo salva in eventi_fin
// - per le gare a cui la squadra ha detto "partecipiamo", quando la FIN pubblica i programmi trova gli atleti
//   e crea la gara FIN nella piscina giusta (già pubblicata: gli atleti la vedono), poi avvisa il coach
// La chiama il database ogni ora (pg_cron, chiama_calendario_fin, migrazione 58) solo quando serve.
// POST { interno }                  -> fa il lavoro
// POST { interno, soloProva: true } -> legge tutto e dice cosa farebbe, senza scrivere niente
// POST { interno, forza: true }     -> rilegge il calendario anche se l'ha già letto oggi
// Pubblicata con verify_jwt = false: il database la chiama senza utente; controlla da sé la chiave interna.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { aggiornaCalendario, caricaProgrammi } from './lavoro.js'
import { ricontrolla } from './ricontrollo.js'
import { nomeDaComunicato, titoloIntero } from './planning.js'

const UA = 'SwimLine (app di squadra)'
const LETTORE = 'https://swimline4.swimline.workers.dev/api/fin' // il server del sito legge i PDF
const SITI = ['portale.federnuoto.lombardia.it', 'www.federnuoto.lombardia.it', 'federnuoto.lombardia.it', 'www.finlombardia.net', 'finlombardia.net']

const risposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
let chiaveInterna = ''
const oggi = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date())

// solo i siti della FIN Lombardia, solo https
function controlla(url: string) {
  const u = new URL(url)
  if (u.protocol !== 'https:' || !SITI.includes(u.hostname)) throw new Error('Indirizzo non FIN: ' + u.hostname)
  return u.href
}
const MAX_PAGINA = 5 * 1024 * 1024
async function leggiTesto(r: Response) {
  const lettore = r.body?.getReader()
  if (!lettore) return ''
  const pezzi = new TextDecoder()
  let testo = '', byte = 0
  for (;;) {
    const { done, value } = await lettore.read()
    if (done) return testo + pezzi.decode()
    byte += value.byteLength
    if (byte > MAX_PAGINA) { await lettore.cancel(); throw new Error('Pagina FIN troppo grande') }
    testo += pezzi.decode(value, { stream: true })
  }
}
const rete = {
  async testo(url: string, cookie?: string) {
    // i rinvii si seguono a mano: anche l'indirizzo nuovo dev'essere della FIN
    let r: Response, dove = controlla(url)
    for (let salti = 0; ; salti++) {
      r = await fetch(dove, { redirect: 'manual', headers: { 'User-Agent': UA, ...(cookie ? { Cookie: cookie } : {}) }, signal: AbortSignal.timeout(25000) })
      const nuovo = r.status >= 300 && r.status < 400 && r.headers.get('location')
      if (!nuovo) break
      if (salti >= 3) throw new Error('Troppi rinvii dal sito FIN')
      cookie = r.headers.get('set-cookie')?.split(';')[0] || cookie
      dove = controlla(new URL(nuovo, dove).href)
    }
    if (!r.ok) throw new Error(`La FIN ha risposto ${r.status}`)
    return { testo: await leggiTesto(r), cookie: r.headers.get('set-cookie')?.split(';')[0] || cookie }
  },
  // il documento FIN già letto, dal server del sito (si fa riconoscere con la chiave interna)
  async documento(url: string, tipo: 'linee' | 'programma') {
    const q = new URLSearchParams({ azione: 'documento', tipo, url: controlla(url) })
    const r = await fetch(`${LETTORE}?${q}`, { headers: { 'x-chiave': chiaveInterna }, signal: AbortSignal.timeout(55000) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok || !j.dati) throw new Error(j.errore || `Lettura non riuscita (${r.status})`)
    return j.dati
  },
}


const errore = (e: { message?: string } | null) => { if (e) throw new Error(e.message) }
const db = {
  async eventiSalvati() {
    const { data, error } = await admin.from('eventi_fin').select('fonte, dettaglio_letto').like('fonte', 'lombardia:%').gte('data', oggi())
    errore(error)
    return data || []
  },
  // deno-lint-ignore no-explicit-any
  async salvaEventi(base: any[], completi: any[]) {
    // due gruppi: chi non ha il dettaglio non deve cancellare vasca e città già salvate
    // una riga che la banca dati rifiuta non ferma le altre: se il blocco non passa si va una per una
    for (const righe of [base, completi]) {
      if (!righe.length) continue
      const { error } = await admin.from('eventi_fin').upsert(righe, { onConflict: 'fonte' })
      if (!error) continue
      let salvate = 0
      for (const riga of righe) if (!(await admin.from('eventi_fin').upsert(riga, { onConflict: 'fonte' })).error) salvate += 1
      if (!salvate) errore(error)
    }
  },
  async partecipazioniInAttesa() {
    const { data, error } = await admin.from('partecipazioni_fin').select('squadra_id, gruppo, stato, programmi_visti')
      .eq('partecipa', true).or('stato.is.null,stato.neq.caricata')
    errore(error)
    return data || []
  },
  async partecipazioniCaricate() {
    const { data, error } = await admin.from('partecipazioni_fin').select('squadra_id, gruppo, stato, ricontrollato_il, ricontrollo_avviso')
      .eq('partecipa', true).eq('stato', 'caricata')
    errore(error)
    return data || []
  },
  async manifestazioniDi(squadra: string, gruppo: string) {
    const { data: m, error } = await admin.from('manifestazioni_fin').select('id, citta').eq('squadra_id', squadra).eq('gruppo', gruppo)
    errore(error)
    if (!m?.length) return []
    const { data: i, error: e2 } = await admin.from('iscrizioni_fin')
      .select('id, manifestazione_id, atleta_id, nome_fin, societa, distanza, stile, stato, data, orario, tempo_iscrizione, gara_id')
      .in('manifestazione_id', m.map((x) => x.id))
    errore(e2)
    return m.map((x) => ({ ...x, iscrizioni: (i || []).filter((r) => r.manifestazione_id === x.id) }))
  },
  // la gara FIN della squadra in quella piscina (se non c'è nasce, già pubblicata)
  // deno-lint-ignore no-explicit-any
  async manifestazioneIn(a: any, c: any, man: any, nome: string, com: any) {
    const { data, error } = await admin.from('manifestazioni_fin').select('id, nome, citta, impianto, vasca')
      .eq('squadra_id', a.squadra_id).eq('gruppo', a.gruppo)
    errore(error)
    // deno-lint-ignore no-explicit-any
    const gia = (data || []).find((x: any) => x.citta.toLowerCase() === c.citta.toLowerCase())
    if (gia) return gia
    // deno-lint-ignore no-explicit-any
    const ev = man.eventi.find((e: any) => e.citta && e.citta.toLowerCase() === c.citta.toLowerCase())
    const { data: nuova, error: e2 } = await admin.from('manifestazioni_fin').insert({
      squadra_id: a.squadra_id, nome: data?.[0]?.nome || nomeDaComunicato(nome), citta: c.citta, impianto: c.impianto || ev?.impianto || null,
      vasca: ev?.vasca || 25, documento_url: com.documento?.url || null, programma_url: c.url, gruppo: a.gruppo, pubblicata: true,
    }).select('id, nome, citta, impianto, vasca').single()
    errore(e2)
    return nuova
  },
  // cambiamento di un'iscrizione: si aggiorna anche la gara dell'atleta, ma mai una che ha già il tempo
  // deno-lint-ignore no-explicit-any
  async aggiornaIscrizione(a: any, s: any, n: any, cambi: any, man: any, com: any) {
    const m = await db.manifestazioneIn(a, n._c, man, titoloIntero(com), com)
    if (s.gara_id) {
      const gara: Record<string, unknown> = { luogo: m.citta + (m.impianto ? ' · ' + m.impianto : ''), vasca: m.vasca }
      if (cambi.data) gara.data_gara = cambi.data
      if (cambi.orario) gara.orario = cambi.orario
      if (cambi.tempo_iscrizione) gara.tempo_iscrizione = cambi.tempo_iscrizione
      errore((await admin.from('gare').update(gara).eq('id', s.gara_id).is('tempo', null)).error)
    }
    errore((await admin.from('iscrizioni_fin').update({ ...cambi, manifestazione_id: m.id }).eq('id', s.id)).error)
  },
  // deno-lint-ignore no-explicit-any
  async aggiungiIscrizione(a: any, n: any, man: any, nome: string, com: any) {
    const m = await db.manifestazioneIn(a, n._c, man, nome, com)
    const { citta: _citta, _c, ...riga } = n
    errore((await admin.from('iscrizioni_fin').insert({ ...riga, manifestazione_id: m.id })).error)
    errore((await admin.rpc('crea_gare_fin', { p_manifestazione: m.id })).error)
  },
  async eventiDeiGruppi(gruppi: string[]) {
    const { data, error } = await admin.from('eventi_fin').select('*').in('gruppo', gruppi)
    errore(error)
    return data || []
  },
  async atletiSquadra(squadra: string) {
    const { data, error } = await admin.from('profiles').select('id, nome, cognome, sesso')
      .in('role', ['atleta', 'admin']).eq('squadra_id', squadra).is('eliminato_il', null)
    errore(error)
    return data || []
  },
  async gareEsistenti(ids: string[]) {
    const [{ data: a }, { data: b }] = await Promise.all([
      admin.from('iscrizioni_fin').select('atleta_id, data, distanza, stile').in('atleta_id', ids),
      admin.from('gare').select('atleta_id, data_gara, distanza, stile').in('atleta_id', ids),
    ])
    // deno-lint-ignore no-explicit-any
    return [...(a || []), ...(b || []).map((g: any) => ({ ...g, data: g.data_gara }))]
  },
  // deno-lint-ignore no-explicit-any
  async creaManifestazione(m: any, iscrizioni: any[]) {
    const { data: man, error } = await admin.from('manifestazioni_fin').insert({ ...m, pubblicata: false }).select('id').single()
    errore(error)
    const { error: e2 } = await admin.from('iscrizioni_fin').insert(iscrizioni.map((r) => ({ ...r, manifestazione_id: man.id })))
    if (e2) { await admin.from('manifestazioni_fin').delete().eq('id', man.id); throw new Error(e2.message) }
    errore((await admin.from('manifestazioni_fin').update({ pubblicata: true }).eq('id', man.id)).error)
    errore((await admin.rpc('crea_gare_fin', { p_manifestazione: man.id })).error)
    return man.id
  },
  async avvisaAdmin(n: { titolo: string, testo: string, chiave: string }) {
    const { data } = await admin.from('profiles').select('id').eq('role', 'admin').is('eliminato_il', null)
    for (const a of data || []) {
      await admin.rpc('crea_notifica', { p_dest: a.id, p_tipo: 'gare_fin', p_titolo: n.titolo, p_testo: n.testo, p_link: '/gare', p_chiave: n.chiave })
    }
  },
  // deno-lint-ignore no-explicit-any
  async aggiornaPartecipazione(a: any, cambi: any) {
    errore((await admin.from('partecipazioni_fin').update(cambi).eq('squadra_id', a.squadra_id).eq('gruppo', a.gruppo)).error)
  },
  async avvisaCoach(squadra: string, n: { titolo: string, testo: string, chiave: string }) {
    const { data } = await admin.rpc('coach_della_squadra', { p_squadra: squadra })
    // deno-lint-ignore no-explicit-any
    const coach = (data || []).map((r: any) => (typeof r === 'string' ? r : r.coach_della_squadra || r.id)).filter(Boolean)
    // crea_notifica: rispetta l'interruttore delle notifiche e manda anche la push al telefono
    for (const id of coach) {
      await admin.rpc('crea_notifica', { p_dest: id, p_tipo: 'gare_fin', p_titolo: n.titolo, p_testo: n.testo, p_link: '/gare', p_chiave: n.chiave })
    }
  },
}

async function segna(chiave: string, esito: unknown) {
  await admin.from('controlli_fin').upsert({ chiave, ultimo: new Date().toISOString(), esito: JSON.stringify(esito).slice(0, 2000) })
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return risposta({ errore: 'Metodo non valido' }, 405)
  const corpo = (await req.json().catch(() => null)) || {}
  const { data: s } = await admin.from('segreti').select('valore').eq('chiave', 'chiave_interna').maybeSingle()
  if (!s?.valore || s.valore !== corpo.interno) return risposta({ errore: 'Non autorizzato' }, 403)
  chiaveInterna = s.valore
  const soloProva = !!corpo.soloProva
  const esito: Record<string, unknown> = {}
  // 1. calendario: se non letto nelle ultime 20 ore (o se restano dettagli da leggere)
  const { data: c } = await admin.from('controlli_fin').select('ultimo, esito').eq('chiave', 'planning').maybeSingle()
  const vecchio = !c?.ultimo || Date.now() - Date.parse(c.ultimo) > 20 * 3600000 || /"mancanoDettagli":true/.test(c?.esito || '')
  if (vecchio || corpo.forza) {
    try {
      // in prova si legge tutto ma non si salva
      esito.calendario = await aggiornaCalendario({ rete, db: soloProva ? { ...db, salvaEventi: async () => {} } : db, oggi: oggi() })
      if (!soloProva) await segna('planning', esito.calendario)
    } catch (e) {
      esito.calendario = { errore: (e as Error).message }
      if (!soloProva) await segna('planning_errore', esito.calendario)
    }
  }
  // 2. programmi delle gare a cui le squadre partecipano
  try {
    esito.programmi = await caricaProgrammi({ rete, db, oggi: oggi(), soloProva })
    if (!soloProva) await segna('programmi', esito.programmi)
  } catch (e) {
    esito.programmi = { errore: (e as Error).message }
  }
  // 3. il giorno prima di una giornata di gara si rileggono i programmi
  try {
    esito.ricontrollo = await ricontrolla({ rete, db, oggi: oggi(), soloProva })
    if (!soloProva) await segna('ricontrollo', esito.ricontrollo)
  } catch (e) {
    esito.ricontrollo = { errore: (e as Error).message }
  }
  return risposta(esito)
})
