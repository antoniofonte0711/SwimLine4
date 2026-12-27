// Un link di accesso (email di conferma, "password dimenticata") porta con sé l'accesso a un account.
// Se sul telefono c'è già un ALTRO account aperto si chiede prima: altrimenti chiunque, mandando un link
// del proprio account, farebbe finire lì dentro i dati scritti da chi lo tocca.
export function chiE(gettone) {
  try {
    const corpo = String(gettone).split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(corpo)).sub || null
  } catch {
    return null
  }
}

function dentroAdesso() {
  try {
    const k = Object.keys(localStorage).find((x) => /^sb-.+-auth-token$/.test(x))
    return k ? JSON.parse(localStorage.getItem(k))?.user?.id || null : null
  } catch {
    return null
  }
}

// Le chiavi d'accesso del link non devono restare nella cronologia: Supabase le toglie dall'indirizzo aggiungendo
// una voce nuova, e con "Indietro" ricompaiono. Qui si riscrive la voce stessa, prima che lo faccia lui.
function togliDallIndirizzo() {
  try {
    if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
  } catch { /* fuori dal browser */ }
}

export function accettaLink(_url, parametri, dentro = dentroAdesso(), chiedi = (t) => window.confirm(t), vai = (p) => window.location.replace(p)) {
  if (!parametri.access_token) return Boolean(parametri.error || parametri.error_description || parametri.error_code)
  togliDallIndirizzo()
  if (!dentro || chiE(parametri.access_token) === dentro) return true
  if (chiedi('Questo link apre un altro account SwimLine, non quello aperto adesso. Vuoi uscire dal tuo ed entrare in quello del link?')) return true
  vai('/dashboard')
  return false
}
