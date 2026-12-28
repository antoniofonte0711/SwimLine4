// SwimLine4 — apre il pagamento di un piano: lo crea il server, con la chiave limitata di Stripe (migrazione 102).
//
// POST { piano: 'base' | 'intermedio', accetto: true, prova? } -> { url } pagina di pagamento di Stripe
// POST { disdici: 'cs_...' } di chi ha comprato -> { fatto: true } non si rinnova più
// POST { verifica: true, accetto: true, prova? } solo admin -> { url } pagamento di 0,50 €
//
// Il piano NON si attiva qui: lo attiva l'avviso firmato di Stripe alla funzione "pagamenti".
// Segreti: STRIPE_CHIAVE (rk_live_...) e STRIPE_CHIAVE_PROVA (rk_test_...), chiavi limitate con due soli permessi
// di scrittura: Checkout Sessions e Subscriptions. I rimborsi li fa l'admin da Stripe.
// Pubblicare senza verifica JWT: compra anche chi non ha ancora un account.
import { createClient } from 'npm:@supabase/supabase-js@2.117.2'
import { chiaveGiusta, corpoCheckout, SITO, spegniRinnovo, stripe } from './checkout.js'

const CORS = {
  'Access-Control-Allow-Origin': SITO,
  'Access-Control-Allow-Headers': 'content-type, authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const rispondi = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const URL_DB = Deno.env.get('SUPABASE_URL')!
const db = createClient(URL_DB, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const chiave = (prova: boolean) => chiaveGiusta(Deno.env.get(prova ? 'STRIPE_CHIAVE_PROVA' : 'STRIPE_CHIAVE'), prova)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return rispondi({ errore: 'metodo' }, 405)
  try {
    const d = await req.json().catch(() => null)
    if (!d || typeof d !== 'object') return rispondi({ errore: 'dati' }, 400)

    const chi = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim()
    const { data: posso, error: freno } = await db.rpc('posso_comprare', { p_chi: chi })
    if (freno) throw new Error(`freno ${freno.message}`)
    if (posso !== true) return rispondi({ errore: 'troppe' }, 429)

    // chi è dentro l'app si riconosce dal suo accesso, controllato qui: l'id non arriva mai dal corpo della richiesta
    const accesso = (req.headers.get('authorization') || '').replace(/^Bearer /i, '')
    const utente = accesso ? (await db.auth.getUser(accesso)).data.user : null

    if (d.disdici) {
      if (!utente) return rispondi({ errore: 'accesso' }, 401)
      const { data: a, error } = await db.from('acquisti').select('sessione, abbonamento, prova, rinnovo_spento_il')
        .eq('sessione', String(d.disdici)).eq('persona_id', utente.id).eq('tipo', 'piano').eq('attivo', true).maybeSingle()
      if (error) throw new Error(error.message)
      if (!a || !/^sub_\w+$/.test(a.abbonamento || '')) return rispondi({ errore: 'non_trovato' }, 404)
      if (!a.rinnovo_spento_il) {
        await spegniRinnovo(chiave(a.prova), a.abbonamento)
        const { error: e } = await db.from('acquisti').update({ rinnovo_spento_il: new Date().toISOString() }).eq('sessione', a.sessione)
        if (e) throw new Error(e.message)
      }
      return rispondi({ fatto: true })
    }

    if (d.accetto !== true) return rispondi({ errore: 'condizioni' }, 400)
    const verifica = d.verifica === true, prova = d.prova === true
    if (verifica) {
      const suo = createClient(URL_DB, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: `Bearer ${accesso}` } } })
      if (!utente || (await suo.rpc('is_admin')).data !== true) return rispondi({ errore: 'accesso' }, 403)
    } else if (utente && !prova) {
      // lo stesso piano due volte sarebbe un doppio addebito
      const { data: gia, error } = await db.from('acquisti').select('sessione').eq('persona_id', utente.id).eq('tipo', 'piano')
        .eq('piano', String(d.piano)).eq('attivo', true).eq('prova', false).limit(1)
      if (error) throw new Error(error.message)
      if (gia.length) return rispondi({ errore: 'gia_attivo' }, 409)
    }

    const corpo = corpoCheckout({ piano: d.piano, verifica, utente })
    if (!corpo) return rispondi({ errore: 'dati' }, 400)
    const k = chiave(prova)
    if (!k) return rispondi({ errore: 'non_disponibile' }, 503)
    const sessione = await stripe(k, 'POST', 'checkout/sessions', corpo)
    return rispondi({ url: sessione.url })
  } catch (e) {
    console.error('compra', (e as Error).message)
    return rispondi({ errore: 'non_disponibile' }, 502)
  }
})
