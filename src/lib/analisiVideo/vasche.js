// Scheda delle vasche: dai momenti segnati sul video ai numeri da mostrare in ogni istante.
// I momenti li segna il coach (Via, si muove, bracciata, esce dall'acqua, tocca il muro): quando avremo
// video veri potranno essere proposti dall'app e confrontati con questi.
//
// eventi = {
//   via: s | null, movimento: s | null,
//   muri: [s]               un tocco del muro chiude la vasca
//   bracciate: [s]
//   uscite: [{ t, d }]      testa che esce dall'acqua; d = metri dal muro di PARTENZA (0 … vasca)
// }

export const eventiVuoti = () => ({ via: null, movimento: null, muri: [], bracciate: [], uscite: [] })
export const haEventi = (e) => !!e && (e.via !== null || e.movimento !== null || e.muri.length > 0 || e.bracciate.length > 0 || e.uscite.length > 0)

const inOrdine = (xs) => [...xs].sort((a, b) => a - b)

// Mezzo fotogramma di tolleranza: fermando il video sul momento segnato il numero deve già comparire
const EPS = 0.02

// Limiti di ogni vasca: la prima parte dal Via, le altre dal tocco precedente
function limiti(eventi) {
  const muri = inOrdine(eventi.muri).filter((t) => eventi.via === null || t > eventi.via)
  const inizi = [eventi.via ?? 0, ...muri]
  return inizi.map((da, i) => ({ da, a: i < muri.length ? muri[i] : Infinity }))
}

function datiVasca(eventi, { da, a }, indice, vasca, fino) {
  const bracciate = eventi.bracciate.filter((t) => t > da && t <= Math.min(a, fino) + EPS).length
  const uscita = eventi.uscite.filter((u) => u.t > da && u.t <= a).sort((p, q) => p.t - q.t)[0] || null
  // nelle vasche dispari (2ª, 4ª…) si parte dal muro opposto
  const muro = indice % 2 === 0 ? 0 : vasca
  return { bracciate, uscita, muro, metri: uscita ? Math.abs(uscita.d - muro) : null }
}

// Tutto quello che si vede al secondo t del video
export function schedaAl(eventi, t, vasca = 25) {
  const v = limiti(eventi)
  let i = 0
  while (i + 1 < v.length && v[i].a <= t + EPS) i++

  const parziali = []
  for (let k = 0; k < v.length; k++) {
    const { da, a } = v[k]
    if (!(a <= t + EPS)) break
    const d = datiVasca(eventi, v[k], k, vasca, a)
    // senza il Via la prima vasca non ha un inizio vero: niente tempo
    const tempo = k === 0 && eventi.via === null ? null : a - da
    parziali.push({
      n: k + 1,
      tempo,
      totale: eventi.via === null ? null : a - eventi.via,
      bracciate: d.bracciate,
      subacquea: d.metri,
      media: tempo > 0 ? vasca / tempo : null,
    })
  }

  const corrente = datiVasca(eventi, v[i], i, vasca, t)
  let subacquea = null
  if (corrente.uscita && t >= v[i].da - EPS) {
    const finita = t >= corrente.uscita.t - EPS
    // prima dell'uscita la linea cresce a velocità uniforme: è un'animazione, il numero misurato è quello finale
    const quota = finita ? 1 : Math.max(0, Math.min(1, (t - v[i].da) / (corrente.uscita.t - v[i].da)))
    const arrivo = corrente.muro + (corrente.uscita.d - corrente.muro) * quota
    subacquea = { finita, metri: Math.abs(arrivo - corrente.muro), muro: corrente.muro, arrivo }
  }

  // dopo l'ultimo muro non è segnato più niente: è l'arrivo, non l'inizio di un'altra vasca
  const da = v[i].da
  const arrivato = i > 0 && v[i].a === Infinity && !eventi.bracciate.some((x) => x > da) && !eventi.uscite.some((u) => u.t > da)

  const partito = eventi.via !== null && t >= eventi.via - EPS
  const mosso = eventi.movimento !== null && t >= eventi.movimento - EPS
  return {
    reazione: eventi.via !== null && mosso ? eventi.movimento - eventi.via : null,
    cronometro: partito ? Math.max(0, t - eventi.via) : null,
    vasca: arrivato ? i : i + 1,
    arrivato,
    inizioVasca: da,
    bracciate: arrivato ? parziali[parziali.length - 1].bracciate : corrente.bracciate,
    subacquea,
    parziali,
    // media: quella dell'ultima vasca finita (metri della vasca / tempo)
    media: parziali.length ? parziali[parziali.length - 1].media : null,
  }
}

// Aggiunge un momento senza doppioni (due tocchi entro un decimo sono lo stesso) e lascia traccia per "Annulla"
export function segna(eventi, tipo, t, d) {
  if (tipo === 'via' || tipo === 'movimento') return { ...eventi, [tipo]: t }
  if (tipo === 'uscita') {
    // una sola uscita per vasca: la nuova sostituisce la vecchia
    const v = limiti(eventi).find((x) => t > x.da && t <= x.a)
    const altre = eventi.uscite.filter((u) => !v || u.t <= v.da || u.t > v.a)
    return { ...eventi, uscite: [...altre, { t, d }] }
  }
  const campo = tipo === 'muro' ? 'muri' : 'bracciate'
  if (eventi[campo].some((x) => Math.abs(x - t) < 0.1)) return eventi
  return { ...eventi, [campo]: inOrdine([...eventi[campo], t]) }
}

// 74.329 -> "1'14\"33"; 9.4 -> "9\"40"
export function scriviCronometro(s) {
  if (!Number.isFinite(s)) return '—'
  const c = Math.round(Math.abs(s) * 100)
  const min = Math.floor(c / 6000)
  const sec = Math.floor((c % 6000) / 100)
  const cent = String(c % 100).padStart(2, '0')
  const segno = s < 0 && c > 0 ? '−' : ''
  return min ? `${segno}${min}'${String(sec).padStart(2, '0')}"${cent}` : `${segno}${sec}"${cent}`
}

// Riferimenti da toccare sul video, partendo dal muro di partenza
export function riferimenti(vasca = 25) {
  return [
    { d: 0, lato: 0, testo: 'il muro di partenza, sulla corda dietro' },
    { d: 5, lato: 0, testo: 'il segno dei 5 m' },
    { d: vasca / 2, lato: 0, testo: 'la metà vasca' },
    { d: vasca - 5, lato: 0, testo: 'il segno dei 5 m dall\'altra parte' },
    { d: vasca, lato: 0, testo: 'il muro opposto' },
    // due tocchi sulla corda davanti: così la prospettiva della corsia è giusta
    { d: 0, lato: 1, testo: 'il muro di partenza, sulla corda DAVANTI' },
    { d: vasca, lato: 1, testo: 'il muro opposto, sulla corda DAVANTI' },
  ]
}
