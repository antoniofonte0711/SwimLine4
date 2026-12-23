import { useNavigate } from 'react-router-dom'
import AddobbiNatale, { useNatale } from '../components/AddobbiNatale'
import TestoPrivacy from '../components/TestoPrivacy'
import { VERSIONE_INFORMATIVA } from '../lib/privacy'

// Informativa privacy (pagina pubblica: si legge anche prima di registrarsi)
export default function Privacy() {
  const navigate = useNavigate()
  const natale = useNatale()
  return (
    <div className={`min-h-screen bg-bordo px-4 pb-8 isolate ${natale ? 'pt-[calc(env(safe-area-inset-top)+54px)] lg:pt-[72px]' : 'pt-8'}`}>
      <AddobbiNatale />
      <article className="max-w-2xl mx-auto bg-white rounded-3xl p-6 sm:p-8">
        <button type="button" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}
          className="inline-flex items-center min-h-[44px] text-sm font-semibold text-blue-600 mb-2">← Indietro</button>
        <h1 className="font-display text-[28px] font-extrabold text-abisso mb-1">Informativa privacy</h1>
        <p className="text-sm text-slate-500 mb-6">SwimLine4 · aggiornata il {new Date(VERSIONE_INFORMATIVA + 'T12:00:00').toLocaleDateString('it-IT')}</p>

        <TestoPrivacy />
      </article>
    </div>
  )
}
