import { supabase } from './supabaseClient'

// Notifiche push su questo telefono. Su iPhone funzionano solo se l'app è stata aggiunta alla schermata Home.
export const notificheSupportate = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

const eIPhone = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
const daHome = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true
// Su iPhone dal browser le notifiche non si possono attivare: va prima aggiunta l'app alla Home
export const serveHome = () => eIPhone() && !daHome()

// Dopo un "Blocca" il sito non può più chiedere il permesso: va riacceso a mano, in un posto diverso per apparecchio
function permessoNegato() {
  if (eIPhone()) return 'Le notifiche sono bloccate. Apri Impostazioni › Notifiche › SwimLine4 e consentile. Se non lo trovi, togli l\'icona dalla Home e aggiungila di nuovo.'
  if (/android/i.test(navigator.userAgent)) return daHome()
    ? 'Le notifiche sono bloccate. Tieni premuta l\'icona SwimLine4, apri le informazioni sull\'app, poi Notifiche e consentile.'
    : 'Le notifiche sono bloccate. Tocca l\'icona accanto all\'indirizzo, in alto, apri le autorizzazioni e consenti le Notifiche.'
  return 'Le notifiche sono bloccate. Clicca l\'icona accanto all\'indirizzo, in alto, consenti le Notifiche e ricarica la pagina.'
}

async function registrazione() {
  return (await navigator.serviceWorker.getRegistration()) || navigator.serviceWorker.register('/sw.js')
}

// La chiave arriva in base64url, il browser la vuole in byte
function chiaveInByte(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export async function notificheAttive() {
  if (!notificheSupportate() || Notification.permission !== 'granted') return false
  const reg = await navigator.serviceWorker.getRegistration()
  return !!(await reg?.pushManager.getSubscription())
}

export async function attivaNotifiche(utenteId) {
  if (!notificheSupportate()) throw new Error('Questo telefono non supporta le notifiche.')
  const permesso = await Notification.requestPermission()
  if (permesso !== 'granted') throw new Error(permessoNegato())
  const { data, error } = await supabase.functions.invoke('notifiche', { method: 'GET' })
  if (error || !data?.publicKey) throw new Error('Il server delle notifiche non risponde, riprova più tardi.')
  const reg = await registrazione()
  await navigator.serviceWorker.ready
  const iscr = (await reg.pushManager.getSubscription())
    || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chiaveInByte(data.publicKey) }))
  const j = iscr.toJSON()
  const { error: e2 } = await supabase.from('push_iscrizioni')
    .upsert({ utente_id: utenteId, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' })
  if (e2) throw new Error('Non sono riuscito a salvare l\'iscrizione: ' + e2.message)
}

export async function disattivaNotifiche() {
  if (!notificheSupportate()) return
  const reg = await navigator.serviceWorker.getRegistration()
  const iscr = await reg?.pushManager.getSubscription()
  if (!iscr) return
  await supabase.from('push_iscrizioni').delete().eq('endpoint', iscr.endpoint)
  await iscr.unsubscribe()
}
