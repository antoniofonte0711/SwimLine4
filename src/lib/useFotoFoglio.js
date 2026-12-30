import { useEffect, useRef, useState } from 'react'
import { useRegole } from './regole'
import { supabase } from './supabaseClient'

// Fotografa un foglio e ne ricava il testo, nel telefono. correggi: righe lette -> { testo, dubbi }; onTesto riceve il testo.
// Le foto contano nel limite settimanale del piano, che sia l'allenamento o i tempi: segnaUsata() quando il coach conferma.
// griglia: servono anche i posti delle scritte sul foglio (il programma a tabella).
// somma: ogni foto si aggiunge a quelle di prima (il testo non si svuota e i dubbi restano).
export function useFotoFoglio({ squadraId, attiva, correggi, onTesto, somma = false, griglia = false }) {
  const attuale = useRef(null) // la foto che si sta leggendo: se intanto ha chiuso o cambiato foto, la lettura di prima non conta più
  const [foto, setFoto] = useState(null) // { url, fase, quanto, dubbi, errore }
  const { puo } = useRegole()
  // foto rimaste questa settimana con il piano della squadra (null = quante ne vuole). Senza rete non si ferma nessuno
  const [restano, setRestano] = useState(null)
  const contate = !puo('p_foto_tutte')
  const finite = attiva && contate && restano === 0
  useEffect(() => {
    if (attiva && contate) supabase.rpc('foto_rimaste', { p_squadra: squadraId }).then(({ data }) => setRestano(data ?? null))
  }, [attiva, contate, squadraId])

  useEffect(() => () => { if (foto?.url) URL.revokeObjectURL(foto.url) }, [foto?.url])

  async function leggi(file) {
    const url = URL.createObjectURL(file)
    attuale.current = url
    const mia = () => attuale.current === url
    const prima = somma ? foto?.dubbi || [] : []
    if (!somma) onTesto('')
    setFoto({ url, fase: 'scarico', quanto: 0, dubbi: prima })
    try {
      const { leggiFoto } = await import('./letturaFoto/lettore')
      const { testo: t, dubbi } = correggi(await leggiFoto(file, (a) => { if (mia()) setFoto((f) => ({ ...f, ...a })) }, { griglia }))
      if (!mia()) return
      onTesto(t)
      setFoto({ url, dubbi: [...prima, ...dubbi], errore: t ? '' : 'Non ho trovato scritte in questa foto. Riprova più da vicino e con più luce.' })
    } catch (e) {
      console.error(e)
      if (mia()) setFoto({ url, dubbi: prima, errore: navigator.onLine === false
        ? 'Sei senza rete: la prima volta serve per scaricare il lettore. Intanto puoi scrivere il testo qui sotto.'
        : 'Non sono riuscito a leggere la foto. Riprova, oppure scrivi il testo qui sotto.' })
    }
  }

  const segnaUsata = async () => { if (contate) await supabase.rpc('foto_rimaste', { p_squadra: squadraId, p_usa: true }) }
  return { foto, leggendo: !!foto?.fase, leggi, togli: () => { attuale.current = null; setFoto(null) }, contate, restano, finite, segnaUsata }
}
