// L'orario fisso della squadra: il coach lo imposta una volta (nel Calendario) e ogni allenamento nuovo
// parte con quello, es. "il giorno stesso alle 14:30". Vale per tutti i coach della squadra (migrazione 72).
import { supabase } from './supabaseClient'
import { SUBITO, momentoDa, orarioValido, programmato } from './programmazione'
import { dataLocale } from './lavori'

export async function leggiOrario(squadraId) {
  const { data, error } = await supabase.from('impostazioni_squadra').select('orario_visibile').eq('squadra_id', squadraId).maybeSingle()
  return !error && orarioValido(data?.orario_visibile) ? data.orario_visibile : SUBITO
}

// orario = { modo: 'stesso' | 'prima', ora: '14:30' }, oppure SUBITO per toglierlo
export async function salvaOrario(squadraId, orario) {
  const { error } = await supabase.rpc('imposta_orario_squadra', { p_squadra: squadraId, p_orario: orarioValido(orario) ? orario : null })
  if (!error) return null
  return /function|schema cache|column/i.test(error.message) ? 'Manca un aggiornamento del database (migrazione 72).' : error.message
}

// Gli allenamenti già scritti, da oggi in poi, a cui il nuovo orario si può ancora applicare
export async function daAggiornare(squadraId, orario, dal = dataLocale()) {
  const { data } = await supabase.from('allenamenti_squadra').select('id, data, pubblicato, visibilita, visibile_dal')
    .eq('squadra_id', squadraId).gte('data', dal < dataLocale() ? dataLocale() : dal)
  return (data || [])
    .filter((p) => p.visibilita !== 'coach')
    .map((p) => ({ ...p, nuovo: momentoDa(orario, p.data) }))
    .filter((p) => new Date(p.nuovo) > new Date() && new Date(p.nuovo).getTime() !== new Date(p.visibile_dal || 0).getTime())
}

// Quanti di questi la squadra vede già (applicando l'orario si nascondono di nuovo fino a quell'ora)
export const giaVisibili = (lista) => lista.filter((p) => p.pubblicato && !programmato(p)).length

export async function applicaOrario(lista) {
  for (const p of lista) {
    const { error } = await supabase.from('allenamenti_squadra').update({ visibile_dal: p.nuovo }).eq('id', p.id)
    if (error) return error.message
  }
  return null
}
