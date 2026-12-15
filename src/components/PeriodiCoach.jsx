import { useState } from 'react'
import { PERIODI, applicaPeriodo, meseDi, periodoDi, salvaPeriodi, settimanaDi, usePeriodiSquadra } from '../lib/periodi'
import { formattaGiorno } from '../lib/lavori'

const SCELTE = [['S', 'Scarico'], ['C', 'Carico'], ['PG', 'Prep. gara'], [null, 'Nessuno']]

// Calendario, solo coach: segna la settimana (o il mese) del giorno scelto come Scarico, Carico o Preparazione gara.
export default function PeriodiCoach({ squadra, giorno }) {
  const periodi = usePeriodiSquadra(squadra.id)
  const [ambito, setAmbito] = useState('settimana')
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  const intervallo = ambito === 'mese' ? meseDi(giorno) : settimanaDi(giorno)
  const attuale = periodoDi(periodi, giorno)

  async function applica(tipo) {
    setErrore('')
    setInvio(true)
    const e = await salvaPeriodi(squadra.id, applicaPeriodo(periodi, intervallo.da, intervallo.a, tipo))
    setInvio(false)
    if (e) setErrore(e)
  }

  return (
    <div className="bg-white rounded-3xl p-5 mb-3 shadow-card">
      <p className="font-bold">Periodi: carico e scarico</p>
      <p className="text-xs text-slate-500 mb-3">
        {attuale ? `Il ${formattaGiorno(giorno)} è in: ${PERIODI[attuale].nome}` : `Il ${formattaGiorno(giorno)} non è in nessun periodo`}.
        Tocca un giorno nel calendario, scegli se segnare la sua settimana o il mese e poi il periodo.
      </p>
      <div className="grid grid-cols-2 gap-2 mb-3" role="group" aria-label="Quanto dura il periodo">
        {[['settimana', 'La settimana'], ['mese', 'Tutto il mese']].map(([k, t]) => (
          <button key={k} type="button" onClick={() => setAmbito(k)} aria-pressed={ambito === k}
            className={`min-h-[44px] rounded-xl text-sm font-semibold ${ambito === k ? 'bg-blue-600 text-white' : 'bg-gray-100 text-slate-600'}`}>{t}</button>
        ))}
      </div>
      <p className="text-xs text-slate-500 mb-2">Dal {formattaGiorno(intervallo.da)} al {formattaGiorno(intervallo.a)}</p>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Scegli il periodo">
        {SCELTE.map(([k, t]) => (
          <button key={t} type="button" disabled={invio} onClick={() => applica(k)}
            className={`min-h-[48px] rounded-xl text-xs font-bold disabled:opacity-50 ${k ? PERIODI[k].colore : 'bg-gray-100 text-slate-600'}`}>
            {k && <span className="block text-base font-extrabold">{k}</span>}{t}
          </button>
        ))}
      </div>
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-lg px-3 py-2 mt-3">{errore}</p>}
    </div>
  )
}
