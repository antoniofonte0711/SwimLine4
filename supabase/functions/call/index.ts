// SwimLine4 — "Prenota la tua call", collegata al calendario Apple (iCloud) di Antonio.
//
// GET  -> { chiusi: ["AAAA-MM-GG|ora"] }  gli orari già impegnati in calendario (nessun dettaglio degli eventi)
// POST { giorno, ora, nome, email, squadra, telefono?, piano? } -> scrive la call in calendario e invita il coach
//
// Consulenza pagata (consulenza.js):
// POST { scelta, slot: [{ giorno, ora }], nome, email, squadra, telefono? } -> { prenotazione }: orari tenuti 30 minuti
// POST { conferma, ore, prova } solo dalla funzione "pagamenti" (chiave di servizio) -> le call con l'invito
// GET ?pren=... -> { confermata, quando }
//
// Non serve un database: il calendario è l'unico registro. Una call cancellata dal calendario libera l'orario.
// Serve la migrazione 100 (posso_prenotare_call): limite di richieste per indirizzo e per orario.
// Un pagamento di prova non prenota una call vera, salvo il segreto CONSULENZA_DI_PROVA = "si".
// Segreti: ICLOUD_EMAIL, ICLOUD_PASSWORD (password specifica per le app). Facoltativo: LINK_CALL (link della videochiamata).
// Pubblicare senza verifica JWT: la chiama chi non ha ancora un account.
import { createClient } from 'npm:@supabase/supabase-js@2.117.2'
import ICAL from 'npm:ical.js@2'
import { XMLParser } from 'npm:fast-xml-parser@4'
import { chiusi, chiuso, DURATA_MIN, GIORNI_AVANTI, istante, prenotabile } from './orari.js'
import { iCloud, icsCall } from './icloud.js'
import { conferma, stato, tieni } from './consulenza.js'

const MAX_PER_EMAIL = 2
const MAX_IN_TUTTO = 40 // contro chi riempisse il calendario di prenotazioni finte

const CORS = {
  'Access-Control-Allow-Origin': 'https://swimline4.swimline.workers.dev',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
const rispondi = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

// Troppe richieste dallo stesso indirizzo, o due insieme per lo stesso orario. Se il database non risponde non si prenota
async function posso(req: Request, orari: string[]) {
  const chi = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim()
  const { data, error } = await db.rpc('posso_prenotare_call', { p_chi: chi, p_orari: orari })
  if (error) throw new Error(`limiti ${error.message}`)
  return data === true
}

// Gli orari chiusi si tengono un minuto: tante visite insieme non diventano tante richieste ad Apple
let letti = { il: 0, chiusi: [] as string[] }

const calendario = () => iCloud({
  email: Deno.env.get('ICLOUD_EMAIL')!.trim(), password: Deno.env.get('ICLOUD_PASSWORD')!.trim(), fetch, ICAL, XMLParser,
})

const GIORNI = GIORNI_AVANTI * 864e5
const PREN = /^pren_[a-f0-9]{32}$/

async function tuttiGliEventi() {
  const icloud = calendario()
  const elenco = await icloud.calendari()
  return { icloud, tutti: await icloud.eventi(elenco, Date.now() - 864e5, Date.now() + GIORNI) }
}

async function confermata(d: Record<string, unknown>) {
  if (d.prova === true && Deno.env.get('CONSULENZA_DI_PROVA') !== 'si') return rispondi({ errore: 'prova' }, 409)
  const { icloud, tutti } = await tuttiGliEventi()
  const esito = await conferma({
    icloud, tutti, id: String(d.conferma), ore: Number(d.ore), prova: d.prova === true,
    organizzatore: Deno.env.get('ICLOUD_EMAIL')!.trim(), link: Deno.env.get('LINK_CALL'),
  })
  letti.il = 0
  if (esito.errore) console.error('conferma', d.conferma, esito.errore)
  return rispondi(esito, esito.status || 200)
}

async function prenota(d: Record<string, unknown>, req: Request) {
  const testo = (k: string, max: number) => String(d[k] ?? '').trim().slice(0, max)
  const nome = testo('nome', 80), email = testo('email', 160).toLowerCase(), squadra = testo('squadra', 120)
  const telefono = testo('telefono', 30), piano = testo('piano', 20)
  const giorno = testo('giorno', 10), ora = Number(d.ora)
  if (nome.length < 2 || squadra.length < 2 || !/^[^@\s,;:<>"\\]+@[^@\s,;:<>"\\]+\.[^@\s,;:<>"\\]+$/.test(email)) return rispondi({ errore: 'dati' }, 400)
  if (testo('sito', 200)) return rispondi({ errore: 'dati' }, 400) // casella nascosta: la riempiono solo i robot
  // l'invito parte dal calendario di Antonio: niente link scritti da altri nel titolo
  if (/:\/\/|www\./i.test(`${nome} ${squadra} ${telefono} ${piano}`)) return rispondi({ errore: 'dati' }, 400)
  if (!d.scelta && !prenotabile(giorno, ora)) return rispondi({ errore: 'occupato' }, 409)

  const chiesti = d.scelta ? (Array.isArray(d.slot) ? d.slot.slice(0, 4) : []) : [{ giorno, ora }]
  if (!(await posso(req, chiesti.map((x) => `${x?.giorno}|${x?.ora}`)))) return rispondi({ errore: 'troppe' }, 429)
  letti.il = 0

  const icloud = calendario()
  const elenco = await icloud.calendari()
  const tutti = await icloud.eventi(elenco, Date.now(), Date.now() + GIORNI)
  if (d.scelta) {
    const esito = await tieni({
      icloud, elenco, tutti, scelta: testo('scelta', 10), slot: d.slot, dati: { nome, email, squadra, telefono },
      organizzatore: Deno.env.get('ICLOUD_EMAIL')!.trim(), id: `pren_${crypto.randomUUID().replaceAll('-', '')}`,
      prima: PREN.test(String(d.prima)) ? String(d.prima) : undefined,
    })
    return esito.errore ? rispondi({ errore: esito.errore }, esito.status) : rispondi({ ok: true, prenotazione: esito.id })
  }
  const nostre = tutti.filter((e) => e.email && !e.pren)
  if (nostre.length >= MAX_IN_TUTTO || nostre.filter((e) => e.email === email).length >= MAX_PER_EMAIL) {
    return rispondi({ errore: 'troppe' }, 429)
  }
  if (chiuso(giorno, ora, tutti)) return rispondi({ errore: 'occupato' }, 409)

  const inizio = istante(giorno, ora)
  const link = Deno.env.get('LINK_CALL')
  // id fisso per giorno e ora: se due prenotano insieme, iCloud accetta solo il primo
  const id = `call${giorno.replaceAll('-', '')}${String(ora).padStart(2, '0')}`
  const ics = icsCall({
    id, inizio, fine: inizio + DURATA_MIN * 60000,
    titolo: `Call SwimLine4 · ${squadra} · ${nome}`,
    descrizione: `Call di ${DURATA_MIN} minuti su SwimLine4.\n\n${nome} — ${squadra}\nEmail: ${email}${telefono ? `\nTelefono: ${telefono}` : ''}${piano ? `\nPiano: ${piano}` : ''}${link ? `\n\nPer collegarti: ${link}` : ''}`,
    organizzatore: Deno.env.get('ICLOUD_EMAIL')!.trim(), email, nome,
  })
  if (!(await icloud.crea(icloud.perLeCall(elenco), id, ics))) return rispondi({ errore: 'occupato' }, 409)
  return rispondi({ ok: true })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  try {
    if (req.method === 'GET') {
      const pren = new URL(req.url).searchParams.get('pren')
      if (pren) {
        if (!PREN.test(pren)) return rispondi({ errore: 'dati' }, 400)
        return rispondi(stato((await tuttiGliEventi()).tutti, pren))
      }
      if (Date.now() - letti.il > 60000) {
        const icloud = calendario()
        letti = { chiusi: chiusi(await icloud.eventi(await icloud.calendari(), Date.now(), Date.now() + GIORNI)), il: Date.now() }
      }
      return rispondi({ chiusi: letti.chiusi })
    }
    if (req.method !== 'POST') return rispondi({ errore: 'metodo' }, 405)
    const dati = await req.json().catch(() => null)
    if (!dati) return rispondi({ errore: 'dati' }, 400)
    if (dati.conferma) {
      if (req.headers.get('authorization') !== `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`) return rispondi({ errore: 'vietato' }, 403)
      return await confermata(dati)
    }
    return await prenota(dati, req)
  } catch (e) {
    console.error(e)
    return rispondi({ errore: 'non_disponibile' }, 500)
  }
})
