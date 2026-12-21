import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import ConEmoji from './ConEmoji'

// In un elenco ci sono tante gare: le richieste dello stesso momento diventano una lettura sola
let coda = null
function leggiCommento(id) {
  if (!coda) {
    const ids = []
    const risposta = new Promise((ok) => setTimeout(ok, 0)).then(() => {
      coda = null
      return supabase.from('gare_commenti').select('gara_id, testo').in('gara_id', ids)
    })
    coda = { ids, risposta }
  }
  coda.ids.push(id)
  return coda.risposta.then(({ data, error }) => (error ? null : (data || []).find((x) => x.gara_id === id)?.testo || ''))
}

// La casella sotto una gara: la leggono e la scrivono solo l'atleta di quella gara e il coach
export default function CommentoGara({ g }) {
  const { user, ruolo } = useAuth()
  const posso = !g.inAttesa && (user?.id === g.atleta_id || ruolo === 'coach' || ruolo === 'admin')
  const [salvato, setSalvato] = useState(null) // null = non ancora letto (o non disponibile)
  const [testo, setTesto] = useState('')
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')

  useEffect(() => {
    if (!posso) return
    let attivo = true
    leggiCommento(g.id).then((t) => { if (attivo) { setSalvato(t); setTesto(t || '') } })
    return () => { attivo = false }
  }, [g.id, posso])

  if (!posso || salvato === null) return null
  const cambiato = testo.trim() !== salvato

  async function salva() {
    const t = testo.trim()
    setInvio(true)
    setErrore('')
    // casella svuotata = commento tolto
    const { error } = t
      ? await supabase.from('gare_commenti').upsert({ gara_id: g.id, testo: t }, { onConflict: 'gara_id' })
      : await supabase.from('gare_commenti').delete().eq('gara_id', g.id)
    setInvio(false)
    if (error) return setErrore('Non sono riuscito a salvare il commento: ' + error.message)
    setSalvato(t)
    setTesto(t)
  }

  return (
    <div className="mt-3">
      <label htmlFor={`commento-${g.id}`} className="block text-xs font-bold text-slate-500 mb-1"><ConEmoji>Commento (lo vedono atleta e coach)</ConEmoji></label>
      <textarea id={`commento-${g.id}`} value={testo} rows={2} maxLength={1000} placeholder="Scrivi un commento…"
        onChange={(e) => setTesto(e.target.value)}
        className="w-full border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white" />
      {cambiato && (
        <button type="button" onClick={salva} disabled={invio}
          className="cliccabile w-full min-h-[44px] mt-1 rounded-2xl font-bold text-white bg-blue-600 disabled:opacity-60">
          {invio ? 'Salvo…' : 'Salva il commento'}
        </button>
      )}
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mt-2">{errore}</p>}
    </div>
  )
}
