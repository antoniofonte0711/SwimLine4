import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import SchermataPubblica from '../components/SchermataPubblica'
import { useAuth } from '../context/AuthContext'
import { apriPagamento, spiegaErrore } from '../lib/compra'
import { FUNZIONI, IN_VENDITA, PIANI, PROVA_PAGAMENTI } from '../lib/presentazione'
import { GIORNI_RIMBORSO } from '../../supabase/functions/compra/checkout'

// Riepilogo prima di pagare: cosa si compra, regola dei rimborsi e spunta obbligatoria. Poi si va su Stripe.
export default function Acquista() {
  const [parametri] = useSearchParams()
  const { user } = useAuth()
  const [accetto, setAccetto] = useState(false)
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')
  const piano = PIANI.find((p) => p.id === parametri.get('piano') && IN_VENDITA.includes(p.id))

  // tornando indietro da Stripe il telefono può ripresentare la pagina com'era: il pulsante deve funzionare ancora
  useEffect(() => {
    const riapri = () => setInvio(false)
    window.addEventListener('pageshow', riapri)
    return () => window.removeEventListener('pageshow', riapri)
  }, [])

  if (!piano) {
    return (
      <SchermataPubblica titolo="Scegli un piano" larghezza="max-w-md">
        <Link to="/piani" className="flex min-h-[54px] items-center justify-center rounded-campo bg-blue-600 px-4 font-display text-lg font-extrabold text-white">Vedi i piani</Link>
      </SchermataPubblica>
    )
  }

  const livello = PIANI.indexOf(piano)
  const inPiu = FUNZIONI.flatMap(([, righe]) => righe).filter(([, da]) => da === livello).map(([nome]) => nome)

  async function paga(e) {
    e.preventDefault()
    if (!accetto) return setErrore('Per continuare serve la spunta sulle condizioni.')
    setInvio(true)
    setErrore('')
    try {
      await apriPagamento({ piano: piano.id })
    } catch (x) {
      setInvio(false)
      setErrore(spiegaErrore(x.message))
    }
  }

  return (
    <SchermataPubblica titolo={`Piano ${piano.nome}`} sotto={piano.perChi} larghezza="max-w-md">
      <form onSubmit={paga} className="rounded-card bg-white p-6 shadow-card">
        <p className="flex items-baseline gap-2">
          <span className="font-display text-4xl font-extrabold">{piano.prezzo}</span>
          <span className="text-slate-600">all'anno</span>
        </p>
        <dl className="mt-4 divide-y divide-linea">
          {[['Squadre', piano.squadre], ['Atleti', piano.atleti], ['Storico', piano.storico], ['Foto del foglio', piano.foto], ['Grafici dei progressi', piano.grafici]].map(([nome, valore]) => (
            <div key={nome} className="flex justify-between gap-3 py-2.5"><dt className="text-slate-600">{nome}</dt><dd className="text-right font-bold">{valore}</dd></div>
          ))}
        </dl>
        <p className="mt-3 font-bold">{livello === 1 ? 'In più del Free' : `Tutto ${PIANI[livello - 1].nome}, e in più`}</p>
        <ul className="mt-1 list-disc pl-5 text-slate-600">{inPiu.map((nome) => <li key={nome} className="py-0.5">{nome}</li>)}</ul>

        <p className="mt-5 rounded-campo bg-schiuma px-4 py-3 text-[15px]">
          <b>Rimborso intero entro {GIORNI_RIMBORSO} giorni</b> dal pagamento, senza spiegazioni. Lo chiedi dal tuo Profilo. Dopo il rimborso il piano smette di funzionare.
        </p>
        <label className="mt-3 flex min-h-[44px] cursor-pointer items-start gap-3 py-2">
          <input type="checkbox" checked={accetto} onChange={(e) => { setAccetto(e.target.checked); setErrore('') }} className="mt-0.5 h-6 w-6 shrink-0 accent-blue-600" />
          <span className="text-[15px]">
            Ho letto e accetto le <Link to="/condizioni" target="_blank" className="font-bold text-blue-700 underline">condizioni di vendita</Link>. So che si rinnova ogni anno e che posso disdire quando voglio.
          </span>
        </label>
        {errore && <p role="alert" className="mt-2 rounded-campo bg-red-600 px-3 py-2 text-sm text-white">{errore}</p>}
        <button disabled={invio} className="mt-3 flex min-h-[54px] w-full items-center justify-center rounded-campo bg-blue-600 px-4 font-display text-lg font-extrabold text-white transition hover:bg-blue-700 active:scale-[0.98] disabled:opacity-60">
          {invio ? 'Apro il pagamento…' : `Abbonati e paga ${piano.prezzo}`}
        </button>
        <p className="mt-3 text-center text-sm text-slate-600">
          {PROVA_PAGAMENTI ? 'Pagamento di prova: non si paga niente davvero.' : 'Si paga sulla pagina sicura di Stripe: SwimLine4 non vede la tua carta.'}
        </p>
        {!user && <p className="mt-2 text-center text-sm text-slate-600">Hai già un account? <Link to="/login" className="font-bold text-blue-700 underline">Accedi prima</Link></p>}
      </form>
    </SchermataPubblica>
  )
}
