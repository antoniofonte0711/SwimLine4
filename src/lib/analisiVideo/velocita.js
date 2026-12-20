// Velocità affidabile: dai punti della vasca di cui si sa DOVE è il nuotatore e QUANDO ci passa.
//
// Punti noti (tutti in metri percorsi dall'inizio della prova):
//   Via (o primo movimento)        0 m
//   tocco del muro k               (k + 1) × vasca
//   uscita dall'acqua              metri dal muro + vasche già fatte (toccata sul video, con i riferimenti)
//   passaggio a un segno           metri dal muro (5 m, 10 m, metà vasca…) + vasche già fatte
//
// Tra due punti la velocità è metri / secondi: una MEDIA vera del tratto, non una stima fotogramma per
// fotogramma (che con la telecamera che si muove e il nuotatore sott'acqua sbaglia anche del 20-30%).
// Ogni tratto porta il suo margine di errore: un tocco segnato al fotogramma sbaglia di circa 1/25 s,
// un segno visto di sbieco di circa 25 cm. Su un tratto corto lo stesso errore pesa di più, e lo si dice.

import { inizioCronometro } from './vasche'

// Incertezza (1 sigma) di ogni tipo di punto: secondi e metri
const ERRORE = {
  via: { t: 0.04, d: 0 },
  muro: { t: 0.04, d: 0 },
  passaggio: { t: 0.04, d: 0.25 },
  uscita: { t: 0.04, d: 0.5 },
}
// punti proposti dal tracciamento automatico (10 immagini al secondo) e accettati senza ritocco
const ERRORE_TRACCIAMENTO = { t: 0.1, d: 1 }

// Velocità possibili in un tratto (m/s). Dal Via è compreso il tuffo, che è molto più veloce del nuoto.
const MINIMA = 0.25
const MASSIMA = { partenza: 4.5, altro: 3.2 }

const ordina = (xs) => [...xs].sort((a, b) => a - b)

// Muri dopo il Via, in ordine
function muriDopo(eventi) {
  const via = inizioCronometro(eventi)
  return ordina(eventi.muri).filter((t) => via === null || t > via)
}

// In che vasca (0, 1, …) cade il secondo t
export function vascaAl(eventi, t) {
  return muriDopo(eventi).filter((m) => m < t - 1e-6).length
}

// Tutti i punti noti, in ordine di tempo: { t, d, tipo, errT, errD, fonte }
export function puntiNoti(eventi, vasca = 25) {
  if (!eventi) return []
  const punti = []
  const via = inizioCronometro(eventi)
  if (via !== null) punti.push({ t: via, d: 0, tipo: 'via', fonte: eventi.via === null ? 'movimento' : 'coach' })
  muriDopo(eventi).forEach((t, k) => punti.push({ t, d: (k + 1) * vasca, tipo: 'muro', fonte: 'coach' }))
  for (const u of eventi.uscite || []) {
    if (via !== null && u.t <= via) continue
    const i = vascaAl(eventi, u.t)
    const muro = i % 2 === 0 ? 0 : vasca
    punti.push({ t: u.t, d: i * vasca + Math.abs(u.d - muro), tipo: 'uscita', fonte: u.fonte || 'coach' })
  }
  for (const p of eventi.passaggi || []) {
    if (via !== null && p.t <= via) continue
    const i = vascaAl(eventi, p.t)
    punti.push({ t: p.t, d: i * vasca + p.m, tipo: 'passaggio', fonte: p.fonte || 'coach' })
  }
  return punti
    .map((p) => {
      const e = p.fonte === 'tracciamento' ? ERRORE_TRACCIAMENTO : ERRORE[p.tipo]
      return { ...p, errT: e.t, errD: p.tipo === 'via' || p.tipo === 'muro' ? 0 : e.d }
    })
    .sort((a, b) => a.t - b.t || a.d - b.d)
}

// Problema tra due punti consecutivi (null = va bene)
function problema(a, b) {
  const dt = b.t - a.t
  const dd = b.d - a.d
  if (dt < 0.05) return 'due punti nello stesso istante'
  if (dd <= 0) return 'i metri tornano indietro'
  const v = dd / dt
  const max = a.tipo === 'via' ? MASSIMA.partenza : MASSIMA.altro
  if (v > max) return `troppo veloce (${v.toFixed(1)} m/s)`
  if (v < MINIMA) return `troppo lento (${v.toFixed(2)} m/s)`
  return null
}

const problemi = (punti) => punti.slice(1).reduce((n, b, i) => n + (problema(punti[i], b) ? 1 : 0), 0)

// Toglie i punti che rendono impossibile la gara (metri che tornano indietro, velocità da record del mondo).
// Via e muri restano: sono i riferimenti più sicuri. Si toglie ogni volta il punto che risolve più problemi.
export function controllaPunti(punti) {
  let buoni = [...punti]
  const scartati = []
  for (let giro = 0; giro < punti.length; giro++) {
    const ora = problemi(buoni)
    if (!ora) break
    let meglio = null
    buoni.forEach((p, i) => {
      if (p.tipo === 'via' || p.tipo === 'muro') return
      const senza = buoni.filter((_, j) => j !== i)
      const n = problemi(senza)
      // a parità, si toglie prima un punto del tracciamento automatico
      const peso = n - (p.fonte === 'tracciamento' ? 0.1 : 0)
      if (n < ora && (meglio === null || peso < meglio.peso)) meglio = { i, peso }
    })
    if (meglio === null) break
    const p = buoni[meglio.i]
    const prima = buoni[meglio.i - 1], dopo = buoni[meglio.i + 1]
    scartati.push({ ...p, motivo: (prima && problema(prima, p)) || (dopo && problema(p, dopo)) || 'non torna con gli altri punti' })
    buoni = buoni.filter((_, j) => j !== meglio.i)
  }
  return { buoni, scartati }
}

// Affidabilità da errore relativo
function giudizio(rel) {
  if (rel <= 0.03) return 'alta'
  if (rel <= 0.07) return 'media'
  return 'bassa'
}

// Velocità tra due punti con il suo errore: σv/v = √((σd₁²+σd₂²)/Δd² + (σt₁²+σt₂²)/Δt²)
export function velocitaTra(a, b) {
  const dt = b.t - a.t
  const dd = b.d - a.d
  if (!(dt > 0) || !(dd > 0)) return null
  const v = dd / dt
  const rel = Math.sqrt((a.errD ** 2 + b.errD ** 2) / dd ** 2 + (a.errT ** 2 + b.errT ** 2) / dt ** 2)
  return { v, errore: v * rel, affidabilita: giudizio(rel) }
}

// Che cosa contiene il tratto da a a b
function tipoTratto(a, b) {
  if (a.tipo === 'via') return b.tipo === 'uscita' ? 'partenza' : 'partenza e nuoto'
  if (a.tipo === 'muro' && b.tipo === 'uscita') return 'subacquea'
  if (a.tipo === 'muro') return 'virata e nuoto'
  if (b.tipo === 'muro') return 'arrivo al muro'
  return 'nuoto'
}

// Tratti tra punti consecutivi (già controllati)
export function tratti(punti) {
  const out = []
  for (let i = 1; i < punti.length; i++) {
    const a = punti[i - 1], b = punti[i]
    const m = velocitaTra(a, b)
    if (!m) continue
    out.push({ daT: a.t, aT: b.t, daM: a.d, aM: b.d, tipo: tipoTratto(a, b), ...m })
  }
  return out
}

// Il tratto in cui cade il secondo t (null fuori dai punti)
export function trattoAl(lista, t) {
  if (!lista?.length) return null
  return lista.find((x) => t >= x.daT - 0.02 && t < x.aT - 0.02) || (Math.abs(t - lista[lista.length - 1].aT) < 0.02 ? lista[lista.length - 1] : null)
}

// Tutto il calcolo: tratti, vasche, velocità di nuoto e massima
export function calcolaVelocita(eventi, vasca = 25) {
  const tutti = puntiNoti(eventi, vasca)
  const { buoni, scartati } = controllaPunti(tutti)
  const lista = tratti(buoni)
  const muri = buoni.filter((p) => p.tipo === 'muro')
  const via = buoni.find((p) => p.tipo === 'via') || null

  const vasche = []
  const inizi = [via, ...muri]
  for (let i = 0; i < inizi.length; i++) {
    const a = inizi[i]
    if (!a) continue
    const b = muri[i] || null // muro che chiude la vasca i (i-esimo muro dopo l'inizio)
    const dentro = buoni.filter((p) => p.t > a.t && (!b || p.t < b.t))
    const uscita = dentro.find((p) => p.tipo === 'uscita') || null
    const passaggi = dentro.filter((p) => p.tipo === 'passaggio' && (!uscita || p.t > uscita.t))
    const tempo = b ? velocitaTra(a, b) : null
    // nuoto: tra uscita/segni, senza tuffo, virata né arrivo. Tra tutte le coppie lunghe almeno 4 m si
    // prende quella misurata meglio (errore relativo più piccolo): di solito la più lunga con i segni più sicuri
    const candidati = [...(uscita ? [uscita] : []), ...passaggi]
    let migliore = null
    for (let x = 0; x < candidati.length; x++) {
      for (let y = x + 1; y < candidati.length; y++) {
        if (candidati[y].d - candidati[x].d < 4) continue
        const m = velocitaTra(candidati[x], candidati[y])
        if (m && (!migliore || m.errore / m.v < migliore.m.errore / migliore.m.v)) migliore = { m, a: candidati[x], b: candidati[y] }
      }
    }
    let nuoto = null
    if (migliore) {
      nuoto = { ...migliore.m, daM: migliore.a.d - i * vasca, aM: migliore.b.d - i * vasca, conArrivo: false }
    } else if (uscita && b && b.d - uscita.d >= 4) {
      nuoto = { ...velocitaTra(uscita, b), daM: uscita.d - i * vasca, aM: vasca, conArrivo: true }
    }
    if (!b && !uscita && !passaggi.length) continue
    vasche.push({
      n: i + 1,
      tempo: b ? b.t - a.t : null,
      media: tempo,
      subacquea: uscita ? { metri: uscita.d - i * vasca, secondi: uscita.t - a.t, ...velocitaTra(a, uscita), conTuffo: i === 0 } : null,
      nuoto,
    })
  }

  // massima: il tratto di nuoto più veloce, solo se lungo almeno 4,5 m e misurato bene
  const nuotati = lista.filter((x) => x.tipo === 'nuoto' && x.aM - x.daM >= 4.5 && x.affidabilita !== 'bassa')
  const massima = nuotati.reduce((m, x) => (!m || x.v > m.v ? x : m), null)

  // nuoto di tutta la prova: metri a nuoto / secondi a nuoto delle vasche che lo hanno
  const conNuoto = vasche.filter((v) => v.nuoto)
  let nuotoTotale = null
  if (conNuoto.length) {
    const metri = conNuoto.reduce((s, v) => s + (v.nuoto.aM - v.nuoto.daM), 0)
    const secondi = conNuoto.reduce((s, v) => s + (v.nuoto.aM - v.nuoto.daM) / v.nuoto.v, 0)
    nuotoTotale = metri / secondi
  }
  const ultimo = muri[muri.length - 1]
  const mediaTotale = via && ultimo ? velocitaTra(via, ultimo) : null

  return { punti: buoni, scartati, tratti: lista, vasche, massima, nuotoTotale, mediaTotale }
}

// Segni che il coach può scegliere quando il nuotatore passa: metri dal muro da cui è partito in quella vasca
export function segniVasca(vasca = 25) {
  if (vasca === 50) return [5, 10, 15, 20, 25, 30, 35, 40, 45]
  return [5, 10, 12.5, 15, 20]
}
