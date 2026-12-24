import { useNavigate } from 'react-router-dom'
import AddobbiNatale, { useNatale } from './AddobbiNatale'
import { BOZZA } from '../lib/presentazione'
import { Scritta } from './Logo'

// Cornice delle schermate che si aprono dall'ingresso senza account (Piani, Prenota la call).
export default function SchermataPubblica({ titolo, sotto, larghezza = 'max-w-2xl', children }) {
  const navigate = useNavigate()
  const natale = useNatale()
  return (
    <div className={`min-h-screen bg-bordo text-abisso px-4 pb-10 isolate ${natale ? 'pt-[calc(env(safe-area-inset-top)+54px)] lg:pt-[72px]' : 'pt-[calc(env(safe-area-inset-top)+16px)]'}`}>
      <AddobbiNatale />
      <div className={`${larghezza} mx-auto`}>
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}
            className="inline-flex items-center min-h-[44px] text-sm font-semibold text-blue-600">← Indietro</button>
          <Scritta className="h-8" />
        </div>
        {titolo && <h1 className="font-display text-[28px] font-extrabold mt-3">{titolo}</h1>}
        {sotto && <p className="text-slate-500 mt-1">{sotto}</p>}
        {BOZZA && <p className="mt-3 rounded-2xl bg-schiuma px-4 py-2.5 text-sm font-semibold">Bozza: limiti e funzioni dei piani sono una proposta. Il modulo non invia ancora nulla.</p>}
        <div className="mt-5">{children}</div>
      </div>
    </div>
  )
}
