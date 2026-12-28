// Edge Function "risultati-uisp": nei giorni di gara UISP (tabella gare_squadra) legge i tempi ufficiali da
// gestionalenuoto.uisp.it e li mette agli atleti della squadra. La chiama il database ogni 30 minuti
// (chiama_risultati_uisp, migrazione 76), il giorno della gara e i due dopo.
// POST { interno }                  -> cerca e scrive
// POST { interno, soloProva: true } -> cerca e dice cosa scriverebbe, senza scrivere
//   con anche { prova: { squadra_id, data, regione, societa } } prova un giorno qualsiasi (mai in scrittura)
// Pubblicata con verify_jwt = false: il database la chiama senza utente; controlla da sé la chiave interna.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { cercaGiornata, decidi, lettore } from './uisp.js'

const risposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } })

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const giorno = (indietro: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date(Date.now() - indietro * 86400000))

Deno.serve(async (req) => {
  if (req.method !== 'POST') return risposta({ errore: 'Metodo non valido' }, 405)
  const corpo = (await req.json().catch(() => null)) || {}
  const { data: s } = await admin.from('segreti').select('valore').eq('chiave', 'chiave_interna').maybeSingle()
  if (!s?.valore || s.valore !== corpo.interno) return risposta({ errore: 'Non autorizzato' }, 403)

  const p = corpo.soloProva ? corpo.prova : null
  const { data: giornate, error } = p
    ? { data: [{ squadra_id: p.squadra_id, data: p.data, nome: 'prova', luogo: null, squadra: { regione: p.regione, societa_uisp: p.societa } }], error: null }
    : await admin.from('gare_squadra')
      .select('squadra_id, data, nome, luogo, squadra:squadre!inner(regione, societa_uisp)')
      .eq('ente', 'UISP').gte('data', giorno(2)).lte('data', giorno(0))
      .not('squadra.societa_uisp', 'is', null)
  if (error) return risposta({ errore: error.message }, 500)

  // le squadre con un piano che non comprende i risultati automatici (migrazione 102)
  const { data: senza, error: eS } = await admin.from('impostazioni_squadra').select('squadra_id').eq('permessi->>p_risultati', 'false')
  if (eS) return risposta({ errore: eS.message }, 500)
  const escluse = new Set((senza || []).map((x) => x.squadra_id))

  const leggi = lettore()
  const esiti = []
  // deno-lint-ignore no-explicit-any
  for (const g of (giornate || []) as any[]) {
    if (escluse.has(g.squadra_id)) continue
    // gli atleti di tutti i gruppi della stessa società: chi ha un account in un altro gruppo non è "fuori dall'app"
    // due richieste separate: tra profiles e squadre ci sono due collegamenti, uno solo non basterebbe a dire quale
    const { data: gruppi, error: e0 } = await admin.from('squadre').select('id').eq('societa_uisp', g.squadra.societa_uisp)
    if (e0) return risposta({ errore: e0.message }, 500)
    const { data: atleti, error: e1 } = await admin.from('profiles')
      .select('id, nome, cognome').in('squadra_id', (gruppi || []).map((x) => x.id).filter((id) => !escluse.has(id)))
      .in('role', ['atleta', 'admin']).is('eliminato_il', null)
    if (e1) return risposta({ errore: e1.message }, 500)
    const { data: esistenti, error: e2 } = await admin.from('gare')
      .select('id, atleta_id, distanza, stile, tempo, piazzamento')
      .eq('data_gara', g.data).in('atleta_id', (atleti || []).map((a) => a.id))
    if (e2) return risposta({ errore: e2.message }, 500)

    const sito = await cercaGiornata({
      data: g.data, societa: [g.squadra.societa_uisp], regione: g.squadra.regione,
      citta: g.luogo ? [g.luogo.split(/[·,(-]/)[0]] : [],
    }, leggi)
    const piano = decidi({
      righe: sito.righe, esistenti: esistenti || [], giornata: g,
      atleti: (atleti || []).map((a) => ({ ...a, societa: g.squadra.societa_uisp })),
    })
    const errori = [...sito.errori]
    let scritte = 0
    if (!corpo.soloProva) {
      // una alla volta: se una gara non entra (es. inserita nel frattempo), le altre entrano lo stesso
      for (const x of piano.inserire) {
        const { error: e } = await admin.from('gare').insert(x)
        if (e) errori.push(e.message)
        else scritte++
      }
      for (const x of piano.aggiornare) {
        const q = admin.from('gare').update(x.cambi).eq('id', x.id)
        const { data, error: e } = await (x.tempoPrima ? q.eq('tempo', x.tempoPrima) : q.is('tempo', null)).select('id')
        if (e) errori.push(e.message)
        else scritte += data?.length || 0
      }
      // chi non ha un account: elenco che vede solo il coach
      if (piano.fuoriApp.length) {
        const { error: e } = await admin.from('tempi_uisp').upsert(
          piano.fuoriApp.map((x) => ({ ...x, squadra_id: g.squadra_id, data: g.data, manifestazione: g.nome })),
          { onConflict: 'squadra_id,data,atleta,distanza,stile' })
        if (e) errori.push(e.message)
      }
      // lo legge il guardiano del database; niente nomi qui: la tabella è leggibile dagli utenti
      const chiave = `uisp:${g.data}`
      const { data: prima } = await admin.from('controlli_fin').select('esito').eq('chiave', chiave).maybeSingle()
      const trovate = sito.righe.length > 0 || String(prima?.esito || '').includes('"trovate":true')
      await admin.from('controlli_fin').upsert({
        chiave, ultimo: new Date().toISOString(),
        esito: JSON.stringify({ trovate, righe: sito.righe.length, scritte, errori: errori.length }),
      })
    }
    esiti.push({ data: g.data, righe: sito.righe.length, scritte, errori, ...(corpo.soloProva ? piano : {}) })
  }
  return risposta({ esiti })
})
