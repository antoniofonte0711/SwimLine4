import { URL_CALL } from './presentazione'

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
