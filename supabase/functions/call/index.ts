// SwimLine4 — "Prenota la tua call", collegata al calendario Apple (iCloud) di Antonio.
//
// GET  -> { chiusi: ["AAAA-MM-GG|ora"] }  gli orari già impegnati in calendario (nessun dettaglio degli eventi)
// POST { giorno, ora, nome, email, squadra, telefono?, piano? } -> scrive la call in calendario e invita il coach
//
// Non serve un database: il calendario è l'unico registro. Una call cancellata dal calendario libera l'orario.
// Segreti: ICLOUD_EMAIL, ICLOUD_PASSWORD (password specifica per le app). Facoltativo: LINK_CALL (link della videochiamata).
// Pubblicare senza verifica JWT: la chiama chi non ha ancora un account.
import ICAL from 'npm:ical.js@2'
import { XMLParser } from 'npm:fast-xml-parser@4'
import { chiusi, chiuso, DURATA_MIN, GIORNI_AVANTI, istante, prenotabile } from './orari.js'
import { iCloud, icsCall } from './icloud.js'

const MAX_PER_EMAIL = 2
const MAX_IN_TUTTO = 40 // contro chi riempisse il calendario di prenotazioni finte

const CORS = {
  'Access-Control-Allow-Origin': 'https://swimline4.swimline.workers.dev',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
const rispondi = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const calendario = () => iCloud({
  email: Deno.env.get('ICLOUD_EMAIL')!.trim(), password: Deno.env.get('ICLOUD_PASSWORD')!.trim(), fetch, ICAL, XMLParser,
})

const GIORNI = GIORNI_AVANTI * 864e5

async function prenota(d: Record<string, unknown>) {
  const testo = (k: string, max: number) => String(d[k] ?? '').trim().slice(0, max)
  const nome = testo('nome', 80), email = testo('email', 160).toLowerCase(), squadra = testo('squadra', 120)
  const telefono = testo('telefono', 30), piano = testo('piano', 20)
  const giorno = testo('giorno', 10), ora = Number(d.ora)
  if (nome.length < 2 || squadra.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return rispondi({ errore: 'dati' }, 400)
  if (!prenotabile(giorno, ora)) return rispondi({ errore: 'occupato' }, 409)

  const icloud = calendario()
  const elenco = await icloud.calendari()
  const tutti = await icloud.eventi(elenco, Date.now(), Date.now() + GIORNI)
  const nostre = tutti.filter((e) => e.email)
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
      const icloud = calendario()
      return rispondi({ chiusi: chiusi(await icloud.eventi(await icloud.calendari(), Date.now(), Date.now() + GIORNI)) })
    }
    if (req.method !== 'POST') return rispondi({ errore: 'metodo' }, 405)
    const dati = await req.json().catch(() => null)
    if (!dati) return rispondi({ errore: 'dati' }, 400)
    return await prenota(dati)
  } catch (e) {
    console.error(e)
    return rispondi({ errore: 'non_disponibile' }, 500)
  }
})
