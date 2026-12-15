import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

// Periodi del calendario scelti dal coach: S = scarico, C = carico, PG = preparazione gara.
// Si segnano a settimane o a mesi interi; si salvano come elenco di intervalli { da, a, tipo } (date 'AAAA-MM-GG').
export const PERIODI = {
  S: { sigla: 'S', nome: 'Scarico', colore: 'bg-emerald-100 text-emerald-800', pallino: 'bg-emerald-500' },
  C: { sigla: 'C', nome: 'Carico', colore: 'bg-orange-100 text-orange-800', pallino: 'bg-orange-500' },
  PG: { sigla: 'PG', nome: 'Preparazione gara', colore: 'bg-violet-100 text-violet-800', pallino: 'bg-violet-500' },
}

const due = (n) => String(n).padStart(2, '0')
const iso = (d) => `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`
const giorniDa = (data, n) => { const d = new Date(data + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d) }

// Il periodo di un giorno (sigla) o null
export function periodoDi(periodi, data) {
  const p = (periodi || []).find((x) => x.da <= data && data <= x.a)
  return p ? p.tipo : null
}

// Lunedì-domenica della settimana di "data"
export function settimanaDi(data) {
  const d = new Date(data + 'T12:00:00')
  const dalLunedi = (d.getDay() + 6) % 7
  const da = giorniDa(data, -dalLunedi)
  return { da, a: giorniDa(da, 6) }
}

// Primo e ultimo giorno del mese di "data"
export function meseDi(data) {
  const d = new Date(data + 'T12:00:00')
  return { da: iso(new Date(d.getFullYear(), d.getMonth(), 1, 12)), a: iso(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)) }
}

// Segna [da, a] con "tipo" (null = toglie il periodo): ciò che c'era già lì sotto viene tagliato o sostituito
export function applicaPeriodo(periodi, da, a, tipo) {
  const fuori = []
  for (const p of periodi || []) {
    if (p.a < da || p.da > a) { fuori.push(p); continue }
    if (p.da < da) fuori.push({ ...p, a: giorniDa(da, -1) })
    if (p.a > a) fuori.push({ ...p, da: giorniDa(a, 1) })
  }
  if (tipo) fuori.push({ da, a, tipo })
  return fuori.sort((x, y) => x.da.localeCompare(y.da))
}

// Legge solo intervalli scritti bene (la banca dati è già controllata, ma un dato storto non deve rompere il calendario)
export const pulisciPeriodi = (lista) => (Array.isArray(lista) ? lista : [])
  .filter((p) => p && PERIODI[p.tipo] && /^\d{4}-\d{2}-\d{2}$/.test(p.da) && /^\d{4}-\d{2}-\d{2}$/.test(p.a) && p.da <= p.a)

const cache = new Map()
const ascoltatori = new Set()
function leggi(squadraId) {
  if (!cache.has(squadraId)) {
    cache.set(squadraId, supabase.from('impostazioni_squadra').select('periodi').eq('squadra_id', squadraId).maybeSingle()
      // senza la migrazione 80 la colonna non c'è: nessun periodo
      .then(({ data, error }) => (!error ? pulisciPeriodi(data?.periodi) : []))
      .catch(() => []))
  }
  return cache.get(squadraId)
}

export function usePeriodiSquadra(squadraId) {
  const [periodi, setPeriodi] = useState([])
  const [giro, setGiro] = useState(0)
  useEffect(() => {
    const f = () => setGiro((g) => g + 1)
    ascoltatori.add(f)
    return () => ascoltatori.delete(f)
  }, [])
  useEffect(() => {
    if (!squadraId) return
    let attivo = true
    leggi(squadraId).then((p) => { if (attivo) setPeriodi(p) })
    return () => { attivo = false }
  }, [squadraId, giro])
  return periodi
}

export async function salvaPeriodi(squadraId, periodi) {
  const { error } = await supabase.rpc('imposta_periodi_squadra', { p_squadra: squadraId, p_periodi: periodi })
  if (error) return /function|schema cache|column/i.test(error.message) ? 'Manca un aggiornamento del database (migrazione 80).' : error.message
  cache.set(squadraId, Promise.resolve(periodi))
  ascoltatori.forEach((f) => f())
  return null
}
