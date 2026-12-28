// Edge Function "risultati": mette da sola i tempi ufficiali delle gare presi da nuoto.ficr.it,
// con passaggi, posto in batteria e posto in classifica; prima della gara anche serie e corsia. La chiama il database ogni 30 minuti (pg_cron,
// chiama_risultati, migrazione 56) solo se ci sono gare degli ultimi 7 giorni ancora senza piazzamento.
// POST { interno }                  -> cerca e scrive
// POST { interno, soloProva: true } -> cerca e dice cosa scriverebbe, senza scrivere
// Pubblicata con verify_jwt = false: il database la chiama senza utente; controlla da sé la chiave interna.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { cercaRisultati } from './ficr.js'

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

  // le squadre con un piano che non comprende i risultati automatici (migrazione 102). Se la lettura non riesce si riprova fra 30 minuti
  const { data: senza, error: e0 } = await admin.from('impostazioni_squadra').select('squadra_id').eq('permessi->>p_risultati', 'false')
  if (e0) return risposta({ errore: e0.message }, 500)
  const escluse = new Set((senza || []).map((x) => x.squadra_id))

  // a pagine e in ordine, solo chi è in una squadra, al massimo 40 gare a persona:
  // chi scrive centinaia di gare inventate non toglie il posto a quelle vere degli altri
  // deno-lint-ignore no-explicit-any
  const daCercare: any[] = []
  const quante: Record<string, number> = {}
  for (let da = 0; da < 20000; da += 1000) {
    const { data: gare, error } = await admin.from('gare')
      .select('id, atleta_id, data_gara, distanza, stile, luogo, tempo, passaggi, partenza, atleta:profiles!gare_atleta_id_fkey!inner(nome, cognome, data_nascita, eliminato_il, squadra_id)')
      .is('piazzamento', null).gte('data_gara', giorno(7)).lte('data_gara', giorno(0))
      .not('atleta.squadra_id', 'is', null).is('atleta.eliminato_il', null)
      .order('data_gara', { ascending: false }).order('id').range(da, da + 999)
    if (error) return risposta({ errore: error.message }, 500)
    // deno-lint-ignore no-explicit-any
    for (const g of (gare || []) as any[]) {
      if (escluse.has(g.atleta.squadra_id)) continue
      quante[g.atleta_id] = (quante[g.atleta_id] || 0) + 1
      if (quante[g.atleta_id] <= 40) daCercare.push(g)
    }
    if ((gare || []).length < 1000) break
  }
  const esito = await cercaRisultati(daCercare)
  if (corpo.soloProva) return risposta(esito)

  let scritte = 0
  for (const x of esito.scrivere) {
    // si scrive solo se nel frattempo nessuno ha cambiato il tempo
    const q = admin.from('gare').update(x.cambi).eq('id', x.id)
    const { data, error: e } = await (x.tempoPrima ? q.eq('tempo', x.tempoPrima) : q.is('tempo', null)).select('id')
    if (e) esito.errori.push(e.message)
    else scritte += data?.length || 0
  }
  return risposta({ cercate: daCercare.length, scritte, saltate: esito.saltate.length, errori: esito.errori })
})
