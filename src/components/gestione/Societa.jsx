import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { Scheletro } from '../admin/ui'
import Messaggi from './Messaggi'
import Quadro from './Quadro'
import Quote from './Quote'

export const SCHEDE_SOCIETA = [['quadro', 'Quadro'], ['quote', 'Quote'], ['messaggi', 'Messaggi']]

// Le pagine del capo sull'intera società
export default function Societa({ societa, squadre, nomi, dati, scheda, onApri, onSquadra }) {
  const [quote, setQuote] = useState(null)
  const [errore, setErrore] = useState('')

  const carica = useCallback(async () => {
    const { data, error } = await supabase.rpc('gestione_quote', { p_societa: societa.id })
    setErrore(error ? 'Non riesco a leggere le quote: ricarica la pagina.' : '')
    if (!error) setQuote(data || [])
  }, [societa.id])
  useEffect(() => { carica() }, [carica])

  return (
    <>
      <div className="print:hidden">
        <h1 className="font-display text-[34px] font-extrabold leading-tight">{societa.nome}</h1>
        <p className="text-slate-600">{squadre.length} {squadre.length === 1 ? 'squadra' : 'squadre'} · sei il capo della società</p>
      </div>
      <div role="tablist" aria-label="Sezioni della società" className="print:hidden flex flex-wrap gap-1 border-b border-slate-300">
        {SCHEDE_SOCIETA.map(([k, nome]) => (
          <button key={k} type="button" role="tab" aria-selected={scheda === k} onClick={() => onApri(k)}
            className={`min-h-[48px] px-4 font-bold border-b-[3px] -mb-px ${scheda === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-600'}`}>{nome}</button>
        ))}
      </div>
      {errore && scheda !== 'messaggi' && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2">{errore}</p>}
      {scheda === 'messaggi' ? <Messaggi squadre={squadre} nomi={nomi} insieme="tutta la società" />
        : !quote || !dati ? !errore && <Scheletro righe={5} />
          : scheda === 'quote' ? <Quote societa={societa} squadre={squadre} quote={quote} onCambiato={carica} />
            : <Quadro societa={societa} squadre={squadre} dati={dati} quote={quote} onApri={onSquadra} />}
    </>
  )
}
