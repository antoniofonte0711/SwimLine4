// SwimLine4 su Cloudflare. I file dell'app (dist/) li serve Cloudflare da solo; qui passano soltanto
// gli indirizzi /api/... (stesso codice di api/, usato anche da Vercel) e la sveglia di ogni mattina.
import { DurableObject } from 'cloudflare:workers'
import calendario from '../api/calendario.js'
import fin from '../api/fin.js'
import registroPresenze from '../api/registro-presenze.js'
import sveglia from '../api/sveglia.js'
import { chiama } from './adattatore.js'

const API = {
  '/api/calendario': calendario,
  '/api/fin': fin,
  '/api/registro-presenze': registroPresenze,
  '/api/sveglia': sveglia,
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
    if (!handler) return env.ASSETS.fetch(richiesta)
    if (handler === fin) {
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
