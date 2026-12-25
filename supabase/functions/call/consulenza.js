// Consulenza pagata: prima si tengono gli orari in calendario, poi il pagamento li conferma. Senza database:
// ogni orario è un evento "Da pagare" con i dati di chi prenota; alla conferma diventa la call con l'invito.
import { chiuso, istante, ORE, prenotabile } from './orari.js'
import { icsCall } from './icloud.js'

export const ATTESA_MIN = 30
const SCADUTE_DOPO = 25 * 36e5 // la pagina di Stripe vale 24 ore: dopo si può buttare
const MASSIMO_IN_ATTESA = 12 // contro chi riempisse il calendario senza pagare

// Le stesse scelte di src/lib/presentazione.js: quante call e di quante ore
export const SCELTE = {
  ore1: { quante: 1, ore: 1 }, ore2: { quante: 1, ore: 2 }, ore3: { quante: 1, ore: 3 },
  call2: { quante: 2, ore: 1 }, call3: { quante: 3, ore: 1 }, call4: { quante: 4, ore: 1 },
}
export const oreTotali = (scelta) => SCELTE[scelta] && SCELTE[scelta].quante * SCELTE[scelta].ore

// null se gli orari chiesti non vanno bene per quella scelta
export function orariScelti(scelta, slot, adesso = Date.now()) {
  const s = SCELTE[scelta]
  if (!s || !Array.isArray(slot) || slot.length !== s.quante) return null
  const lista = slot.map((x) => ({ giorno: String(x?.giorno), ora: Number(x?.ora) }))
  const validi = lista.every(({ giorno, ora }) => prenotabile(giorno, ora, adesso) && ORE.includes(ora + s.ore - 1))
  const giorni = lista.map((x) => Date.parse(x.giorno))
  const diversi = new Set(lista.map((x) => `${x.giorno}|${x.ora}`)).size === lista.length
  return validi && diversi && Math.max(...giorni) - Math.min(...giorni) < 7 * 864e5 ? lista : null
}

const evento = ({ id, n, scelta, giorno, ora, dati, organizzatore, link, attesa, prova }) => {
  const { nome, email, squadra, telefono } = dati
  const inizio = istante(giorno, ora)
  const s = SCELTE[scelta]
  const cosa = s.quante > 1 ? `call ${n + 1} di ${s.quante}` : `${s.ore} ${s.ore === 1 ? 'ora' : 'ore'}`
  return icsCall({
    id: `${id}-${n}`, inizio, fine: inizio + s.ore * 36e5,
    titolo: `${attesa ? 'Da pagare · ' : prova ? 'PROVA · ' : ''}Consulenza SwimLine4 (${cosa}) · ${squadra} · ${nome}`,
    descrizione: `Consulenza SwimLine4, ${cosa}.\n\n${nome} — ${squadra}\nEmail: ${email}${telefono ? `\nTelefono: ${telefono}` : ''}${link && !attesa ? `\n\nPer collegarti: ${link}` : ''}`,
    organizzatore, email, nome,
    invito: !attesa,
    extra: { PREN: id, SCELTA: scelta, NOME: nome, SQUADRA: squadra, TELEFONO: telefono, GIORNO: giorno, ORA: String(ora), N: String(n), ...(attesa ? { ATTESA: String(attesa) } : {}) },
  })
}

// Tiene gli orari. Torna { id } oppure { errore, status }
// prima: la prenotazione non pagata di chi ci riprova, che questa sostituisce. Il numero lo sa solo il suo telefono:
// con la sola email chiunque poteva cancellare gli orari tenuti da un altro.
export async function tieni({ icloud, elenco, tutti, dati, scelta, slot, organizzatore, id, prima, adesso = Date.now() }) {
  const lista = orariScelti(scelta, slot, adesso)
  if (!lista) return { errore: 'dati', status: 400 }
  // l'attesa di chi ci riprova e quelle vecchie si buttano (solo alla fine); le altre contano per il limite
  const butta = tutti.filter((e) => e.attesa && ((prima && e.pren === prima) || e.attesa < adesso - SCADUTE_DOPO))
  const restano = tutti.filter((e) => !butta.includes(e))
  if (restano.filter((e) => e.attesa > adesso).length + lista.length > MASSIMO_IN_ATTESA) return { errore: 'troppe', status: 429 }
  const minuti = SCELTE[scelta].ore * 60
  if (lista.some(({ giorno, ora }) => chiuso(giorno, ora, restano, minuti, adesso))) return { errore: 'occupato', status: 409 }
  for (const [n, { giorno, ora }] of lista.entries()) {
    const ics = evento({ id, n, scelta, giorno, ora, dati, organizzatore, attesa: adesso + ATTESA_MIN * 60000 })
    if (!(await icloud.crea(icloud.perLeCall(elenco), `${id}-${n}`, ics))) return { errore: 'occupato', status: 409 }
  }
  for (const e of butta) await icloud.cancella(e.url)
  return { id }
}

// Il pagamento è arrivato: gli orari diventano call, con l'invito. ore = quelle pagate. Si può ripetere.
export async function conferma({ icloud, tutti, id, ore, organizzatore, link, prova, adesso = Date.now() }) {
  const miei = tutti.filter((e) => e.pren === id)
  if (!miei.length) return { errore: 'non_trovata', status: 404 }
  if (oreTotali(miei[0].scelta) !== ore) return { errore: 'importo', status: 409 }
  // pagato dopo la mezz'ora: se nel frattempo l'orario è andato a un altro non si scrive sopra
  const altri = tutti.filter((e) => e.pren !== id)
  if (miei.some((e) => e.attesa && e.attesa <= adesso && chiuso(e.giorno, e.ora, altri, SCELTE[e.scelta].ore * 60, adesso))) {
    return { errore: 'occupato', status: 409 }
  }
  for (const e of miei.filter((x) => x.attesa)) {
    const ics = evento({
      id, n: e.n, scelta: e.scelta, giorno: e.giorno, ora: e.ora, organizzatore, link, prova,
      dati: { nome: e.nome, email: e.email, squadra: e.squadra, telefono: e.telefono },
    })
    await icloud.cambia(e.url, ics)
  }
  return { ok: true }
}

// Per la pagina dopo il pagamento: solo quando, mai chi
export function stato(tutti, id) {
  const miei = tutti.filter((e) => e.pren === id).sort((a, b) => a.da - b.da)
  return {
    confermata: miei.length > 0 && miei.every((e) => !e.attesa),
    quando: miei.map((e) => ({ giorno: e.giorno, ora: e.ora, ore: SCELTE[e.scelta]?.ore })),
  }
}
