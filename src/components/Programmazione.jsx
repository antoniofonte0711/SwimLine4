import { useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { ORA_PRIMA, ORA_STESSO, SUBITO, momentoDa, orarioTesto, orarioValido, programmato, quandoTesto, sceltaCompleta } from '../lib/programmazione'
import { dataLocale } from '../lib/lavori'
import ConEmoji from './ConEmoji'

const MODI = [['subito', 'Subito'], ['prima', 'La sera prima'], ['stesso', 'Il giorno stesso'], ['data', 'Scegli data']]
const CAMPO = 'block w-full min-w-0 min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white'

// Nell'editor del coach: da quando atleti e genitori vedono l'allenamento
export function QuandoSiVede({ scelta, onCambia, giorno, copie = 0, fisso }) {
  const scegli = (modo) => onCambia(
    modo === 'subito' ? SUBITO
      : modo === 'prima' ? { modo, ora: ORA_PRIMA }
        : modo === 'stesso' ? { modo, ora: ORA_STESSO }
          : { modo, data: dataLocale(), ora: ORA_PRIMA },
  )
  const momento = momentoDa(scelta, giorno)
  const passato = momento && new Date(momento) <= new Date()
  const tardi = momento && dataLocale(new Date(momento)) > giorno
  return (
    <div className="mt-3 border-t border-slate-100 pt-3">
      <p className="text-sm font-bold mb-2">Quando lo vedono atleti e genitori</p>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Quando lo vedono atleti e genitori">
        {MODI.map(([k, n]) => (
          <button key={k} type="button" onClick={() => scelta.modo !== k && scegli(k)} aria-pressed={scelta.modo === k}
            className={`min-h-[44px] rounded-xl text-sm font-semibold ${scelta.modo === k ? 'bg-blue-600 text-white' : 'bg-gray-100 text-slate-600'}`}>{n}</button>
        ))}
      </div>
      {scelta.modo !== 'subito' && (
        <div className={`grid gap-2 mt-2 ${scelta.modo === 'data' ? 'min-[380px]:grid-cols-[3fr_2fr]' : ''}`}>
          {scelta.modo === 'data' && (
            <label className="min-w-0 text-xs font-semibold text-slate-500"><ConEmoji>Giorno</ConEmoji>
              <input type="date" value={scelta.data} onChange={(e) => onCambia({ ...scelta, data: e.target.value })} className={CAMPO} />
            </label>
          )}
          <label className="min-w-0 text-xs font-semibold text-slate-500"><ConEmoji>Ora</ConEmoji>
            <input type="time" value={scelta.ora} onChange={(e) => onCambia({ ...scelta, ora: e.target.value })} className={CAMPO} />
          </label>
        </div>
      )}
      {scelta.modo !== 'subito' && (
        !sceltaCompleta(scelta)
          ? <p className="text-xs font-semibold text-amber-700 mt-2">Scrivi {scelta.modo === 'data' ? 'giorno e ora' : 'l\'ora'}.</p>
          : passato
            ? <p className="text-xs font-semibold text-amber-700 mt-2">Quel momento è già passato: appena pubblichi lo vedono subito.</p>
            : (
              <p className="text-xs text-slate-600 mt-2">
                Lo vedranno da <b>{quandoTesto(momento)}</b>. Fino ad allora lo vedono solo i coach e l'admin.
                {copie > 0 && (scelta.modo === 'data' ? ' Anche le copie si vedranno da quel momento.' : ' Ogni copia segue il suo giorno.')}
              </p>
            )
      )}
      <p className="text-xs text-slate-500 mt-2">
        {orarioValido(fisso)
          ? `Orario fisso della squadra: ${orarioTesto(fisso)}. Si cambia nel Calendario.`
          : 'Vuoi lo stesso orario per tutti? Impostalo nel Calendario, in "Orario di pubblicazione".'}
      </p>
      {tardi && <p className="text-xs font-semibold text-amber-700 mt-1">Attenzione: è dopo il giorno dell'allenamento.</p>}
    </div>
  )
}

// Nelle schermate di coach e admin: ricorda che atleti e genitori non lo vedono ancora.
// Con onMostrato c'è anche il bottone per farlo vedere subito, senza aspettare.
export function AvvisoProgrammato({ piano, onMostrato }) {
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  if (!programmato(piano)) return null

  async function mostra() {
    if (!window.confirm('Farlo vedere adesso ad atleti e genitori?')) return
    setInvio(true)
    setErrore('')
    const { error } = await supabase.from('allenamenti_squadra').update({ visibile_dal: null }).eq('squadra_id', piano.squadra_id).eq('data', piano.data)
    setInvio(false)
    if (error) return setErrore('Non sono riuscito a mostrarlo: ' + error.message)
    window.dispatchEvent(new Event('allenamenti-cambiati')) // la striscia dei giorni si rilegge
    onMostrato()
  }

  return (
    <div className="bg-amber-50 rounded-2xl px-4 py-3 mb-3">
      <p className="text-sm font-semibold text-amber-800">Programmato: atleti e genitori lo vedranno da {quandoTesto(piano.visibile_dal)}.</p>
      {onMostrato && (
        <button type="button" onClick={mostra} disabled={invio}
          className="cliccabile w-full min-h-[44px] mt-2 rounded-xl bg-white text-sm font-bold text-blue-600 disabled:opacity-40">Fallo vedere adesso</button>
      )}
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-lg px-3 py-2 mt-2">{errore}</p>}
    </div>
  )
}
