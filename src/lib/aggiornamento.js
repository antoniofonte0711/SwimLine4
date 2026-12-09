// Aggiornamento automatico dell'app (anche quella messa nella schermata Home).
// Il telefono tiene l'app "addormentata" e non la ricarica da sola: qui, ogni volta
// che la riapri (o ogni 10 minuti se resta aperta) controllo se esiste una versione
// nuova e, se sì, ricarico.
/* global __BUILD_ID__ */

const MINIMO_TRA_CONTROLLI = 15000
let ultimo = 0

async function controlla() {
  const adesso = Date.now()
  if (adesso - ultimo < MINIMO_TRA_CONTROLLI) return
  ultimo = adesso
  try {
    const r = await fetch(`/version.json?t=${adesso}`, { cache: 'no-store' })
    if (!r.ok) return
    const { build } = await r.json()
    if (build && build !== __BUILD_ID__) {
      const reg = await navigator.serviceWorker?.getRegistration()
      await reg?.update().catch(() => {})
      // evita cicli: una sola ricarica per versione
      const chiave = 'aggiornato-a'
      if (sessionStorage.getItem(chiave) === build) return
      sessionStorage.setItem(chiave, build)
      window.location.reload()
    }
  } catch { /* offline o file mancante: riprovo alla prossima volta */ }
}

export function avviaControlloAggiornamenti() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') controlla()
  })
  window.addEventListener('pageshow', controlla)
  window.addEventListener('online', controlla)
  setInterval(() => { if (document.visibilityState === 'visible') controlla() }, 10 * 60 * 1000)
  controlla()
}
