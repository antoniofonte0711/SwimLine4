import { URL_CALL } from './presentazione'
import { CONTATTO } from './privacy'

// Orari impegnati nel calendario, letti dalla funzione "call"
export async function orariChiusi() {
  const r = await fetch(URL_CALL)
  if (!r.ok) throw new Error('non_disponibile')
  return new Set((await r.json()).chiusi)
}

// Errori possibili (nel messaggio): occupato, troppe, dati, non_disponibile
export async function prenotaCall(dati) {
  const r = await fetch(URL_CALL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dati) })
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).errore || 'non_disponibile')
}

// Finché il calendario non è collegato la richiesta parte come email già scritta, dal telefono di chi prenota
export function emailCall({ nome, squadra, email, telefono, piano }, quando) {
  const corpo = [`Ciao Antonio, vorrei una call il ${quando}.`, '', `Nome: ${nome}`, `Squadra: ${squadra}`, `Email: ${email}`,
    ...(telefono ? [`Telefono: ${telefono}`] : []), ...(piano ? [`Piano: ${piano}`] : [])].join('\n')
  return `mailto:${CONTATTO}?subject=${encodeURIComponent(`Call SwimLine4: ${squadra}`)}&body=${encodeURIComponent(corpo)}`
}
