// Le funzioni di api/ sono scritte come le vuole Vercel: handler(req, res).
// Qui si trasforma una richiesta di Cloudflare in quel formato, e la risposta indietro.
const MAX_CORPO = 4 * 1024 * 1024 // come Vercel (4,5 MB circa)

export async function chiama(handler, richiesta) {
  const url = new URL(richiesta.url)
  let body
  if (richiesta.method !== 'GET' && richiesta.method !== 'HEAD') {
    const testo = await richiesta.text()
    if (testo.length > MAX_CORPO) return new Response('', { status: 413 })
    body = testo
    if ((richiesta.headers.get('content-type') || '').includes('application/json')) {
      try { body = JSON.parse(testo) } catch { /* resta testo: decide la funzione */ }
    }
  }
  const req = {
    method: richiesta.method,
    url: url.pathname + url.search,
    query: Object.fromEntries(url.searchParams),
    headers: Object.fromEntries(richiesta.headers),
    body,
  }

  const intestazioni = new Headers({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  })
  let corpo = null
  const res = {
    statusCode: 200,
    status(c) { res.statusCode = c; return res },
    setHeader(nome, valore) { intestazioni.set(nome, valore); return res },
    json(o) { intestazioni.set('Content-Type', 'application/json; charset=utf-8'); corpo = JSON.stringify(o); return res },
    send(t) { corpo = t; return res },
    end(t) { if (t != null) corpo = t; return res },
  }

  try {
    await handler(req, res)
  } catch (e) {
    console.error(url.pathname, e)
    return new Response('', { status: 500, headers: intestazioni })
  }
  return new Response(corpo, { status: res.statusCode, headers: intestazioni })
}
