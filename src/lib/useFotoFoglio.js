import { useEffect, useState } from 'react'
import { useRegole } from './regole'
import { supabase } from './supabaseClient'

// Fotografa un foglio e ne ricava il testo, nel telefono. correggi: righe lette -> { testo, dubbi }; onTesto riceve il testo.
// Le foto contano nel limite settimanale del piano, che sia l'allenamento o i tempi: segnaUsata() quando il coach conferma.
export function useFotoFoglio({ squadraId, attiva, correggi, onTesto }) {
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
    const mia = (f) => (f?.url === url ? f : null) // se intanto ha chiuso o cambiato foto, questa lettura non conta più
    onTesto('')
    setFoto({ url, fase: 'scarico', quanto: 0 })
    try {
      const { leggiFoto } = await import('./letturaFoto/lettore')
      const { testo: t, dubbi } = correggi(await leggiFoto(file, (a) => setFoto((f) => (mia(f) ? { ...f, ...a } : f))))
      setFoto((f) => {
        if (!mia(f)) return f
        onTesto(t)
        return { url, dubbi, errore: t ? '' : 'Non ho trovato scritte in questa foto. Riprova più da vicino e con più luce.' }
      })
    } catch (e) {
      console.error(e)
      setFoto((f) => (mia(f) ? { url, errore: navigator.onLine === false
        ? 'Sei senza rete: la prima volta serve per scaricare il lettore. Intanto puoi scrivere il testo qui sotto.'
        : 'Non sono riuscito a leggere la foto. Riprova, oppure scrivi il testo qui sotto.' } : f))
    }
  }

  const segnaUsata = async () => { if (contate) await supabase.rpc('foto_rimaste', { p_squadra: squadraId, p_usa: true }) }
  return { foto, leggendo: !!foto?.fase, leggi, togli: () => setFoto(null), contate, restano, finite, segnaUsata }
}
