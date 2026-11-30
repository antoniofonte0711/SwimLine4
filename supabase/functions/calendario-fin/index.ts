// Edge Function "calendario-fin": le gare FIN arrivano da sole.
// - una volta al giorno legge il calendario della FIN Lombardia (Planning online) e lo salva in eventi_fin
// - per le gare a cui la squadra ha detto "partecipiamo", quando la FIN pubblica i programmi trova gli atleti
//   e crea la gara FIN nella piscina giusta (già pubblicata: gli atleti la vedono), poi avvisa il coach
// La chiama il database ogni ora (pg_cron, chiama_calendario_fin, migrazione 58) solo quando serve.
// POST { interno }                  -> fa il lavoro
// POST { interno, soloProva: true } -> legge tutto e dice cosa farebbe, senza scrivere niente
// POST { interno, forza: true }     -> rilegge il calendario anche se l'ha già letto oggi
// POST { interno, provaPdf: url }   -> legge un PDF FIN e dice quanti pezzi di testo trova (prova)
// Pubblicata con verify_jwt = false: il database la chiama senza utente; controlla da sé la chiave interna.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import * as pdfjs from 'npm:pdfjs-dist@4.10.38/legacy/build/pdf.mjs'
import * as pdfWorker from 'npm:pdfjs-dist@4.10.38/legacy/build/pdf.worker.mjs'
import { aggiornaCalendario, caricaProgrammi } from './lavoro.js'

// deno-lint-ignore no-explicit-any
;(globalThis as any).pdfjsWorker = pdfWorker
const UA = 'SwimLine (app di squadra)'
const MAX_BYTE = 15 * 1024 * 1024
const SITI = ['portale.federnuoto.lombardia.it', 'www.federnuoto.lombardia.it', 'federnuoto.lombardia.it', 'www.finlombardia.net', 'finlombardia.net']

const risposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const oggi = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date())

// solo i siti della FIN Lombardia, solo https
function controlla(url: string) {
  const u = new URL(url)
  if (u.protocol !== 'https:' || !SITI.includes(u.hostname)) throw new Error('Indirizzo non FIN: ' + u.hostname)
  return u.href
}
const rete = {
  async testo(url: string, cookie?: string) {
    const r = await fetch(controlla(url), { headers: { 'User-Agent': UA, ...(cookie ? { Cookie: cookie } : {}) }, signal: AbortSignal.timeout(25000) })
    if (!r.ok) throw new Error(`La FIN ha risposto ${r.status}`)
    return { testo: await r.text(), cookie: r.headers.get('set-cookie')?.split(';')[0] || cookie }
  },
  async byte(url: string) {
    const r = await fetch(controlla(url), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) })
    if (!r.ok) throw new Error(`La FIN ha risposto ${r.status}`)
    const b = await r.arrayBuffer()
    if (b.byteLength > MAX_BYTE) throw new Error('Documento troppo grande')
    return b
  },
}

async function pdf(byte: ArrayBuffer) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(byte), disableFontFace: true, isEvalSupported: false, useSystemFonts: false, verbosity: 0 }).promise
  const pezzi = []
  for (let n = 1; n <= doc.numPages; n++) {
    const pagina = await doc.getPage(n)
    const { items } = await pagina.getTextContent()
    // deno-lint-ignore no-explicit-any
    for (const it of items as any[]) {
      if (it.str && it.str.trim()) pezzi.push({ str: it.str, x: Math.round(it.transform[4] * 10) / 10, y: Math.round(it.transform[5] * 10) / 10, pagina: n })
    }
    pagina.cleanup()
  }
  await doc.destroy()
  return pezzi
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
    if (base.length) errore((await admin.from('eventi_fin').upsert(base, { onConflict: 'fonte' })).error)
    if (completi.length) errore((await admin.from('eventi_fin').upsert(completi, { onConflict: 'fonte' })).error)
  },
  async partecipazioniInAttesa() {
    const { data, error } = await admin.from('partecipazioni_fin').select('squadra_id, gruppo, stato, programmi_visti')
      .eq('partecipa', true).or('stato.is.null,stato.neq.caricata')
    errore(error)
    return data || []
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
  const corpo = await req.json().catch(() => ({}))
  const { data: s } = await admin.from('segreti').select('valore').eq('chiave', 'chiave_interna').maybeSingle()
  if (!s?.valore || s.valore !== corpo.interno) return risposta({ errore: 'Non autorizzato' }, 403)
  const soloProva = !!corpo.soloProva
  const esito: Record<string, unknown> = {}
  // prova della lettura di un PDF FIN sul server (non scrive niente): { interno, provaPdf: url }
  if (corpo.provaPdf) {
    try {
      const pezzi = await pdf(await rete.byte(String(corpo.provaPdf)))
      return risposta({ pezzi: pezzi.length })
    } catch (e) { return risposta({ errore: (e as Error).message }, 500) }
  }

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
    esito.programmi = await caricaProgrammi({ rete, pdf, db, oggi: oggi(), soloProva })
    if (!soloProva) await segna('programmi', esito.programmi)
  } catch (e) {
    esito.programmi = { errore: (e as Error).message }
  }
  return risposta(esito)
})
