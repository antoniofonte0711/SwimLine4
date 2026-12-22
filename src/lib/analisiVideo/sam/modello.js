// Scarica (una volta sola: poi restano sul telefono) e apre i modelli SAM 2 per seguire il nuotatore.
// I file stanno nel sito stesso, in /modelli/sam2/ (Cloudflare non serve file oltre 25 MB: l'encoder è
// diviso in pezzi). Il motore ONNX (onnxruntime-web, licenza MIT) si carica solo quando serve.
import { apriCache, scaricaConCache } from '../../modelliTelefono'
import { creaCostanti } from './inseguitore'

const BASE = '/modelli/sam2/'
const CACHE = 'swimline4-sam2'

let promessa = null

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
  const cache = await apriCache(CACHE, indice.versione)
  const totale = indice.byte
  let letti = 0
  const avanza = (n) => { letti += n; onAvanzamento?.(Math.min(1, letti / totale), totale) }
  const sessioni = {}
  for (const [nome, parti] of Object.entries(indice.modelli)) {
    const buf = []
    for (const p of parti) buf.push(new Uint8Array(await scaricaConCache(cache, BASE + p, avanza)))
    const n = buf.reduce((s, x) => s + x.length, 0)
    const tutto = new Uint8Array(n)
    let o = 0
    for (const x of buf) { tutto.set(x, o); o += x.length }
    sessioni[nome] = await ort.InferenceSession.create(tutto, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' })
  }
  const costanti = creaCostanti(JSON.parse(new TextDecoder().decode(await scaricaConCache(cache, BASE + indice.costanti, avanza))))
  return { sessioni, costanti, tensore: (tipo, dati, forma) => new ort.Tensor(tipo, dati, forma) }
}
