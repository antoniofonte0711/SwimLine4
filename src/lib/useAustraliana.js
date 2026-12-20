import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import { applica } from './australiana'

const TABELLA = 'gare_australiane'
const OGNI = 5000 // in piscina si guarda dal telefono: i tempi nuovi arrivano da soli
const chiaveCoda = (id) => `swimline4:australiana:${id}`
const leggiCoda = (id) => { try { return JSON.parse(localStorage.getItem(chiaveCoda(id)) || '[]') } catch { return [] } }
function scriviCoda(id, coda) {
  try {
    if (coda.length) localStorage.setItem(chiaveCoda(id), JSON.stringify(coda))
    else localStorage.removeItem(chiaveCoda(id))
  } catch { /* memoria del telefono non disponibile: resta quella della pagina */ }
}

export const leggiGare = (squadraId) => supabase.from(TABELLA).select('id, nome, data, distanza, stile, created_at')
  .eq('squadra_id', squadraId).order('data', { ascending: false }).limit(20)

// Una gara seguita dal vivo. fai(azione) cambia subito lo schermo e poi salva: le azioni non ancora salvate restano
// sul telefono e vengono riapplicate sull'ultima versione, così due persone possono scrivere insieme.
export function useGaraDalVivo(id) {
  const [gara, setGara] = useState(null) // null = la sto leggendo, false = non c'è più
  const [coda, setCoda] = useState(() => leggiCoda(id))
  const [problema, setProblema] = useState('') // '' | 'rete' | 'permesso'
  const codaRef = useRef(coda)
  const occupato = useRef(false)

  const aggiornaCoda = useCallback((c) => {
    codaRef.current = c
    scriviCoda(id, c)
    setCoda(c)
  }, [id])

  const giro = useCallback(async () => {
    if (occupato.current) return
    occupato.current = true
    try {
      for (let tentativi = 0; tentativi < 6; tentativi++) {
        const { data, error } = await supabase.from(TABELLA).select('*').eq('id', id).maybeSingle()
        if (error) return setProblema('rete')
        if (!data) return setGara(false)
        const daSalvare = codaRef.current
        if (!daSalvare.length) {
          setGara(data)
          return setProblema('')
        }
        const nuovo = { stato: daSalvare.reduce(applica, data.stato), versione: data.versione + 1 }
        const { data: salvate, error: e2 } = await supabase.from(TABELLA).update(nuovo)
          .eq('id', id).eq('versione', data.versione).select('id')
        if (e2) return setProblema('rete')
        if (salvate?.length) {
          setGara({ ...data, ...nuovo })
          aggiornaCoda(codaRef.current.slice(daSalvare.length))
          setProblema('')
          if (!codaRef.current.length) return
          tentativi = 0
        }
        // niente salvato: qualcun altro ha scritto un attimo prima, si riparte dalla sua versione
      }
      setProblema('permesso')
    } catch {
      setProblema('rete')
    } finally {
      occupato.current = false
    }
  }, [id, aggiornaCoda])

  useEffect(() => {
    giro()
    const t = setInterval(() => { if (document.visibilityState === 'visible' || codaRef.current.length) giro() }, OGNI)
    window.addEventListener('online', giro)
    return () => { clearInterval(t); window.removeEventListener('online', giro) }
  }, [giro])

  const fai = useCallback((azione) => {
    aggiornaCoda([...codaRef.current, azione])
    giro()
  }, [aggiornaCoda, giro])

  const stato = gara ? coda.reduce(applica, gara.stato) : null
  return { gara, stato, fai, daSalvare: coda.length, problema }
}
