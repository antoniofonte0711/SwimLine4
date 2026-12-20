// Gara "australiana" interna (regolamento del 20/12/2026: 20 atleti, 5 corsie). Solo calcoli, niente schermo né database.
// Appena un turno ha tutti i tempi si crea da solo quello dopo. Correggere un tempo aggiorna i turni dopo solo se
// nessuno li ha ancora nuotati: quelli con almeno un tempo scritto non si rimescolano mai da soli.
import { tempoInSecondi } from './tempo'

export const MASSIMO = 20
export const MINIMO = 12
export const NP = 'NP' // non partito, ritirato o squalificato: vale come ultimo
const LETTERE = ['A', 'B', 'C', 'D']
// Dal più veloce: al centro, poi alternando (5 corsie)
const CORSIE = [3, 4, 2, 5, 1]

export const TURNI = ['t1', 't2', 't3', 'rip', 't4']
export const FINALI = { arg: ['arg1', 'arg2', 'arg3', 'arg4'], oro: ['oro1', 'oro2', 'oro3', 'oro4'] }
const TUTTE = [...TURNI, ...FINALI.arg, ...FINALI.oro]
const eFinale = (fase) => /^(arg|oro)\d$/.test(fase)

export function nomeFase(fase) {
  if (eFinale(fase)) return `Finale ${fase.startsWith('oro') ? 'Oro' : 'Argento'}, giro ${fase.slice(3)}`
  return { t1: 'Turno 1', t2: 'Turno 2', t3: 'Turno 3', rip: 'Ripescaggio', t4: 'Turno 4' }[fase]
}
export function nomeBatteria(fase, i) {
  if (fase === 't1') return `Batteria ${i + 1}`
  return fase === 'rip' || eFinale(fase) ? nomeFase(fase) : `Batteria ${LETTERE[i]}`
}

// Le gare da estrarre, una per turno (foglio di Stefano)
export const PROVE = ['25 Stile libero', '25 Dorso', '25 Rana', '25 Delfino', '25 Subacquea', '25 Gambe stile libero',
  '50 Stile libero', '50 Dorso', '50 Rana', '50 Delfino', '50 Dorso/Rana', '50 Rana/Stile libero', '50 Delfino/Dorso', '50 Stile libero/Delfino']
export const provaDi = (s, fase) => s.prove?.[fase] || ''
// Estrae a caso una gara non ancora nuotata in questa australiana (finite tutte, si riparte da capo)
export function estrai(s, caso = Math.random) {
  const usate = Object.values(s.prove || {})
  const libere = PROVE.filter((p) => !usate.includes(p))
  const da = libere.length ? libere : PROVE
  return da[Math.floor(caso() * da.length)]
}

export const statoVuoto = (atleti = []) => ({ atleti, batterie: {}, tempi: {}, spareggi: {}, ritirati: {} })

// I turni che dipendono da questo (vanno rifatti se lui viene rifatto)
function dopo(fase) {
  if (eFinale(fase)) return FINALI[fase.slice(0, 3)].filter((f) => f > fase)
  return TUTTE.slice(TUTTE.indexOf(fase) + 1)
}

export const tempoDi = (s, fase, id) => s.tempi[fase]?.[id] || (s.ritirati[id] ? NP : '')
export const corsiaDi = (posto) => CORSIE[posto]
const centesimi = (t) => { const x = tempoInSecondi(t); return x === null ? null : Math.round(x * 100) }

// Dal primo all'ultimo. NP in fondo; a pari tempo vale lo spareggio deciso dal coach, poi l'ordine di partenza
export function classifica(s, fase, ids) {
  const val = (id) => { const t = tempoDi(s, fase, id); return t === NP ? 1e9 : centesimi(t) ?? 1e8 }
  const sp = (id) => s.spareggi[fase]?.[id] ?? 99
  return ids.map((id, i) => [id, i]).sort((a, b) => val(a[0]) - val(b[0]) || sp(a[0]) - sp(b[0]) || a[1] - b[1]).map(([id]) => id)
}

const nonPartiti = (s, fase, ids) => ids.filter((id) => tempoDi(s, fase, id) === NP)

// Dopo quali posti la classifica decide qualcosa: un pari tempo conta solo a cavallo di questi
function confini(s, fase, i, ids) {
  if (eFinale(fase)) return nonPartiti(s, fase, ids).length ? [] : [ids.length - 1]
  return {
    t1: [5, 10, 15],
    t2: [[4], [1, 4], [1, 4], [1]][i],
    t3: [[3], [3, 4], [1, 4], [1, 4]][i],
    rip: [1, 2, 3],
    t4: [[3], [2], [3], [2]][i],
  }[fase]
}

// Gruppi a pari tempo che il coach deve mettere in ordine prima di andare avanti
export function pariDaDecidere(s, fase) {
  const batterie = s.batterie[fase]
  if (!batterie) return []
  // il Turno 1 ha una classifica sola per tutti
  const gruppi = fase === 't1' ? [batterie.flat()] : batterie
  return gruppi.flatMap((ids, i) => {
    const ord = classifica(s, fase, ids)
    const fuori = []
    for (let a = 0; a < ord.length;) {
      const t = tempoDi(s, fase, ord[a])
      let b = a + 1
      while (b < ord.length && t && t !== NP && centesimi(tempoDi(s, fase, ord[b])) === centesimi(t)) b++
      const gruppo = ord.slice(a, b)
      if (b - a > 1 && confini(s, fase, i, ids).some((c) => c > a && c < b)
        && gruppo.some((id) => s.spareggi[fase]?.[id] == null)) fuori.push(gruppo)
      a = b
    }
    return fuori
  })
}

export const mancanti = (s, fase) => (s.batterie[fase] || []).flat().filter((id) => !tempoDi(s, fase, id))
export const completa = (s, fase) => !!s.batterie[fase] && !mancanti(s, fase).length && !pariDaDecidere(s, fase).length

// Chi resta dopo un giro di finale: esce l'ultimo. Se qualcuno non è partito esce lui (o loro) e gli altri vanno avanti
export function superstiti(s, fase) {
  const ids = classifica(s, fase, s.batterie[fase][0])
  const np = nonPartiti(s, fase, ids)
  if (!np.length) return ids.slice(0, -1)
  const restano = ids.filter((id) => !np.includes(id))
  return restano.length ? restano : ids.slice(0, 1)
}

const classifiche = (s, fase) => s.batterie[fase].map((ids) => classifica(s, fase, ids))
const pieni = (ids) => ids.filter(Boolean)
const stessi = (a, b) => a.length === b.length && a.every((id) => b.includes(id))

// Le batterie del turno, calcolate dai risultati di quelli prima. null = non si può ancora creare
export function componi(s, fase) {
  if (eFinale(fase)) {
    const n = Number(fase.slice(3))
    if (n === 1) {
      if (!completa(s, 't4')) return null
      const [a, b, c, d] = classifiche(s, 't4').map((ids) => ids.filter((id) => tempoDi(s, 't4', id) !== NP))
      const ids = fase === 'oro1' ? [...a.slice(0, 3), ...b.slice(0, 2)] : [...c.slice(0, 3), ...d.slice(0, 2)]
      return ids.length ? [ids] : null
    }
    const prima = fase.slice(0, 3) + (n - 1)
    if (!completa(s, prima)) return null
    const ids = superstiti(s, prima)
    return ids.length > 1 ? [ids] : null
  }
  const prima = TURNI[TURNI.indexOf(fase) - 1]
  if (!prima || !completa(s, prima)) return null
  if (fase === 't2') {
    const ord = classifica(s, 't1', s.batterie.t1.flat())
    return LETTERE.map((_, i) => ord.slice(i * 5, i * 5 + 5))
  }
  if (fase === 't3') {
    const g = classifiche(s, 't2')
    const n = g.map((x) => [...x])
    // scambi: l'ultimo di una batteria con il primo di quella sotto
    for (let i = 0; i < 3; i++) if (g[i].length === 5 && g[i + 1].length) { n[i][4] = g[i + 1][0]; n[i + 1][0] = g[i][4] }
    return n
  }
  const [a, b, c, d] = classifiche(s, 't3')
  const ripescati = pieni([a[3], a[4], b[3], c[0], d[0]])
  if (fase === 'rip') return [ripescati]
  // Turno 3 corretto dopo il ripescaggio: prima va rifatto quello, o qualcuno finirebbe in due batterie
  if (!stessi(ripescati, s.batterie.rip[0])) return null
  const r = classifica(s, 'rip', s.batterie.rip[0])
  return [
    pieni([a[0], a[1], a[2], r[0]]),
    pieni([b[0], b[1], b[2], r[1]]),
    pieni([b[4], c[1], c[2], c[3], r[2]]),
    pieni([d[1], d[2], d[3], r[3], r[4]]),
  ]
}

// I turni che il coach può creare adesso
export const daCreare = (s) => TUTTE.filter((f) => f !== 't1' && !s.batterie[f] && componi(s, f))
// Il ripescaggio già nuotato non va più con il Turno 3 (corretto dopo)
export const ripescaggioDaRifare = (s) => !!s.batterie.rip && !s.batterie.t4 && completa(s, 't3') && !stessi(componi(s, 'rip')[0], s.batterie.rip[0])

// I turni creati e non ancora finiti
export const inCorso = (s) => TUTTE.filter((f) => s.batterie[f] && !completa(s, f))

export function vincitore(s, finale) {
  const ultima = [...FINALI[finale]].reverse().find((f) => s.batterie[f])
  if (!ultima) return null
  const soli = s.batterie[ultima][0]
  if (soli.length === 1) return soli[0]
  if (!completa(s, ultima)) return null
  const restano = superstiti(s, ultima)
  return restano.length === 1 ? restano[0] : null
}

// Cosa succede a chi è arrivato in questa posizione (0 = primo). '' finché il turno non è finito
export function esito(s, fase, i, id) {
  if (!completa(s, fase)) return ''
  if (eFinale(fase)) {
    if (!superstiti(s, fase).includes(id)) return 'Eliminato'
    return vincitore(s, fase.slice(0, 3)) === id ? 'Vince' : 'Passa'
  }
  if (fase === 't1') return `Batteria ${LETTERE[Math.floor(classifica(s, 't1', s.batterie.t1.flat()).indexOf(id) / 5)]}`
  const p = classifica(s, fase, s.batterie[fase][i]).indexOf(id)
  if (fase === 't2') {
    if (i > 0 && p === 0) return `Sale in ${LETTERE[i - 1]}`
    if (i < 3 && p === 4 && s.batterie.t2[i + 1].length) return `Scende in ${LETTERE[i + 1]}`
    return `Resta in ${LETTERE[i]}`
  }
  if (fase === 't3') {
    if (i >= 2 && p === 4) return 'Eliminato'
    if ((i === 0 && p >= 3) || (i === 1 && p === 3) || (i >= 2 && p === 0)) return 'Ripescaggio'
    return `Turno 4, batteria ${i === 1 && p === 4 ? 'C' : LETTERE[i]}`
  }
  if (fase === 'rip') return `Turno 4, batteria ${['A', 'B', 'C', 'D', 'D'][p]}`
  if (tempoDi(s, 't4', id) === NP || p >= [3, 2, 3, 2][i]) return 'Eliminato'
  return i < 2 ? 'Finale Oro' : 'Finale Argento'
}

// Tutta la strada di un atleta, turno per turno
export const percorso = (s, id) => TUTTE.flatMap((fase) => {
  const i = (s.batterie[fase] || []).findIndex((ids) => ids.includes(id))
  if (i < 0) return []
  const ids = s.batterie[fase][i]
  return [{ fase, batteria: i, corsia: corsiaDi(ids.indexOf(id)), tempo: tempoDi(s, fase, id),
    posto: ids.every((x) => tempoDi(s, fase, x)) ? classifica(s, fase, ids).indexOf(id) + 1 : null, esito: esito(s, fase, i, id) }]
})

// Classifica di una finale, dal vincitore al primo uscito (solo chi ha già un posto sicuro)
export function arriviFinale(s, finale) {
  const usciti = []
  FINALI[finale].forEach((f) => {
    if (!completa(s, f)) return
    const restano = superstiti(s, f)
    usciti.unshift(...classifica(s, f, s.batterie[f][0]).filter((id) => !restano.includes(id)))
  })
  const v = vincitore(s, finale)
  return v ? [v, ...usciti.filter((id) => id !== v)] : usciti
}

// Sorteggio: batterie il più possibile pari (18 atleti = 5, 5, 4, 4)
export function sorteggia(atleti, caso = Math.random) {
  const ids = atleti.map((a) => a.id)
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(caso() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]] }
  const b = [[], [], [], []]
  ids.forEach((id, i) => b[i % 4].push(id))
  return b
}

const iniziato = (s, fase) => Object.keys(s.tempi[fase] || {}).length > 0

// Passaggio di livello automatico: dopo una modifica crea i turni diventati pronti e aggiorna quelli non ancora nuotati
function avanza(prima, s) {
  for (const f of TUTTE.slice(1)) {
    const nuove = componi(s, f)
    if (!s.batterie[f]) {
      if (nuove) s = { ...s, batterie: { ...s.batterie, [f]: nuove } }
    } else if (!iniziato(s, f) && JSON.stringify(componi(prima, f)) !== JSON.stringify(nuove)) {
      s = { ...s, batterie: nuove ? { ...s.batterie, [f]: nuove } : senza(s.batterie, [f]), spareggi: senza(s.spareggi, [f]) }
    }
  }
  return s
}

const senza = (oggetto, chiavi) => Object.fromEntries(Object.entries(oggetto || {}).filter(([k]) => !chiavi.includes(k)))

// Ogni modifica è un'azione: se due persone scrivono insieme, o manca la rete, si riapplica sull'ultima versione salvata
export function applica(s, a) {
  const dopoAzione = modifica(s, a)
  return dopoAzione !== s && ['tempo', 'spareggio', 'ritira', 'aggiungi'].includes(a.tipo) ? avanza(s, dopoAzione) : dopoAzione
}

function modifica(s, a) {
  const { fase } = a
  switch (a.tipo) {
    case 'iscritti': return s.batterie.t1 ? s : statoVuoto(a.atleti)
    case 'crea': {
      // due telefoni che creano lo stesso turno: vale il primo, i tempi già scritti non si perdono
      if (s.batterie[fase] && !a.rifai) return s
      const via = [fase, ...dopo(fase)]
      return { ...s, batterie: { ...senza(s.batterie, via), [fase]: a.batterie }, tempi: senza(s.tempi, via), spareggi: senza(s.spareggi, via) }
    }
    case 'annulla': {
      const via = [fase, ...dopo(fase)]
      return { ...s, batterie: senza(s.batterie, via), tempi: senza(s.tempi, via), spareggi: senza(s.spareggi, via) }
    }
    case 'tempo': {
      if (!s.batterie[fase]?.flat().includes(a.id)) return s
      const t = { ...s.tempi[fase] }
      if (a.valore) t[a.id] = a.valore
      else delete t[a.id]
      // un tempo cambiato rimette in discussione gli spareggi di quel turno
      return { ...s, tempi: { ...s.tempi, [fase]: t }, spareggi: senza(s.spareggi, [fase]) }
    }
    case 'spareggio':
      return { ...s, spareggi: { ...s.spareggi, [fase]: { ...s.spareggi[fase], ...Object.fromEntries(a.ordine.map((id, i) => [id, i])) } } }
    case 'prova': return { ...s, prove: a.testo ? { ...s.prove, [a.fase]: String(a.testo).slice(0, 40) } : senza(s.prove || {}, [a.fase]) }
    case 'ritira': return { ...s, ritirati: a.si ? { ...s.ritirati, [a.id]: true } : senza(s.ritirati, [a.id]) }
    case 'scambia': {
      const b = s.batterie[fase]
      if (!b || !b.flat().includes(a.a) || !b.flat().includes(a.b)) return s
      return { ...s, batterie: { ...s.batterie, [fase]: b.map((ids) => ids.map((id) => (id === a.a ? a.b : id === a.b ? a.a : id))) } }
    }
    case 'aggiungi': { // chi arriva in ritardo, durante il Turno 1
      if (!s.batterie.t1 || iniziato(s, 't2') || s.atleti.length >= MASSIMO || s.atleti.some((x) => x.id === a.atleta.id)) return s
      const corta = s.batterie.t1.reduce((m, ids, i, t) => (ids.length < t[m].length ? i : m), 0)
      return { ...s, atleti: [...s.atleti, a.atleta], batterie: { ...s.batterie, t1: s.batterie.t1.map((ids, i) => (i === corta ? [...ids, a.atleta.id] : ids)) } }
    }
    default: return s
  }
}
