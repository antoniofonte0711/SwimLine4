// Service worker SwimLine4: salva in cache i file dell'app (non i dati).
// I dati di Supabase passano sempre dalla rete.
const VERSIONE = 'v13'
const CACHE = `swimline4-${VERSIONE}`           // guscio dell'app (fisso)
const RUNTIME = `swimline4-runtime-${VERSIONE}` // JS/CSS/icone scaricati usando l'app
const MAX_RUNTIME = 60 // oltre questo numero tolgo i file più vecchi (es. JS di rilasci precedenti)
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  const tenere = [CACHE, RUNTIME]
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !tenere.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

// Le voci di una cache sono in ordine di inserimento: tolgo le prime
async function limita(nome, max) {
  const cache = await caches.open(nome)
  const chiavi = await cache.keys()
  await Promise.all(chiavi.slice(0, Math.max(0, chiavi.length - max)).map((k) => cache.delete(k)))
}

async function salva(req, res) {
  const cache = await caches.open(RUNTIME)
  // Rimetto in coda la voce così le più usate restano
  await cache.delete(req)
  await cache.put(req, res)
  await limita(RUNTIME, MAX_RUNTIME)
}

// Notifiche push (es. "Nuovo allenamento"): le manda la funzione "notifiche" di Supabase
self.addEventListener('push', (event) => {
  let dati = {}
  try { dati = event.data?.json() || {} } catch { dati = { body: event.data?.text() } }
  event.waitUntil(self.registration.showNotification(dati.title || 'SwimLine4', {
    body: dati.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png', // barra di stato Android: solo sagoma su fondo trasparente
    silent: !!dati.silenziosa, // es. "Allenamento fuori piano": arriva senza suono né vibrazione
    data: { url: dati.url || '/dashboard' },
  }))
})

// Tocco sulla notifica: apre l'app (o la porta davanti se è già aperta) sulla pagina giusta
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  let url = '/dashboard'
  // solo pagine dell'app: mai un altro sito
  try {
    const u = new URL(event.notification.data?.url || url, self.location.origin)
    if (u.origin === self.location.origin) url = u.pathname + u.search + u.hash
  } catch { /* indirizzo non valido: si apre la Home */ }
  // Chi ha ancora l'app installata dal vecchio indirizzo (Vercel): la notifica apre il sito nuovo (Cloudflare)
  if (self.location.hostname === 'swim-line4.vercel.app' && url.startsWith('/')) url = 'https://swimline4.swimline.workers.dev' + url
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((finestre) => {
      const aperta = finestre.find((f) => new URL(f.url).origin === self.location.origin)
      if (aperta) return aperta.navigate(url).then((f) => (f || aperta).focus())
      return self.clients.openWindow(url)
    })
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return
  // modelli del riconoscimento (50 MB): li conserva già la pagina nella sua cache, qui non si duplicano
  if (url.pathname.startsWith('/modelli/')) return

  // Pagine: prima la rete, se offline la versione in cache
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match('/index.html').then((r) => r || Response.error())))
    return
  }

  // File con hash nel nome (/assets/...): non cambiano mai, basta la cache
  const conHash = url.pathname.startsWith('/assets/')

  // File statici (JS, CSS, icone): cache subito, aggiornata in background
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached && conHash) return cached
      const rete = fetch(req).then((res) => {
        if (res.ok) event.waitUntil(salva(req, res.clone()))
        return res
        // senza rete e senza copia in cache: errore di rete pulito (mai "undefined", che il browser rifiuta)
      }).catch(() => cached || Response.error())
      return cached || rete
    })
  )
})
