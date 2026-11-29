// "Aggiungi al calendario" su iPhone: Safari non apre i file .ics creati dalla pagina (data:/blob:), apre quelli
// che arrivano da un indirizzo vero. Questo indirizzo costruisce il file con i dati della gara passati nell'indirizzo.
//   GET /api/calendario?id=&nome=&data=2026-11-29&orario=11:45&luogo=&note=&dettagli=
// Così non usa il database né dati riservati: scrive solo quello che riceve (nome, data, ora, luogo) in un file .ics.
//
//   GET /api/calendario?k=CHIAVE  -> calendario personale del coach (migrazione 57): il telefono si collega
// una volta e rilegge da solo. Senza la chiave segreta giusta non esce niente.
/* global process */
import { creaIcs } from '../src/lib/ics.js'
import { calendarioIcs } from '../src/lib/calendarioPersonale.js'

// niente caratteri di controllo (a capo compresi): non si possono inserire righe nel file
const corto = (v, max) => [...String(Array.isArray(v) ? v[0] : v ?? '')].map((c) => (c.charCodeAt(0) < 32 ? ' ' : c)).join('').slice(0, max)

async function calendarioPersonale(chiave, res) {
  const url = process.env.VITE_SUPABASE_URL
  const anon = process.env.VITE_SUPABASE_ANON_KEY
  const fine = (stato) => { res.statusCode = stato; res.end() }
  if (!url || !anon) return fine(500)
  if (!/^[A-Za-z0-9]{32,80}$/.test(chiave)) return fine(400)
  try {
    const r = await fetch(`${url}/rest/v1/rpc/calendario_squadra`, {
      method: 'POST',
      headers: { apikey: anon, Authorization: `Bearer ${anon}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_chiave: chiave }),
    })
    if (!r.ok) return fine(502)
    const dati = await r.json()
    // chiave sbagliata o cambiata: niente calendario (un file vuoto cancellerebbe gli eventi senza dire perché)
    if (!dati) return fine(404)
    return rispondi(res, calendarioIcs(dati), 'swimline4.ics')
  } catch {
    return fine(502)
  }
}

function rispondi(res, testo, nomeFile) {
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
  res.setHeader('Content-Disposition', `inline; filename="${nomeFile}"`)
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.statusCode = 200
  res.end(testo)
}

export default function handler(req, res) {
  if (req.method !== 'GET') { res.statusCode = 405; return res.end() }
  const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams)
  if (q.k) return calendarioPersonale(corto(q.k, 90), res)
  const data = corto(q.data, 10)
  const orario = corto(q.orario, 5)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(new Date(data + 'T12:00:00').getTime())) {
    res.statusCode = 400
    return res.end('Data non valida')
  }
  const testo = creaIcs({
    id: corto(q.id, 60).replace(/[^\w-]/g, '') || data,
    nome: corto(q.nome, 150) || 'Gara', data,
    orario: /^\d{2}:\d{2}$/.test(orario) ? orario : null,
    luogo: corto(q.luogo, 200) || null, note: corto(q.note, 300) || null, dettagli: corto(q.dettagli, 400) || null,
  })
  return rispondi(res, testo, `gara-${data}.ics`)
}
