// File del prototipo di tracciamento (strumenti/analisi-video, notebook di Colab) → punti proposti al coach.
//
// Il notebook salva "risultati.json" (anche dentro "risultati.zip"). Qui lo si legge e lo si trasforma in
// momenti della scheda delle vasche: Via, tocchi del muro, uscite dall'acqua e passaggi ai segni.
// Niente entra da solo: il coach li vede in una lista, va al momento nel video e sceglie quali tenere.
//
// I tempi del file partono dal secondo "inizio_video_s" del video (INIZIO nel notebook); i file vecchi non
// lo scrivono e il coach può indicarlo a mano.

// ---- lettura del file (json oppure zip) ----

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Questo browser non apre i file zip: carica direttamente risultati.json.')
  const flusso = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(flusso).arrayBuffer())
}

// Cerca nel file zip il primo file che finisce con "nome" e ne restituisce il testo
export async function testoDaZip(buffer, nome = 'risultati.json') {
  const b = new Uint8Array(buffer)
  const dv = new DataView(buffer)
  // fine della cartella centrale (firma 0x06054b50), cercata dal fondo
  let fine = -1
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65558); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { fine = i; break }
  }
  if (fine < 0) throw new Error('Il file zip è rovinato.')
  const quanti = dv.getUint16(fine + 10, true)
  let p = dv.getUint32(fine + 16, true)
  const dec = new TextDecoder()
  for (let k = 0; k < quanti; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break
    const metodo = dv.getUint16(p + 10, true)
    const compresso = dv.getUint32(p + 20, true)
    const lNome = dv.getUint16(p + 28, true), lExtra = dv.getUint16(p + 30, true), lNota = dv.getUint16(p + 32, true)
    const locale = dv.getUint32(p + 42, true)
    const n = dec.decode(b.subarray(p + 46, p + 46 + lNome))
    if (n === nome || n.endsWith('/' + nome)) {
      const inizio = locale + 30 + dv.getUint16(locale + 26, true) + dv.getUint16(locale + 28, true)
      const dati = b.subarray(inizio, inizio + compresso)
      if (metodo === 0) return dec.decode(dati)
      if (metodo === 8) return dec.decode(await inflateRaw(dati))
      throw new Error('Il file zip usa una compressione che non conosco.')
    }
    p += 46 + lNome + lExtra + lNota
  }
  throw new Error(`Nel file zip non c'è ${nome}.`)
}

export async function leggiFileTracciamento(file) {
  const buffer = await file.arrayBuffer()
  const b = new Uint8Array(buffer)
  const zip = b[0] === 0x50 && b[1] === 0x4b
  const testo = zip ? await testoDaZip(buffer) : new TextDecoder().decode(b)
  let dati
  try { dati = JSON.parse(testo) } catch { throw new Error('Il file non è un risultato del tracciamento (serve risultati.json o risultati.zip).') }
  if (!dati || !Array.isArray(dati.vasche) || !Array.isArray(dati.punti_noti)) {
    throw new Error('Il file non è un risultato del tracciamento (serve risultati.json o risultati.zip).')
  }
  return dati
}

// ---- dal file ai punti proposti ----

const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null)

// proposta = { id, tipo: 'via'|'muro'|'uscita'|'passaggio', t (secondi del video), m (metri dal muro), d, nota }
export function proposteDa(dati, { vasca = 25, inizio = null } = {}) {
  const scarto = inizio ?? num(dati.inizio_video_s) ?? 0
  const lungo = num(dati.vasca_m) ?? vasca
  const out = []
  const avvisi = []
  if (num(dati.vasca_m) && dati.vasca_m !== vasca) avvisi.push(`Il file è per la vasca da ${dati.vasca_m} m, ma hai scelto ${vasca} m.`)
  if (num(dati.inizio_video_s) === null && inizio === null) avvisi.push('Il file non dice da che secondo del video parte: controlla che il Via coincida, altrimenti indica lo spostamento.')

  const tondo = (x) => Math.round(x * 100) / 100
  const nVasche = dati.vasche.length
  const via = dati.punti_noti.find((p) => Array.isArray(p) && p[1] === 0)
  const tVia = num(via?.[0]) ?? num(dati.vasche[0]?.inizio_s)
  if (tVia !== null) out.push({ tipo: 'via', t: tondo(tVia + scarto), m: 0, nota: 'inizio scelto nel notebook' })

  dati.vasche.forEach((v, i) => {
    const fine = num(v.fine_s)
    if (fine !== null) {
      const ultima = i === nVasche - 1
      out.push({ tipo: 'muro', t: tondo(fine + scarto), m: lungo, nota: ultima ? 'arrivo: dal tempo scritto nel notebook' : 'virata trovata dal movimento della telecamera' })
    }
    const tu = num(v.uscita_subacquea_s), mu = num(v.subacquea_m)
    if (tu !== null && mu !== null && mu > 0 && mu < lungo) {
      out.push({ tipo: 'uscita', t: tondo(tu + scarto), m: mu, d: i % 2 === 0 ? mu : lungo - mu, nota: 'dagli spruzzi: di solito in ritardo di mezzo secondo, controlla' })
    }
  })

  // passaggi ai segni: punti noti che non sono un muro né il Via
  for (const p of dati.punti_noti) {
    const t = num(p?.[0]), d = num(p?.[1])
    if (t === null || d === null || d <= 0) continue
    const resto = d % lungo
    if (Math.abs(resto) < 0.05 || Math.abs(resto - lungo) < 0.05) continue
    out.push({ tipo: 'passaggio', t: tondo(t + scarto), m: Math.round(resto * 10) / 10, nota: 'segno sulla corsia trovato nel video' })
  }

  out.sort((a, b) => a.t - b.t)
  out.forEach((p, i) => { p.id = `${p.tipo}-${i}` })
  return { proposte: out, avvisi, scarto, fps: num(dati.fps) }
}

// Aggiunge alla scheda le proposte scelte. Prima Via e muri (decidono le vasche), poi il resto.
export function applicaProposte(eventi, proposte, segna) {
  let e = eventi
  const ordine = { via: 0, muro: 1, uscita: 2, passaggio: 3 }
  for (const p of [...proposte].sort((a, b) => ordine[a.tipo] - ordine[b.tipo] || a.t - b.t)) {
    if (p.tipo === 'via') e = segna(e, 'via', p.t)
    else if (p.tipo === 'muro') e = segna(e, 'muro', p.t)
    else if (p.tipo === 'uscita') e = segna(e, 'uscita', p.t, p.d, 'tracciamento')
    else if (p.tipo === 'passaggio') e = segna(e, 'passaggio', p.t, p.m, 'tracciamento')
  }
  return e
}
