// SwimLine4 — "Prenota la tua call", collegata al Google Calendar di Antonio. Vive nel progetto Supabase di FONTE (fonte-dpe), dove stanno i segreti Google.
//
// GET  -> { chiusi: ["AAAA-MM-GG|ora"] }  gli orari già impegnati in calendario (nessun dettaglio degli eventi)
// POST { giorno, ora, nome, email, squadra, telefono?, piano? } -> crea l'evento con Google Meet e invita il coach
//
// Non serve un database: il calendario è l'unico registro. Una call cancellata dal calendario libera l'orario.
// Segreti (gli stessi usati dalle call del sito FONTE): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN
// Pubblicare senza verifica JWT: la chiama chi non ha ancora un account.
import { chiusi, DURATA_MIN, impegni, istante, occupato, prenotabile } from './orari.js'

const EVENTI = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const MAX_PER_EMAIL = 2
const MAX_IN_TUTTO = 40 // contro chi riempisse il calendario di prenotazioni finte

const CORS = {
  'Access-Control-Allow-Origin': 'https://swimline4.swimline.workers.dev',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
const rispondi = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

async function token(): Promise<string> {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: Deno.env.get('GOOGLE_CLIENT_ID')!, client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET')!,
      refresh_token: Deno.env.get('GOOGLE_REFRESH_TOKEN')!, grant_type: 'refresh_token',
    }),
  })
  if (!r.ok) throw new Error(`token ${r.status}`)
  return (await r.json()).access_token
}

async function google(t: string, url: string, init: RequestInit = {}) {
  return await fetch(url, { ...init, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } })
}

async function eventi(t: string, filtro: Record<string, string>) {
  const tutti = []
  let pagina = ''
  do {
    const q = new URLSearchParams({ singleEvents: 'true', maxResults: '2500', ...filtro, ...(pagina && { pageToken: pagina }) })
    const r = await google(t, `${EVENTI}?${q}`)
    if (!r.ok) throw new Error(`calendario ${r.status}`)
    const j = await r.json()
    tutti.push(...j.items)
    pagina = j.nextPageToken || ''
  } while (pagina)
  return tutti
}

const periodo = () => ({ timeMin: new Date().toISOString(), timeMax: new Date(Date.now() + 30 * 864e5).toISOString() })

async function prenota(t: string, d: Record<string, unknown>) {
  const testo = (k: string, max: number) => String(d[k] ?? '').trim().slice(0, max)
  const nome = testo('nome', 80), email = testo('email', 160).toLowerCase(), squadra = testo('squadra', 120)
  const telefono = testo('telefono', 30), piano = testo('piano', 20)
  const giorno = testo('giorno', 10), ora = Number(d.ora)
  if (nome.length < 2 || squadra.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return rispondi({ errore: 'dati' }, 400)
  if (!prenotabile(giorno, ora)) return rispondi({ errore: 'occupato' }, 409)

  const nostre = await eventi(t, { ...periodo(), privateExtendedProperty: 'swimline=call' })
  if (nostre.length >= MAX_IN_TUTTO || nostre.filter((e) => e.extendedProperties?.private?.email === email).length >= MAX_PER_EMAIL) {
    return rispondi({ errore: 'troppe' }, 429)
  }
  const inizio = istante(giorno, ora)
  const fine = inizio + DURATA_MIN * 60000
  const attorno = await eventi(t, { timeMin: new Date(inizio).toISOString(), timeMax: new Date(fine).toISOString() })
  if (occupato(giorno, ora, impegni(attorno))) return rispondi({ errore: 'occupato' }, 409)

  // id fisso per giorno e ora: se due prenotano insieme, Google accetta solo il primo (409)
  const id = `call${giorno.replaceAll('-', '')}${String(ora).padStart(2, '0')}`
  const evento = {
    id,
    status: 'confirmed',
    summary: `Call SwimLine4 · ${squadra} · ${nome}`,
    description: `Call di ${DURATA_MIN} minuti su SwimLine4.\n\n${nome} — ${squadra}${telefono ? `\nTelefono: ${telefono}` : ''}${piano ? `\nPiano: ${piano}` : ''}`,
    start: { dateTime: new Date(inizio).toISOString(), timeZone: 'Europe/Rome' },
    end: { dateTime: new Date(fine).toISOString(), timeZone: 'Europe/Rome' },
    attendees: [{ email, displayName: nome }],
    extendedProperties: { private: { swimline: 'call', email } },
    conferenceData: { createRequest: { requestId: `${id}-${Date.now()}`, conferenceSolutionKey: { type: 'hangoutsMeet' } } },
  }
  const q = '?conferenceDataVersion=1&sendUpdates=all'
  let r = await google(t, EVENTI + q, { method: 'POST', body: JSON.stringify(evento) })
  if (r.status === 409) {
    // l'id resta occupato anche da una call cancellata: in quel caso si riusa
    const vecchio = await (await google(t, `${EVENTI}/${id}`)).json()
    if (vecchio.status !== 'cancelled') return rispondi({ errore: 'occupato' }, 409)
    r = await google(t, `${EVENTI}/${id}${q}`, { method: 'PUT', body: JSON.stringify(evento) })
  }
  if (!r.ok) throw new Error(`evento ${r.status}`)
  return rispondi({ ok: true })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  try {
    if (req.method === 'GET') return rispondi({ chiusi: chiusi(await eventi(await token(), periodo())) })
    if (req.method !== 'POST') return rispondi({ errore: 'metodo' }, 405)
    const dati = await req.json().catch(() => null)
    if (!dati) return rispondi({ errore: 'dati' }, 400)
    return await prenota(await token(), dati)
  } catch (e) {
    console.error(e)
    return rispondi({ errore: 'non_disponibile' }, 500)
  }
})
