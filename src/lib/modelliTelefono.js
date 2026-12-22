// Scarica i modelli (nuotatore, lettura della foto) una volta sola: poi restano sul telefono, nella Cache Storage.

// versioni vecchie dello stesso modello: si tolgono (decine di MB l'una)
export async function apriCache(prefisso, versione) {
  try {
    const nome = `${prefisso}-${versione}`
    for (const k of await caches.keys()) if (k.startsWith(prefisso) && k !== nome) await caches.delete(k)
    return await caches.open(nome)
  } catch { return null } // senza Cache Storage si scarica ogni volta
}

export async function scaricaConCache(cache, url, onByte) {
  const inCache = cache && (await cache.match(url))
  if (inCache) {
    const b = await inCache.arrayBuffer()
    onByte(b.byteLength)
    return b
  }
  const r = await fetch(url, { cache: 'no-cache' })
  if (!r.ok) throw new Error(`Modello non trovato (${url})`)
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
