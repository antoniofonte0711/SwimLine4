// Calcolatrice dei tempi: scrivi il tempo di ogni 50 (o i passaggi progressivi del cronometro)
// e ti dice distanza fatta, tempo totale, media al 50 e i passaggi ogni 50 e ogni 100.
// Solo calcoli, niente database: si usa dal "?" in alto, per coach, atleta e genitore.
import { normalizzaTempo, secondiInTempo, tempoInSecondi } from './tempo'

export const PASSO = 50 // il pezzo più piccolo che si calcola: 50 metri

// Il gergo del bordo vasca: "30 basso" = 30"20, "30 e mezzo" = 30"50, "30 alto" = 30"80
export const DECIMI_GERGO = { basso: 0.2, mezzo: 0.5, alto: 0.8 }

// Capisce un tempo scritto in fretta e restituisce i secondi (null se non si capisce).
// Solo numeri: 30 → 30", 305 → 30"5, 3050 → 30"50, 10530 → 1'05"30. Con il gergo: "30 alto", "30 e mezzo", "1'02 basso".
// Con i segni: 30,5 · 30.80 · 1'02"30 · 1:02.30 come nel resto dell'app.
export function leggiTempo(testo) {
  let s = String(testo || '').trim().toLowerCase().replace(/\s+/g, ' ')
  if (!s) return null
  const gergo = s.match(/^(.*?)\s*(?:e\s+)?(basso|mezzo|alto)$/)
  if (gergo) {
    const base = leggiTempo(gergo[1])
    if (base === null || base % 1 !== 0) return null // "30,5 alto" non ha senso
    return Math.round((base + DECIMI_GERGO[gergo[2]]) * 100) / 100
  }
  s = s.replace(/\s/g, '')
  if (/^\d{3}$/.test(s)) s = `${s.slice(0, 2)},${s[2]}` // 305 = 30"5 (per un 50 nessuno fa 3'05")
  else if (/^\d{4}$/.test(s)) s = `${s.slice(0, 2)},${s.slice(2)}` // 3050 = 30"50
  else if (/^\d{1,2}'[0-5]\d"?$/.test(s)) s = `${s.replace('"', '')}"00` // 1'02 = 1'02"00
  const sec = tempoInSecondi(normalizzaTempo(s))
  return sec && sec > 0 ? sec : null
}

const arrotonda = (x) => Math.round(x * 100) / 100

// Dai tempi scritti ai tempi di ogni 50.
// modo 'giro': ogni tempo è un 50 da solo; modo 'progressivo': passaggi del cronometro (30"5, 1'01"3, ...).
// Restituisce { giri: [secondi], errore }
export function tempiDeiGiri(secondi, modo = 'giro') {
  if (modo !== 'progressivo') return { giri: secondi.map(arrotonda), errore: '' }
  const giri = []
  for (let i = 0; i < secondi.length; i++) {
    const prima = i ? secondi[i - 1] : 0
    if (secondi[i] <= prima) return { giri: [], errore: `Il passaggio ai ${(i + 1) * PASSO} m deve essere più alto di quello prima.` }
    giri.push(arrotonda(secondi[i] - prima))
  }
  return { giri, errore: '' }
}

// Tutti i numeri della calcolatrice a partire dai tempi di ogni 50 (in secondi)
export function calcola(giri) {
  if (!giri.length) return null
  const totale = arrotonda(giri.reduce((a, g) => a + g, 0))
  let somma = 0
  const passaggi = giri.map((g, i) => {
    somma = arrotonda(somma + g)
    return { metri: (i + 1) * PASSO, giro: g, progressivo: somma }
  })
  const veloce = Math.min(...giri)
  const lento = Math.max(...giri)
  // ogni 100: due 50 insieme (l'ultimo 50 da solo non fa un 100)
  const cento = []
  for (let i = 1; i < giri.length; i += 2) cento.push({ metri: (i + 1) * PASSO, tempo: arrotonda(giri[i - 1] + giri[i]), progressivo: passaggi[i].progressivo })
  // prima metà contro seconda metà (solo se i 50 sono pari): dice se hai tenuto o sei calato
  let meta = null
  if (giri.length >= 2 && giri.length % 2 === 0) {
    const a = arrotonda(giri.slice(0, giri.length / 2).reduce((x, y) => x + y, 0))
    const b = arrotonda(totale - a)
    meta = { prima: a, seconda: b, differenza: arrotonda(b - a) }
  }
  return {
    distanza: giri.length * PASSO,
    totale,
    media: arrotonda(totale / giri.length),
    veloce,
    lento,
    scarto: arrotonda(lento - veloce),
    passaggi,
    cento,
    meta,
  }
}

// Formati per lo schermo: 30"50, 1'01"30; la differenza con il segno: +0"80, −1"20
export const t = (sec) => secondiInTempo(sec)
export const differenza = (sec) => (sec === 0 ? '0"00' : `${sec > 0 ? '+' : '−'}${secondiInTempo(Math.abs(sec))}`)
export const distanzaTesto = (m) => (m >= 1000 ? `${String(m / 1000).replace('.', ',')} km` : `${m} m`)
