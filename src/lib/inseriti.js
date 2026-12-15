import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

// Per l'admin iscritto a una squadra: i giorni in cui il coach ha inserito un allenamento (anche nascosto),
// senza il contenuto (migrazione 81). Per tutti gli altri, e se la migrazione manca, l'elenco è vuoto.
export function useGiorniInseriti(squadraId, da, a, attivo) {
  const [giorni, setGiorni] = useState([])
  useEffect(() => {
    if (!attivo || !squadraId) { setGiorni([]); return }
    let vivo = true
    supabase.rpc('allenamenti_inseriti', { p_squadra: squadraId, p_da: da, p_a: a })
      .then(({ data, error }) => { if (vivo) setGiorni(error ? [] : (data || []).map((r) => r.data)) })
      .catch(() => { if (vivo) setGiorni([]) })
    return () => { vivo = false }
  }, [squadraId, da, a, attivo])
  return giorni
}
