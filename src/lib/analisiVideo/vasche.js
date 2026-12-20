// Scheda delle vasche: dai momenti segnati sul video ai numeri da mostrare in ogni istante.
// I momenti li segna il coach (Via, si muove, bracciata, esce dall'acqua, tocca il muro): quando avremo
// video veri potranno essere proposti dall'app e confrontati con questi.
//
// eventi = {
//   via: s | null, movimento: s | null,
//   muri: [s]               un tocco del muro chiude la vasca
//   bracciate: [s]
//   uscite: [{ t, d }]      testa che esce dall'acqua; d = metri dal muro di PARTENZA (0 … vasca)
//   passaggi: [{ t, m }]    testa che passa un segno; m = metri dal muro da cui è partito in quella vasca
// }
// uscite e passaggi possono avere fonte: 'tracciamento' (proposti dal prototipo e accettati dal coach)

export const eventiVuoti = () => ({ via: null, movimento: null, muri: [], bracciate: [], uscite: [], passaggi: [] })
export const haEventi = (e) => !!e && (e.via !== null || e.movimento !== null || e.muri.length > 0 || e.bracciate.length > 0 || e.uscite.length > 0 || (e.passaggi?.length ?? 0) > 0)

const inOrdine = (xs) => [...xs].sort((a, b) => a - b)

// Mezzo fotogramma di tolleranza: fermando il video sul momento segnato il numero deve già comparire
const EPS = 0.02

// Da quando parte il cronometro: dal Via; se il Via non c'è (nessun segnale nel video), dal primo movimento
export const inizioCronometro = (eventi) => eventi.via ?? eventi.movimento

// Limiti di ogni vasca: la prima parte dal Via (o dal movimento), le altre dal tocco precedente
function limiti(eventi) {
  const via = inizioCronometro(eventi)
  const muri = inOrdine(eventi.muri).filter((t) => via === null || t > via)
  const inizi = [via ?? 0, ...muri]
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
    // senza Via né movimento la prima vasca non ha un inizio vero: niente tempo
    const tempo = k === 0 && inizioCronometro(eventi) === null ? null : a - da
    parziali.push({
      n: k + 1,
      tempo,
      totale: inizioCronometro(eventi) === null ? null : a - inizioCronometro(eventi),
      bracciate: d.bracciate,
      subacquea: d.metri,
      media: tempo > 0 ? vasca / tempo : null,
      fine: a,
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

  // dopo l'ultimo muro non è segnato più niente mentre prima le bracciate sono segnate: è l'arrivo, non
  // l'inizio di un'altra vasca. Se le bracciate non si segnano affatto non si può dire: resta la vasca in corso.
  const da = v[i].da
  const segnate = eventi.bracciate.length > 0
  const arrivato = i > 0 && segnate && v[i].a === Infinity && !eventi.bracciate.some((x) => x > da) && !eventi.uscite.some((u) => u.t > da) && !(eventi.passaggi || []).some((p) => p.t > da)

  const via = inizioCronometro(eventi)
  const partito = via !== null && t >= via - EPS
  const mosso = eventi.movimento !== null && t >= eventi.movimento - EPS
  const fatte = eventi.bracciate.filter((x) => x <= t + EPS)
  return {
    t,
    ultimaBracciata: fatte.length ? fatte[fatte.length - 1] : null,
    reazione: eventi.via !== null && mosso ? eventi.movimento - eventi.via : null,
    cronometro: partito ? Math.max(0, t - via) : null,
    // senza Via il tempo è preso dal primo movimento: non è un tempo di gara
    daMovimento: eventi.via === null && eventi.movimento !== null,
    vasca: arrivato ? i : i + 1,
    arrivato,
    bracciateSegnate: segnate,
    inizioVasca: da,
    bracciate: arrivato ? parziali[parziali.length - 1].bracciate : corrente.bracciate,
    subacquea,
    parziali,
    // media: quella dell'ultima vasca finita (metri della vasca / tempo)
    media: parziali.length ? parziali[parziali.length - 1].media : null,
  }
}

// Aggiunge un momento senza doppioni (due tocchi entro un decimo sono lo stesso) e lascia traccia per "Annulla"
export function segna(eventi, tipo, t, d, fonte) {
  if (tipo === 'via' || tipo === 'movimento') return { ...eventi, [tipo]: t }
  if (tipo === 'uscita') {
    // una sola uscita per vasca: la nuova sostituisce la vecchia
    const v = limiti(eventi).find((x) => t > x.da && t <= x.a)
    const altre = eventi.uscite.filter((u) => !v || u.t <= v.da || u.t > v.a)
    return { ...eventi, uscite: [...altre, fonte ? { t, d, fonte } : { t, d }] }
  }
  if (tipo === 'passaggio') {
    // d = metri dal muro della vasca in corso. Stesso segno ritoccato entro 1 s: vale l'ultimo
    const altri = (eventi.passaggi || []).filter((p) => !(p.m === d && Math.abs(p.t - t) < 1))
    const nuovo = fonte ? { t, m: d, fonte } : { t, m: d }
    return { ...eventi, passaggi: [...altri, nuovo].sort((a, b) => a.t - b.t) }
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

// Velocità più alta fino al secondo t, presa dall'inseguimento del nuotatore. Solo tratti a nuoto (non in
// subacquea) e solo dove la misura è affidabile almeno "media": se non c'è niente di buono → null ("—"),
// mai il picco di una misura sbagliata.
export function velocitaMassima(serie, eventi, t) {
  if (!serie?.t?.length) return null
  const sotto = (x) => {
    const via = inizioCronometro(eventi)
    const inizi = [via ?? -Infinity, ...inOrdine(eventi.muri)]
    return inizi.some((da) => {
      const u = eventi.uscite.filter((e) => e.t > da).sort((p, q) => p.t - q.t)[0]
      return x >= da && x < (u ? u.t : da)
    })
  }
  // se quasi tutto l'inseguimento è poco affidabile, anche i pochi punti "buoni" non sono credibili
  const misurati = serie.v.filter((v) => Number.isFinite(v)).length
  const buoni = serie.v.filter((v, i) => Number.isFinite(v) && (serie.aff?.[i] === 'alta' || serie.aff?.[i] === 'media')).length
  if (!misurati || buoni / misurati < 0.3) return null
  let max = null
  for (let i = 0; i < serie.t.length; i++) {
    const x = serie.t[i], v = serie.v[i]
    if (x > t || !Number.isFinite(v) || v <= 0) continue
    if (serie.aff?.[i] !== 'alta' && serie.aff?.[i] !== 'media') continue
    if (serie.fase?.[i] === 'subacquea' || sotto(x)) continue
    if (max === null || v > max) max = v
  }
  return max
}
