import { useState } from 'react'
import { useRegole } from '../lib/regole'
import { PERIODI, applicaPeriodo, periodoDi, salvaPeriodi, settimanaDi, usePeriodiSquadra } from '../lib/periodi'

const SCELTE = [['S', 'Scarico'], ['C', 'Carico'], ['PG', 'Prep. gara']]

// Mini impostazione del periodo di UNA settimana (lunedì-domenica del giorno dato): Scarico, Carico, Preparazione gara.
// Un tocco segna la settimana, un secondo tocco sullo stesso la toglie. Si salva da solo.
export default function PeriodoSettimana({ squadraId, giorno, compatto = false }) {
  const { puo } = useRegole()
  const periodi = usePeriodiSquadra(squadraId)
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  const { da, a } = settimanaDi(giorno)
  // la settimana conta come "segnata" se il suo lunedì è dentro un periodo
  const attuale = periodoDi(periodi, da) || periodoDi(periodi, giorno)

  async function scegli(tipo) {
    setErrore('')
    setInvio(true)
    const e = await salvaPeriodi(squadraId, applicaPeriodo(periodi, da, a, attuale === tipo ? null : tipo))
    setInvio(false)
    if (e) setErrore(e)
  }

  if (!puo('p_periodi')) return null
  return (
    <span className="inline-flex flex-col items-end">
      <span className="inline-flex gap-1" role="group" aria-label="Periodo della settimana">
        {SCELTE.map(([k, t]) => (
          <button key={k} type="button" disabled={invio} onClick={() => scegli(k)} aria-pressed={attuale === k} aria-label={t} title={t}
            className={`rounded-lg font-extrabold transition active:scale-95 disabled:opacity-50 ${compatto ? 'min-h-[28px] px-2 text-[11px]' : 'min-h-[44px] px-4 text-sm'} ${
              attuale === k ? `${PERIODI[k].colore} ring-2 ring-blue-500` : 'bg-gray-100 text-slate-500'}`}>
            {k}{!compatto && <span className="ml-1.5 font-semibold text-xs">{t}</span>}
          </button>
        ))}
      </span>
      {errore && <span role="alert" className="text-[11px] text-red-600 font-semibold mt-1">{errore}</span>}
    </span>
  )
}
