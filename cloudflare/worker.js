// SwimLine4 su Cloudflare. I file dell'app (dist/) li serve Cloudflare da solo; qui passano soltanto
// gli indirizzi /api/... (stesso codice di api/, usato anche da Vercel) e la sveglia di ogni mattina.
import { DurableObject } from 'cloudflare:workers'
import calendario from '../api/calendario.js'
import fin, { ammesso } from '../api/fin.js'
import registroPresenze from '../api/registro-presenze.js'
import sveglia from '../api/sveglia.js'
import { chiama } from './adattatore.js'

const API = {
  '/api/calendario': calendario,
  '/api/fin': fin,
  '/api/registro-presenze': registroPresenze,
}

// Leggere un PDF della FIN richiede molto più calcolo dei 10 ms che il piano gratuito concede a una
// richiesta normale: lo si fa dentro un "Durable Object", che secondo la documentazione ne concede fino a
// 30 secondi (non è chiaro se anche sul piano gratuito: da provare online).
export class LettoreFin extends DurableObject {
  fetch(richiesta) {
    return chiama(fin, richiesta)
  }
}

export default {
  async fetch(richiesta, env) {
    const url = new URL(richiesta.url)
    const handler = API[url.pathname.replace(/\/$/, '')]
    if (!handler) {
      // un indirizzo /api/ che non esiste non è una pagina dell'app
      if (url.pathname.startsWith('/api/')) return new Response('', { status: 404 })
      return env.ASSETS.fetch(richiesta)
    }
    // i metodi si controllano prima di leggere qualunque cosa (solo il registro riceve dati)
    const metodi = handler === registroPresenze ? ['GET', 'HEAD', 'POST'] : ['GET']
    if (!metodi.includes(richiesta.method)) return new Response('', { status: 405, headers: { Allow: metodi.join(', ') } })
    if (handler === fin) {
      // prima si controlla chi è, poi si sveglia il lettore dei PDF (è uno solo per tutti: un estraneo non lo occupa)
      let ok = false
      try {
        ok = await ammesso({ query: Object.fromEntries(url.searchParams), headers: Object.fromEntries(richiesta.headers) })
      } catch { /* Supabase non risponde: non si entra */ }
      if (!ok) return Response.json({ errore: 'Accedi all\'app per leggere le gare FIN.' }, { status: 401 })
      // Piano di riserva: se Cloudflare non riesce a leggere i PDF, con la variabile FIN_ESTERNO
      // (indirizzo di un altro server) la richiesta viene girata lì.
      if (env.FIN_ESTERNO) return fetch(new Request(new URL(url.pathname + url.search, env.FIN_ESTERNO), richiesta))
      return env.LETTORE_FIN.get(env.LETTORE_FIN.idFromName('fin')).fetch(richiesta)
    }
    return chiama(handler, richiesta)
  },

  // Sveglia di Supabase (prima era il "cron" di Vercel)
  async scheduled() {
    const r = await chiama(sveglia, new Request('https://sveglia.interna/api/sveglia'))
    if (!r.ok) throw new Error(`Sveglia fallita: ${r.status} ${await r.text()}`)
  },
}
