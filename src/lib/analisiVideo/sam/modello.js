// Scarica (una volta sola: poi restano sul telefono) e apre i modelli SAM 2 per seguire il nuotatore.
// I file stanno nel sito stesso, in /modelli/sam2/ (Cloudflare non serve file oltre 25 MB: l'encoder è
// diviso in pezzi). Il motore ONNX (onnxruntime-web, licenza MIT) si carica solo quando serve.
import { creaCostanti } from './inseguitore'

const BASE = '/modelli/sam2/'
const CACHE = 'swimline4-sam2'

let promessa = null

async function apriCache(versione) {
  try {
    const nome = `${CACHE}-${versione}`
    // versioni vecchie del modello: si tolgono (50 MB l'una)
    for (const k of await caches.keys()) if (k.startsWith(CACHE) && k !== nome) await caches.delete(k)
    return await caches.open(nome)
  } catch { return null } // senza Cache Storage si scarica ogni volta
}

async function scaricaConCache(cache, nome, onByte) {
  const url = BASE + nome
  const inCache = cache && (await cache.match(url))
  if (inCache) {
    const b = await inCache.arrayBuffer()
    onByte(b.byteLength)
    return b
  }
  const r = await fetch(url, { cache: 'no-cache' })
  if (!r.ok) throw new Error(`Modello non trovato (${nome})`)
  const lettore = r.body?.getReader()
  let b
  if (lettore) {
    const pezzi = []
    let n = 0
    for (;;) {
      const { done, value } = await lettore.read()
      if (done) break
      pezzi.push(value)
      n += value.length
      onByte(value.length)
    }
    const out = new Uint8Array(n)
    let o = 0
    for (const p of pezzi) { out.set(p, o); o += p.length }
    b = out.buffer
  } else {
    b = await r.arrayBuffer()
    onByte(b.byteLength)
  }
  if (cache) {
    try { await cache.put(url, new Response(b.slice(0))) } catch { /* memoria piena: la prossima volta si riscarica */ }
  }
  return b
}

// onAvanzamento(frazione 0..1, byte totali)
export function caricaModello({ onAvanzamento } = {}) {
  if (!promessa) {
    promessa = apri(onAvanzamento).catch((e) => { promessa = null; throw e })
  }
  return promessa
}

async function apri(onAvanzamento) {
  const ort = await import('onnxruntime-web/wasm')
  // più processori se la pagina è "isolata" (intestazioni COOP/COEP in public/_headers), altrimenti uno
  ort.env.wasm.numThreads = globalThis.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 4) : 1
  ort.env.wasm.proxy = true // i calcoli in un worker: la pagina resta reattiva
  const indice = await (await fetch(BASE + 'indice.json', { cache: 'no-cache' })).json()
  const cache = await apriCache(indice.versione)
  const totale = indice.byte
  let letti = 0
  const avanza = (n) => { letti += n; onAvanzamento?.(Math.min(1, letti / totale), totale) }
  const sessioni = {}
  for (const [nome, parti] of Object.entries(indice.modelli)) {
    const buf = []
    for (const p of parti) buf.push(new Uint8Array(await scaricaConCache(cache, p, avanza)))
    const n = buf.reduce((s, x) => s + x.length, 0)
    const tutto = new Uint8Array(n)
    let o = 0
    for (const x of buf) { tutto.set(x, o); o += x.length }
    sessioni[nome] = await ort.InferenceSession.create(tutto, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' })
  }
  const costanti = creaCostanti(JSON.parse(new TextDecoder().decode(await scaricaConCache(cache, indice.costanti, avanza))))
  return { sessioni, costanti, tensore: (tipo, dati, forma) => new ort.Tensor(tipo, dati, forma) }
}
