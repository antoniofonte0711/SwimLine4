import { useState } from 'react'
import SfondoVasca from './SfondoVasca'
import { Marchio } from './Logo'
import TestoPrivacy from './TestoPrivacy'
import { useAuth } from '../context/AuthContext'
import { ETA_CONSENSO, eta } from '../lib/erroriAuth'
import { accettaPrivacy, CONTATTO } from '../lib/privacy'
import { esciDaQui } from '../lib/uscita'

// Primo accesso, o informativa cambiata: prima di usare l'app si legge e si accetta (migrazione 87)
export default function AccettaPrivacy() {
  const { user, profile, privacyFatta } = useAuth()
  const [si, setSi] = useState(false)
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  const anni = eta(profile?.data_nascita)
  const minore = profile?.role === 'atleta' && anni !== null && anni < ETA_CONSENSO

  async function continua(e) {
    e.preventDefault()
    if (!si) return setErrore('Per continuare spunta la casella.')
    setErrore('')
    setInvio(true)
    const error = await accettaPrivacy(user.id, minore)
    setInvio(false)
    if (error) return setErrore('Non sono riuscito a salvare: riprova tra poco.')
    privacyFatta()
  }

  return (
    <div className="min-h-screen relative overflow-hidden flex items-center justify-center bg-[#0a3fbf] px-4 py-8">
      <SfondoVasca />
      <form onSubmit={continua} className="relative bg-white rounded-[28px] shadow-[0_24px_60px_rgba(4,26,77,0.35)] p-6 w-full max-w-md">
        <Marchio className="w-12 h-12 mb-3" />
        <h1 className="font-display text-2xl font-extrabold text-abisso">I tuoi dati su SwimLine4</h1>
        <p className="text-[15px] text-slate-600 mt-1 mb-3">Prima di continuare leggi come li usiamo.</p>
        <div tabIndex={0} role="region" aria-label="Informativa privacy" className="h-[42vh] overflow-y-auto bg-slate-50 border border-slate-200 rounded-2xl p-4 mb-4">
          <TestoPrivacy />
        </div>
        <label className={`flex items-start gap-3 rounded-2xl p-3 mb-3 cursor-pointer ${minore ? 'bg-amber-50 border border-amber-200' : 'bg-schiuma'}`}>
          <input type="checkbox" checked={si} onChange={(e) => setSi(e.target.checked)} className="mt-0.5 w-5 h-5 shrink-0 accent-blue-600" />
          <span className={`text-sm ${minore ? 'text-amber-900' : 'text-abisso'}`}>
            {minore
              ? <><b>Per il genitore:</b> {profile.nome} ha meno di 14 anni. Sono il genitore (o chi ne fa le veci), ho letto l'informativa e do il consenso al trattamento dei suoi dati.</>
              : <>Ho letto l'informativa privacy e accetto il trattamento dei dati per usare l'app.</>}
          </span>
        </label>
        {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mb-3">{errore}</p>}
        <button type="submit" disabled={invio} className="w-full min-h-[52px] bg-blue-600 text-white font-display font-extrabold text-lg rounded-2xl hover:bg-blue-700 transition disabled:opacity-60">
          {invio ? 'Salvo…' : 'Accetta e continua'}
        </button>
        <button type="button" onClick={esciDaQui} className="w-full min-h-[44px] mt-1 text-sm font-bold text-slate-600">Non accetto, esci</button>
        <p className="text-xs text-slate-500 text-center">Per cancellare l'account scrivi a <a href={`mailto:${CONTATTO}`} className="block py-1 underline">{CONTATTO}</a></p>
      </form>
    </div>
  )
}
