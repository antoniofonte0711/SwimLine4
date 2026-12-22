// Cronometro del coach: cosa resta sul telefono. Sta a parte dal motore perché serve anche a Oggi e all'uscita dall'account.
// libero (un tocco parte, un tocco arriva): non c'è un VIA di corsia, conta il primo atleta partito
export const iniziata = (c) => !!c && (c.libero ? !!c.partito : c.partenze[0] !== null)
export const finito = (c, id) => c.atleti[id].fuori || c.atleti[id].passo >= c.passi.length

// Tempi presi o corretti e non ancora mandati: { 'riga-casella': tempo } ('' = tempo tolto)
export function daSalvare(a) {
  return Object.fromEntries(Object.entries(a.tempi).filter(([k, t]) => t !== (a.salvati[k] ?? '')))
}

// ---------- La sessione sul telefono ----------
// Tutto resta sul telefono finché non è salvato nel database: chiudere l'app o perdere la rete in piscina non fa perdere tempi.
const PREFISSO = 'swimline4:cronometro:'
const chiaveSessione = (squadraId, giorno) => `${PREFISSO}${squadraId}:${giorno}`
const chiaveCorsie = (squadraId) => `swimline4:corsie:${squadraId}`
const leggi = (k) => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }
// false = il telefono non ha tenuto la copia (memoria piena o navigazione privata): la pagina lo dice
const scrivi = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } }

export const leggiSessione = (squadraId, giorno) => leggi(chiaveSessione(squadraId, giorno))
export const scriviSessione = (s) => scrivi(chiaveSessione(s.squadraId, s.giorno), s)
export const leggiCorsie = (squadraId) => leggi(chiaveCorsie(squadraId))
export const scriviCorsie = (squadraId, dati) => scrivi(chiaveCorsie(squadraId), dati)

// Tutti i tempi non ancora mandati: { atleta: [{ nuovi, stile }] }
// soloFiniti: solo chi ha finito il lavoro (il salvataggio automatico aspetta la fine, così l'atleta riceve un avviso solo)
export function inSospeso(sessione, soloFiniti = false) {
  const fuori = {}
  Object.values(sessione?.blocchi || {}).forEach((b) => Object.values(b.corsie || {}).forEach((c) => {
    Object.entries(c.atleti).forEach(([id, a]) => {
      const nuovi = daSalvare(a)
      if (!Object.keys(nuovi).length || (soloFiniti && !finito(c, id))) return
      // nei lavori "A scelta" ogni blocco può avere uno stile diverso: si scrive un pezzo alla volta
      ;(fuori[id] ||= []).push({ nuovi, stile: a.stile || b.stile })
    })
  }))
  return fuori
}
export const quantiInSospeso = (s) => Object.keys(inSospeso(s)).length
export const sessioneIniziata = (s) => Object.values(s?.blocchi || {}).some((b) => Object.values(b.corsie || {}).some(iniziata))

const sessioni = () => {
  try { return Object.keys(localStorage).filter((k) => k.startsWith(PREFISSO)).map((k) => [k, leggi(k)]) } catch { return [] }
}
// Giorni con tempi rimasti sul telefono (per avvisare il coach in Oggi)
export const giorniInSospeso = (squadraId) =>
  sessioni().filter(([, s]) => s?.squadraId === squadraId && quantiInSospeso(s)).map(([, s]) => s.giorno).sort()
// Toglie le sessioni già mandate (tranne quella del giorno indicato); tutte = anche quelle da mandare
export function pulisciSessioni({ tranne, tutte = false } = {}) {
  sessioni().forEach(([k, s]) => {
    if (tutte || (s?.giorno !== tranne && !quantiInSospeso(s))) try { localStorage.removeItem(k) } catch { /* memoria non disponibile */ }
  })
}
