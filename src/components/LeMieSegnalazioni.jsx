import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { COLONNE, puoDireAncora } from '../lib/assistenza'

// Profilo › Aiuto: a che punto sono i problemi che ho segnalato. versione cambia quando ne mando una nuova
export default function LeMieSegnalazioni({ versione }) {
  const [lista, setLista] = useState([])
  const [scrivo, setScrivo] = useState(null) // { id, ancora }
  const [testo, setTesto] = useState('')
  const [errore, setErrore] = useState('')

  const carica = useCallback(async () => {
    const { data } = await supabase.rpc('mie_segnalazioni')
    setLista(Array.isArray(data) ? data : [])
  }, [])
  useEffect(() => { carica() }, [carica, versione])
  // la notifica porta qui: /profilo#assistenza
  useEffect(() => {
    if (lista.length && window.location.hash === '#assistenza') document.getElementById('assistenza')?.scrollIntoView()
  }, [lista.length])

  async function invia(e) {
    e.preventDefault()
    setErrore('')
    const { error } = await supabase.rpc('assistenza_scrivi', { p_id: scrivo.id, p_testo: testo, p_ancora: scrivo.ancora })
    if (error) return setErrore(error.message)
    setScrivo(null)
    setTesto('')
    carica()
  }
  const apri = (id, ancora) => { setScrivo({ id, ancora }); setTesto(''); setErrore('') }

  if (!lista.length) return null
  return (
    <div id="assistenza" className="py-3.5">
      <p className="text-[15px] font-semibold text-abisso mb-2">Le tue segnalazioni</p>
      {lista.map((s) => {
        const stato = COLONNE.find((c) => c.id === s.stato)
        return (
          <div key={s.id} className="bg-bordo rounded-2xl p-3 mb-2">
            <span className={`inline-block rounded-lg px-2 py-0.5 text-[11px] font-extrabold text-white ${stato?.colore}`}>{stato?.mio}</span>
            <p className="text-sm font-semibold whitespace-pre-wrap break-words mt-1">{s.testo}</p>
            {s.risposte.map((r, i) => (
              <p key={i} className={`text-sm whitespace-pre-wrap break-words mt-2 rounded-xl px-3 py-2 ${r.admin ? 'bg-schiuma' : 'bg-white'}`}>
                <b className="block text-xs text-slate-500">{r.admin ? 'Assistenza' : 'Tu'}</b>{r.testo}
              </p>
            ))}
            {scrivo?.id === s.id ? (
              <form onSubmit={invia} className="mt-2">
                <textarea aria-label={scrivo.ancora ? 'Cosa succede ancora?' : 'Il tuo messaggio'} autoFocus rows={3} maxLength={1000} value={testo} onChange={(e) => setTesto(e.target.value)}
                  placeholder={scrivo.ancora ? 'Cosa succede ancora?' : 'Scrivi'} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white" />
                {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mt-1">{errore}</p>}
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <button type="button" onClick={() => setScrivo(null)} className="min-h-[44px] rounded-xl text-sm font-bold text-slate-600 bg-white">Annulla</button>
                  <button type="submit" disabled={!testo.trim()} className="min-h-[44px] rounded-xl text-sm font-bold text-white bg-blue-600 disabled:opacity-60">Invia</button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap gap-2 mt-2">
                {puoDireAncora(s) && <button type="button" onClick={() => apri(s.id, true)} className="min-h-[44px] rounded-xl px-3 text-sm font-bold text-white bg-red-600">C’è ancora</button>}
                <button type="button" onClick={() => apri(s.id, false)} className="min-h-[44px] rounded-xl px-3 text-sm font-bold text-blue-600 bg-white">Scrivi</button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
