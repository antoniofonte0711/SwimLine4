import { URL_CALL } from './presentazione'
import { CONTATTO } from './privacy'

// Orari impegnati nel calendario, letti dalla funzione "call"
export async function orariChiusi() {
  const r = await fetch(URL_CALL)
  if (!r.ok) throw new Error('non_disponibile')
  return new Set((await r.json()).chiusi)
}

// Con "scelta" (consulenza a pagamento) torna il numero della prenotazione da confermare pagando.
// Errori possibili (nel messaggio): occupato, troppe, dati, non_disponibile
export async function prenotaCall(dati) {
  const r = await fetch(URL_CALL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dati) })
  const corpo = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(corpo.errore || 'non_disponibile')
  return corpo.prenotazione
}

// { confermata, quando: [{ giorno, ora, ore }] }
export async function statoPrenotazione(id) {
  const r = await fetch(`${URL_CALL}?pren=${encodeURIComponent(id)}`)
  if (!r.ok) throw new Error('non_disponibile')
  return r.json()
}

// Finché il calendario non è collegato la richiesta parte come email già scritta, dal telefono di chi prenota
export function emailCall({ nome, squadra, email, telefono, piano }, quando) {
  const corpo = [`Ciao Antonio, vorrei una call il ${quando}.`, '', `Nome: ${nome}`, `Squadra: ${squadra}`, `Email: ${email}`,
    ...(telefono ? [`Telefono: ${telefono}`] : []), ...(piano ? [`Piano: ${piano}`] : [])].join('\n')
  return `mailto:${CONTATTO}?subject=${encodeURIComponent(`Call SwimLine4: ${squadra}`)}&body=${encodeURIComponent(corpo)}`
}
