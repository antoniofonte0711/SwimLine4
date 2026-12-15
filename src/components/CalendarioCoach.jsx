import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PERIODI, applicaPeriodo, periodoDi, salvaPeriodi, settimanaDi, usePeriodiSquadra } from '../lib/periodi'
import { SETTIMANA, tipoGiorno, useGiorniSquadra } from '../lib/giorni'
import { dataLocale } from '../lib/lavori'

// Home del coach, sopra "Oggi": la settimana del giorno scelto con periodo, allenamenti e giorni di allenamento,
// e le scorciatoie per segnare la settimana come Scarico / Carico / Preparazione gara.
export default function CalendarioCoach({ squadra, giorno, voti = {}, onGiorno }) {
  const periodi = usePeriodiSquadra(squadra.id)
  const giorniSquadra = useGiorniSquadra(squadra.id)
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  const { da, a } = settimanaDi(giorno)
  const oggi = dataLocale()
  const giorni = SETTIMANA.map(([, corto], i) => {
    const d = new Date(da + 'T12:00:00')
    d.setDate(d.getDate() + i)
    return { corto, data: dataLocale(d) }
  })
  const attuale = periodoDi(periodi, giorno)

  async function segna(tipo) {
    setErrore('')
    setInvio(true)
    const e = await salvaPeriodi(squadra.id, applicaPeriodo(periodi, da, a, tipo))
    setInvio(false)
    if (e) setErrore(e)
  }

  return (
    <section className="bg-white rounded-3xl p-4 mb-3 shadow-card" aria-label="Calendario della settimana">
      <div className="flex items-center justify-between gap-3 mb-3">
        <p className="font-display text-lg font-extrabold text-abisso">Calendario</p>
        <Link to="/calendario" className="cliccabile min-h-[44px] inline-flex items-center px-4 rounded-full bg-blue-50 text-sm font-bold text-blue-600">Apri e impostazioni</Link>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {giorni.map(({ data, corto }) => {
          const p = periodoDi(periodi, data)
          const sel = data === giorno
          const tipo = tipoGiorno(giorniSquadra, data)
          return (
            <button key={data} type="button" onClick={() => onGiorno?.(data)} aria-pressed={sel}
              aria-label={`${corto} ${Number(data.slice(8))}${p ? `, ${PERIODI[p].nome}` : ''}${voti[data] ? ', con allenamento' : ''}`}
              className={`rounded-2xl py-2 flex flex-col items-center gap-1 transition active:scale-95 ${
                sel ? 'bg-blue-600 text-white' : data === oggi ? 'bg-blue-50 text-blue-700 ring-2 ring-blue-300' : 'bg-gray-50 text-slate-700'}`}>
              <span className={`text-[11px] font-semibold ${sel ? 'text-blue-100' : tipo === 'no' ? 'text-slate-400' : 'text-slate-500'}`}>{corto}</span>
              <span className="text-[15px] font-bold leading-none">{Number(data.slice(8))}</span>
              <span className={`h-4 min-w-[22px] px-1 rounded text-[10px] leading-4 font-extrabold ${p ? (sel ? 'bg-white/90 text-blue-700' : PERIODI[p].colore) : ''}`}>{p || ''}</span>
              <span className={`w-1.5 h-1.5 rounded-full ${voti[data] ? (sel ? 'bg-white' : 'bg-blue-500') : 'bg-transparent'}`} />
            </button>
          )
        })}
      </div>
      <p className="text-xs text-slate-500 mt-3 mb-2">
        {attuale ? `Questa settimana: ${PERIODI[attuale].nome} (${PERIODI[attuale].sigla})` : 'Questa settimana non ha un periodo.'} Segnala la settimana:
      </p>
      <div className="grid grid-cols-4 gap-2" role="group" aria-label="Periodo della settimana">
        {[...Object.values(PERIODI).map((x) => [x.sigla, x.nome === 'Preparazione gara' ? 'Prep. gara' : x.nome, x.colore]), [null, 'Nessuno', 'bg-gray-100 text-slate-600']].map(([k, t, col]) => (
          <button key={t} type="button" disabled={invio} onClick={() => segna(k)} aria-pressed={attuale === k}
            className={`min-h-[48px] rounded-xl text-xs font-bold disabled:opacity-50 ${col} ${attuale === k ? 'ring-2 ring-blue-500' : ''}`}>
            {k && <span className="block text-base font-extrabold">{k}</span>}{t}
          </button>
        ))}
      </div>
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-lg px-3 py-2 mt-3">{errore}</p>}
    </section>
  )
}
