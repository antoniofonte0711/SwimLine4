import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import AppShell from '../components/AppShell'
import { SenzaSquadra } from '../components/PianoCard'
import { useMiaSquadra } from '../lib/pianoSquadra'
import DomandeIngresso from '../components/DomandeIngresso'
import GenitoriSquadra from '../components/GenitoriSquadra'
import CodiceSquadra from '../components/CodiceSquadra'
import FinestraTogli from '../components/FinestraTogli'
import { useRegole } from '../lib/regole'
import CosaVedonoGliAltri from '../components/CosaVedonoGliAltri'
import { ordinaPersone } from '../lib/persone'

const CAMPO = 'w-full min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white'
// L'admin è prima di tutto un atleta: in squadra compare come tale
const RUOLI = { atleta: 'Atleta', genitore: 'Genitore', coach: 'Coach', admin: 'Atleta (admin)' }
const MIGRAZIONE = 'Manca un aggiornamento del database: esegui supabase/11_migrazione_fase11_gestione_squadra.sql e 12_migrazione_fase12_richieste_admin.sql nell\'SQL Editor di Supabase.'
const messaggio = (error) => (/function|schema cache/i.test(error.message) ? MIGRAZIONE : error.message)

// Impostazioni della squadra: visibili solo ad admin e coach.
// Il coach vede chi c'è in squadra, aggiunge persone (per nome o email) e le toglie.
export default function Impostazioni() {
  const { user, adminReale } = useAuth()
  const { squadra, pronto } = useMiaSquadra()
  // cancellare i dati di un atleta spetta solo al primo coach e all'admin (migrazione 70)
  const puoCancellare = adminReale || squadra?.coach_id === user.id
  // l'admin può togliere al coach la gestione delle persone: gli interruttori di squadra restano
  const persone = useRegole().puo('c_persone')
  const [membri, setMembri] = useState([])
  const [cerca, setCerca] = useState('')
  const [risultati, setRisultati] = useState(null)
  const [errore, setErrore] = useState('')
  const [ok, setOk] = useState('')
  const [invio, setInvio] = useState('')
  const [daTogliere, setDaTogliere] = useState(null)
  const chiudiTogli = useCallback(() => setDaTogliere(null), [])

  const caricaMembri = useCallback(async () => {
    const { data } = await supabase.from('profiles').select('id, nome, cognome, role')
      .eq('squadra_id', squadra.id).order('cognome')
    setMembri(ordinaPersone(data))
  }, [squadra?.id])

  useEffect(() => { if (squadra) caricaMembri() }, [squadra?.id, caricaMembri]) // eslint-disable-line react-hooks/exhaustive-deps

  async function trova(e) {
    e.preventDefault()
    setErrore('')
    setOk('')
    if (cerca.trim().length < 2) return setErrore('Scrivi almeno 2 lettere del nome, oppure l\'email completa.')
    setInvio('cerca')
    const { data, error } = await supabase.rpc('cerca_persone', { p_testo: cerca.trim(), p_squadra: squadra.id })
    setInvio('')
    if (error) return setErrore(messaggio(error))
    setRisultati(data || [])
  }

  async function aggiungi(p) {
    setErrore('')
    setOk('')
    setInvio(p.id)
    const { error } = await supabase.rpc('aggiungi_a_squadra', { p_persona: p.id, p_squadra: squadra.id })
    setInvio('')
    if (error) return setErrore(messaggio(error))
    setOk(`${p.nome} ${p.cognome || ''} è ora nella squadra ${squadra.nome}.`)
    setRisultati((r) => r?.map((x) => (x.id === p.id ? { ...x, squadra_id: squadra.id, squadra_nome: squadra.nome } : x)))
    caricaMembri()
  }

  // Nessuno entra in squadra senza volerlo: la persona riceve un invito e decide lei.
  // Se aveva già chiesto di entrare qui, l'invito vale come approvazione ed entra subito.
  async function invita(p) {
    setErrore('')
    setOk('')
    setInvio(p.id)
    const { data, error } = await supabase.rpc('chiedi_ingresso', { p_persona: p.id, p_squadra: squadra.id })
    setInvio('')
    if (error) return setErrore(messaggio(error))
    if (data === 'entrato') {
      setOk(`${p.nome} ${p.cognome || ''} aveva chiesto di entrare: ora è nella squadra ${squadra.nome}.`)
      setRisultati((r) => r?.map((x) => (x.id === p.id ? { ...x, squadra_id: squadra.id, squadra_nome: squadra.nome } : x)))
      return caricaMembri()
    }
    setOk(`Invito inviato a ${p.nome} ${p.cognome || ''}: entrerà in ${squadra.nome} quando lo accetta.`)
    setRisultati((r) => r?.map((x) => (x.id === p.id ? { ...x, richiesta_in_attesa: true } : x)))
  }

  async function togli(p, cancella) {
    setDaTogliere(null)
    setErrore('')
    setOk('')
    setInvio(p.id)
    const { error } = cancella
      ? await supabase.rpc('togli_e_cancella_attivita', { p_persona: p.id, p_squadra: squadra.id })
      : await supabase.rpc('togli_da_squadra', { p_persona: p.id })
    setInvio('')
    if (error) {
      return setErrore(cancella && /schema cache|does not exist/i.test(error.message)
        ? 'Manca un aggiornamento del database (migrazione 69): non ho tolto né cancellato niente.' : messaggio(error))
    }
    setOk(`${p.nome} ${p.cognome || ''} non è più nella squadra.${cancella ? ' Tempi, gare, presenze e punti sono stati cancellati.' : ''}`)
    setRisultati((r) => r?.map((x) => (x.id === p.id ? { ...x, squadra_id: null, squadra_nome: null } : x)))
    caricaMembri()
  }

  return (
    <AppShell titolo="Impostazioni" attiva="funzioni" indietro="/funzioni">
      {!pronto ? <p className="text-center text-slate-500 py-8">Carico…</p>
        : !squadra ? <SenzaSquadra />
        : (
          <>
            {errore && <p className="text-sm text-white bg-red-600 rounded-lg px-3 py-2 mb-3">{errore}</p>}
            {ok && <p className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2 mb-3">{ok}</p>}

            <CosaVedonoGliAltri key={squadra.id} squadra={squadra} />

            {persone && (<>
            <CodiceSquadra squadra={squadra} />
            <DomandeIngresso squadra={squadra} onCambio={caricaMembri} />

            <form onSubmit={trova} className="bg-white rounded-3xl p-5 shadow-card mb-3">
              <p className="font-bold">Aggiungi una persona a {squadra.nome}</p>
              <p className="text-xs text-slate-500 mb-3">
                Per nome trovi chi ha chiesto di entrare; chi non l'ha chiesto lo trovi con l'email completa con cui si è registrato.
                Gli arriva un invito ed entra solo se lo accetta.
              </p>
              <div className="flex gap-2">
                <input value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Nome, cognome o email"
                  autoComplete="off" className={CAMPO} />
                <button type="submit" disabled={invio === 'cerca'}
                  className="font-bold text-white bg-blue-600 disabled:opacity-60 rounded-xl px-4 shrink-0">
                  {invio === 'cerca' ? '…' : 'Cerca'}
                </button>
              </div>
              {risultati?.length === 0 && (
                <p className="text-sm text-slate-500 pt-3">Nessuno trovato. Se non ha ancora chiesto di entrare, cercalo con l'email completa.</p>
              )}
              {risultati?.map((p) => {
                const qui = p.squadra_id === squadra.id
                // solo l'admin vero mette le persone in squadra direttamente (e sé stesso); gli altri invitano
                const serveRichiesta = p.id !== user.id && !adminReale
                return (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-3 border-t border-gray-100 mt-3 first-of-type:mt-3">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{p.nome} {p.cognome}{p.id === user.id && <span className="text-xs font-bold text-blue-600"> (tu)</span>}</p>
                      <p className="text-xs text-slate-500">
                        {RUOLI[p.ruolo] || p.ruolo}{p.squadra_id && !qui ? ` · ora in ${p.squadra_nome || 'un\'altra squadra'}` : ''}
                        {serveRichiesta && !qui ? ' · entra solo se accetta' : ''}
                      </p>
                    </div>
                    {qui
                      ? <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-green-50 text-green-700 shrink-0">Già in squadra</span>
                      : serveRichiesta && p.richiesta_in_attesa
                      ? <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 shrink-0">Invito inviato</span>
                      : serveRichiesta
                      ? <button type="button" onClick={() => invita(p)} disabled={invio === p.id}
                          className="text-sm font-bold text-white bg-blue-600 disabled:opacity-60 rounded-full px-4 py-1.5 shrink-0">
                          {invio === p.id ? '…' : 'Invita'}
                        </button>
                      : <button type="button" onClick={() => aggiungi(p)} disabled={invio === p.id}
                          className="text-sm font-bold text-white bg-blue-600 disabled:opacity-60 rounded-full px-4 py-1.5 shrink-0">
                          {invio === p.id ? '…' : p.squadra_id ? 'Sposta qui' : 'Aggiungi'}
                        </button>}
                  </div>
                )
              })}
            </form>

            <GenitoriSquadra squadra={squadra} versione={membri} />

            <div className="bg-white rounded-3xl p-5 shadow-card">
              <p className="font-bold mb-1">Persone in {squadra.nome}</p>
              <p className="text-xs text-slate-500 mb-2">{membri.length} {membri.length === 1 ? 'persona' : 'persone'}. {puoCancellare ? 'Togliendo un atleta scegli se tenere o cancellare i suoi tempi.' : 'Togliendo qualcuno dalla squadra i suoi tempi restano salvati.'}</p>
              {membri.length === 0 && <p className="text-sm text-slate-500 py-3">Nessuno in squadra per ora.</p>}
              {membri.map((p, i) => (
                <div key={p.id} className={`flex items-center justify-between gap-3 py-3 ${i ? 'border-t border-gray-100' : ''}`}>
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{p.nome} {p.cognome}{p.id === user.id && <span className="text-xs font-bold text-blue-600"> (tu)</span>}</p>
                    <p className="text-xs text-slate-500">{RUOLI[p.role] || p.role}</p>
                  </div>
                  {p.role !== 'coach' && (
                    <button onClick={() => setDaTogliere(p)} disabled={invio === p.id}
                      className="text-sm font-semibold text-red-600 disabled:opacity-60 px-3 min-h-[44px] shrink-0">
                      {invio === p.id ? '…' : 'Togli'}
                    </button>
                  )}
                </div>
              ))}
            </div>
            {daTogliere && (
              <FinestraTogli nome={`${daTogliere.nome} ${daTogliere.cognome || ''}`.trim()} squadra={squadra.nome}
                chiediTempi={puoCancellare && (daTogliere.role === 'atleta' || (daTogliere.role === 'admin' && adminReale))}
                onTogli={(cancella) => togli(daTogliere, cancella)} onChiudi={chiudiTogli} />
            )}
            </>)}
          </>
        )}
    </AppShell>
  )
}
