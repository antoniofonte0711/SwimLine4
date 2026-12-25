import { supabase } from './supabaseClient'

// Dati del titolare del trattamento mostrati nell'informativa privacy (dall'account admin; niente telefono).
export const TITOLARE = 'Antonio Fonte'
export const CONTATTO = 'antoniofonte0711@gmail.com'
// Quando cambia il testo si aggiorna la data: al primo accesso tutti devono accettare la nuova versione
export const VERSIONE_INFORMATIVA = '2026-12-25'
// Indirizzo della policy fatta con un generatore (es. iubenda) per SwimLine4: se c'è, compare in fondo all'informativa
export const LINK_POLICY = ''

const CHIAVE = 'swimline4:privacyAccettata'
const segno = (id) => `${id}:${VERSIONE_INFORMATIVA}`
const ricorda = (id) => { try { localStorage.setItem(CHIAVE, segno(id)) } catch { /* non disponibile */ } }

// True solo se il database dice che manca l'accettazione: senza rete o prima della migrazione 87 non si blocca nessuno
export async function privacyDaAccettare(id) {
  try {
    if (localStorage.getItem(CHIAVE) === segno(id)) return false
  } catch { /* non disponibile */ }
  try {
    const { data, error } = await supabase.rpc('stato_privacy')
    if (error || !data) return false
    if ((data.versione || '') >= VERSIONE_INFORMATIVA) {
      ricorda(id)
      return false
    }
    return data.chiedi === true
  } catch {
    return false
  }
}

export async function accettaPrivacy(id, genitore) {
  const { error } = await supabase.rpc('accetta_privacy', { p_versione: VERSIONE_INFORMATIVA, p_genitore: genitore })
  if (!error) ricorda(id)
  return error
}
