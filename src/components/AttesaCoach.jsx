import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import Icona from './Icona'
import ConEmoji from './ConEmoji'

// Coach senza squadra (ruolo coach_in_attesa, migrazioni 61 e 62): aspetta il primo coach, oppure diventa
// titolare con il codice. Un coach non crea squadre da solo.
const CARD = 'bg-white rounded-3xl p-5 mb-3 shadow-card'
const CAMPO = 'w-full min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white'

export default function AttesaCoach() {
  const { ricaricaProfilo } = useAuth()
  const [richieste, setRichieste] = useState(null)
  const [daChiedere, setDaChiedere] = useState('')
  const [codice, setCodice] = useState('')
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')

  const carica = useCallback(async () => {
    const { data, error } = await supabase.rpc('mie_richieste_coach')
    if (error) setErrore(error.message)
    setRichieste((data || []).filter((r) => r.stato === 'in_attesa'))
    await ricaricaProfilo?.() // appena il primo coach approva, compaiono le schermate del coach
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    carica()
    // tornando sull'app si ricontrolla
    window.addEventListener('focus', carica)
    return () => window.removeEventListener('focus', carica)
  }, [carica])

  async function azione(rpc, args) {
    setInvio(true)
    setErrore('')
    const { error } = await supabase.rpc(rpc, args)
    setInvio(false)
    if (error) return setErrore(error.message)
    setDaChiedere('')
    setCodice('')
    carica()
  }

  if (richieste === null) return <p className="text-center text-slate-500 py-8">Carico…</p>
  return (
    <>
      <section className="bg-amber-50 border border-amber-200 rounded-3xl p-5 mb-3" aria-label="Stato della richiesta">
        <p className="font-bold text-amber-900 mb-1 flex items-center gap-2"><Icona nome="clessidra" className="w-5 h-5" />
          {richieste.length ? 'Aspetti il primo coach' : 'Non hai ancora una squadra'}</p>
        <p className="text-sm text-amber-900">
          {richieste.length
            ? <>Hai chiesto di allenare <b>{richieste.map((r) => r.squadra_nome).join(', ')}</b>. Il primo coach ha ricevuto l'avviso: quando approva trovi qui la squadra.</>
            : 'La richiesta non è in attesa (forse è stata rifiutata). Chiedi di nuovo qui sotto, oppure scrivi il codice titolare.'}
        </p>
        <button type="button" onClick={carica} className="mt-3 w-full min-h-[44px] rounded-xl font-bold text-white bg-blue-600">Controlla se mi ha approvato</button>
      </section>

      <section className={CARD} aria-label="Altre scelte">
        <label htmlFor="chiedi-squadra" className="block font-bold text-abisso mb-1"><ConEmoji>Chiedi di allenare in un'altra squadra</ConEmoji></label>
        <p className="text-xs text-slate-500 mb-2">Scrivi il nome come lo vede il suo coach.</p>
        <div className="flex gap-2 mb-4">
          <input id="chiedi-squadra" className={CAMPO} value={daChiedere} onChange={(e) => setDaChiedere(e.target.value)} maxLength={60} placeholder="Nome della squadra" />
          <button type="button" disabled={!daChiedere.trim() || invio} onClick={() => azione('chiedi_di_allenare', { p_nome: daChiedere })}
            className="shrink-0 min-h-[46px] px-4 rounded-2xl font-bold text-white bg-blue-600 disabled:opacity-50">Chiedi</button>
        </div>
        <label htmlFor="codice-titolare" className="block font-bold text-abisso mb-1"><ConEmoji>Oppure usa il codice titolare</ConEmoji></label>
        <p className="text-xs text-slate-500 mb-2">Lo ricevi quando la squadra viene attivata. Diventi primo coach.</p>
        <div className="flex gap-2">
          <input id="codice-titolare" className={CAMPO + ' tracking-widest'} value={codice} onChange={(e) => setCodice(e.target.value.toUpperCase())}
            maxLength={20} autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck="false" placeholder="Es. K7MP-2QXD" />
          <button type="button" disabled={!codice.trim() || invio} onClick={() => azione('usa_codice_titolare', { p_codice: codice })}
            className="shrink-0 min-h-[46px] px-4 rounded-2xl font-bold text-blue-700 bg-schiuma disabled:opacity-50">Usa</button>
        </div>
        {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mt-3">{errore}</p>}
      </section>
    </>
  )
}
