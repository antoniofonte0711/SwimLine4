import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import Icona from './Icona'
import { useRegole } from '../lib/regole'
import DalPiano from './DalPiano'
import { collegamenti } from '../lib/calendarioPersonale'

// Coach: collega una volta sola il calendario del telefono (Apple o Google). L'indirizzo è segreto.
export default function CollegaCalendario({ squadraId }) {
  const { puo } = useRegole()
  const [chiave, setChiave] = useState('')
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')
  const [copiato, setCopiato] = useState(false)

  async function leggi(nuova = false) {
    setInvio(true)
    setErrore('')
    setCopiato(false)
    const { data, error } = await supabase.rpc('mio_calendario', { p_squadra: squadraId, p_nuova: nuova })
    setInvio(false)
    if (error || !data) return setErrore('Non riesco a preparare il collegamento: ' + (error?.message || 'riprova'))
    setChiave(data)
  }

  function cambia() {
    if (window.confirm('Cambiare indirizzo? I calendari già collegati smettono di aggiornarsi e vanno ricollegati.')) leggi(true)
  }

  const c = chiave ? collegamenti(chiave, window.location.origin) : null
  async function copia() {
    try { await navigator.clipboard.writeText(c.indirizzo); setCopiato(true) } catch { window.prompt('Copia questo indirizzo:', c.indirizzo) }
  }
  const grande = 'cliccabile min-h-[48px] rounded-2xl flex items-center justify-center font-display text-lg font-extrabold text-white bg-blue-600'

  return (
    <section aria-label="Calendario del telefono" className="bg-white rounded-3xl p-4 mb-3 shadow-card">
      <p className="font-display text-lg font-extrabold text-abisso">Il tuo calendario</p>
      <p className="text-sm text-slate-500 mb-3">Categorie, allenamenti e gare nel calendario del telefono. Si collega una volta sola.</p>
      {!puo('p_calendario') ? <DalPiano piano="Base" className="">Collegare il calendario Apple o Google.</DalPiano> : !c ? (
        <button type="button" onClick={() => leggi()} disabled={invio} className={grande + ' w-full gap-2 disabled:opacity-60'}>
          <Icona nome="calendario" className="w-5 h-5" /> {invio ? 'Preparo…' : 'Collega il calendario'}
        </button>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <a href={c.apple} className={grande}>Apple</a>
            <a href={c.google} target="_blank" rel="noopener noreferrer" className={grande}>Google</a>
          </div>
          <button type="button" onClick={copia} className="cliccabile w-full min-h-[44px] mt-2 rounded-2xl bg-schiuma text-sm font-bold text-blue-600">
            {copiato ? 'Indirizzo copiato' : 'Copia l\'indirizzo'}
          </button>
          <p className="text-xs text-slate-500 mt-2">Dopo un cambio l'aggiornamento non è immediato: su Google può volerci anche un giorno. L'indirizzo è privato: non darlo ad altri.</p>
          <button type="button" onClick={cambia} disabled={invio} className="w-full min-h-[44px] mt-1 text-sm text-slate-500">Cambia indirizzo</button>
        </>
      )}
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mt-2">{errore}</p>}
    </section>
  )
}
