import { supabase } from './supabaseClient'

// Accesso in due passaggi per l'amministratore: dopo la password serve il codice di un'app come Google Authenticator.
// Il controllo vero è nella banca dati: is_admin() (migrazione 101) dice di no a chi non ha scritto il codice.

const verificati = (utente) => (utente?.factors || []).filter((f) => f.status === 'verified' && f.factor_type === 'totp')

function livello(token) {
  try {
    return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).aal
  } catch {
    return undefined
  }
}

// La password è giusta ma manca il codice? (si legge dalla sessione, senza chiamate: gira dentro onAuthStateChange)
export const serveCodice = (sessione) => !!sessione && verificati(sessione.user).length > 0 && livello(sessione.access_token) !== 'aal2'

// I telefoni attivi, o null se non si riesce a leggere
export async function codiciAttivi() {
  const { data, error } = await supabase.auth.mfa.listFactors()
  return error ? null : data.totp.filter((f) => f.status === 'verified')
}

// Nuovo telefono: torna { id, uri (per il QR), segreto (da scrivere a mano) }
export async function preparaCodice() {
  const { data: elenco, error: e0 } = await supabase.auth.mfa.listFactors()
  if (e0) throw e0
  // i tentativi lasciati a metà
  for (const f of elenco.all.filter((x) => x.status !== 'verified')) await supabase.auth.mfa.unenroll({ factorId: f.id })
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'totp', issuer: 'SwimLine4', friendlyName: `Telefono ${new Date().toLocaleString('it-IT')}`,
  })
  if (error) throw error
  return { id: data.id, uri: data.totp.uri, segreto: data.totp.secret }
}

// Prova il codice; senza id prova tutti i telefoni attivi. Vero se è giusto
export async function provaCodice(codice, id) {
  const pulito = codice.replace(/\D/g, '')
  if (pulito.length !== 6) return false
  let ids = [id]
  if (!id) {
    const { data, error } = await supabase.auth.mfa.listFactors()
    if (error) throw error
    ids = data.totp.map((f) => f.id)
  }
  for (const factorId of ids) {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: pulito })
    if (!error) return true
    if (error.code !== 'mfa_verification_failed') throw error
  }
  return false
}
