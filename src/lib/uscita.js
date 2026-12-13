import { supabase } from './supabaseClient'
import { disattivaNotifiche } from './notifiche'
import { svuotaCache } from './codaOffline'

// Telefono condiviso: chi esce non lascia al prossimo né le copie offline né le sue notifiche
// (senza rete si esce lo stesso, dopo 3 secondi).
export async function esciDaQui() {
  svuotaCache()
  await Promise.race([disattivaNotifiche().catch(() => {}), new Promise((r) => setTimeout(r, 3000))])
  await supabase.auth.signOut()
  // senza rete e con l'accesso scaduto signOut non cancella niente: si toglie a mano, altrimenti si resta dentro
  const { data } = await supabase.auth.getSession().catch(() => ({ data: {} }))
  if (data?.session || accessoSalvato()) togliAccessoSalvato()
}

const CHIAVE = /^sb-.+-auth-token(\.\d+)?$/
const chiavi = () => {
  try { return Object.keys(localStorage).filter((k) => CHIAVE.test(k)) } catch { return [] }
}
const accessoSalvato = () => chiavi().length > 0
function togliAccessoSalvato() {
  chiavi().forEach((k) => localStorage.removeItem(k))
  window.location.replace('/') // si riparte puliti: in memoria resterebbe l'accesso vecchio
}

// Dopo un cambio di password gli altri telefoni escono e non ricevono più notifiche:
// se qualcuno era entrato con la password vecchia, resta fuori
export async function chiudiAltriTelefoni(utenteId) {
  let mio = null
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    mio = (await reg?.pushManager?.getSubscription())?.endpoint || null
  } catch { /* notifiche non supportate */ }
  let q = supabase.from('push_iscrizioni').delete().eq('utente_id', utenteId)
  if (mio) q = q.neq('endpoint', mio)
  const [{ error: e1 }, { error: e2 }] = await Promise.all([q, supabase.auth.signOut({ scope: 'others' })])
  return !e1 && !e2
}
