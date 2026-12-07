import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useMiaSquadra } from '../lib/pianoSquadra'

// Profilo del coach, sezione "Allenatori" (migrazione 59):
// - primo coach: vede gli altri coach, approva o rifiuta chi chiede, toglie un secondo coach
// - secondo coach: vede chi allena con lui e può uscire
// - coach senza essere primo o secondo: chiede di allenare in una squadra (scrive il nome).
//   Il primo coach non passa da solo a un'altra squadra (migrazione 62)
const CARD = 'bg-white rounded-3xl p-5 mb-3 shadow-card'
const CAMPO = 'w-full min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white'
const nome = (c) => `${c.nome || ''} ${c.cognome || ''}`.trim() || 'Coach'
const MANCA = 'Manca un aggiornamento del database: esegui 59_secondo_coach.sql su Supabase.'
const messaggio = (e) => (/function|schema cache|does not exist/i.test(e?.message || '') ? MANCA : e?.message || 'errore')

// Oggi del primo coach: chi chiede di allenare la squadra, con Approva / Rifiuta (senza andare nel Profilo)
export function RichiesteCoach({ squadra }) {
  const { user, profile } = useAuth()
  const [lista, setLista] = useState([])
  const [invio, setInvio] = useState(false)
  const [msg, setMsg] = useState({})

  const carica = useCallback(async () => {
    if (!squadra?.id) return
    const { data } = await supabase.rpc('allenatori_squadra', { p_squadra: squadra.id })
    const sonoPrimo = profile?.role === 'admin' || (data || []).some((c) => c.primo && c.coach_id === user.id)
    setLista(sonoPrimo ? (data || []).filter((c) => c.stato === 'in_attesa') : [])
  }, [squadra?.id, user.id, profile?.role])
  useEffect(() => { carica() }, [carica])

  async function rispondi(c, accetta) {
    setInvio(true)
    setMsg({})
    const { error } = await supabase.rpc('rispondi_coach_squadra', { p_squadra: squadra.id, p_coach: c.coach_id, p_accetta: accetta })
    setInvio(false)
    if (error) return setMsg({ errore: messaggio(error) })
    setMsg({ ok: accetta ? `${nome(c)} ora è coach della squadra.` : 'Richiesta rifiutata.' })
    carica()
  }

  if (!lista.length && !msg.ok && !msg.errore) return null
  return (
    <section className={CARD} aria-label="Richieste di altri coach">
      {lista.map((c) => <Richiesta key={c.coach_id} c={c} invio={invio} onRispondi={rispondi} />)}
      {msg.ok && <p role="status" className="text-sm text-green-700 bg-green-50 rounded-xl px-3 py-2">{msg.ok}</p>}
      {msg.errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2">{msg.errore}</p>}
    </section>
  )
}

// La richiesta di un altro coach, con le due risposte
function Richiesta({ c, invio, onRispondi }) {
  return (
    <div className="bg-amber-50 rounded-2xl p-3 mb-2">
      <p className="text-sm text-amber-900"><b>{nome(c)}</b> chiede di allenare la squadra con te: vedrebbe gli atleti e potrebbe modificare allenamenti e gare. Approva solo se è davvero il tuo collega.</p>
      <div className="grid grid-cols-2 gap-2 mt-2">
        <button type="button" disabled={invio} onClick={() => onRispondi(c, true)}
          className="min-h-[44px] rounded-xl font-bold text-white bg-emerald-600 disabled:opacity-50">Approva</button>
        <button type="button" disabled={invio} onClick={() => onRispondi(c, false)}
          className="min-h-[44px] rounded-xl font-bold text-slate-700 bg-white border border-slate-200 disabled:opacity-50">Rifiuta</button>
      </div>
    </div>
  )
}

export default function AllenatoriSquadra() {
  const { user, profile, ricaricaProfilo } = useAuth()
  const { squadra } = useMiaSquadra()
  const [lista, setLista] = useState(null)
  const [mie, setMie] = useState([])
  const [testo, setTesto] = useState('')
  const [msg, setMsg] = useState({})
  const [invio, setInvio] = useState('')

  const carica = useCallback(async () => {
    const [{ data: a, error }, { data: r }] = await Promise.all([
      squadra?.id ? supabase.rpc('allenatori_squadra', { p_squadra: squadra.id }) : { data: [] },
      supabase.rpc('mie_richieste_coach'),
    ])
    if (error) { setMsg({ errore: messaggio(error) }); return setLista([]) }
    setLista(a || [])
    setMie((r || []).filter((x) => x.stato === 'in_attesa'))
  }, [squadra?.id])
  useEffect(() => { carica() }, [carica])

  const sonoPrimo = !!lista?.find((c) => c.primo && c.coach_id === user.id) || profile?.role === 'admin'
  const sonoVice = !!lista?.find((c) => !c.primo && c.stato === 'approvato' && c.coach_id === user.id)

  async function azione(chiave, rpc, args, ok) {
    setInvio(chiave)
    setMsg({})
    const { data, error } = await supabase.rpc(rpc, args)
    setInvio('')
    if (error) return setMsg({ errore: messaggio(error) })
    setMsg({ ok: typeof ok === 'function' ? ok(data) : ok })
    await carica()
    ricaricaProfilo?.()
  }

  const approvati = (lista || []).filter((c) => c.stato === 'approvato')
  const inAttesa = (lista || []).filter((c) => c.stato === 'in_attesa')

  return (
    <section className={CARD} aria-label="Allenatori della squadra">
      <p className="font-display text-xl font-extrabold text-abisso">Allenatori</p>
      <p className="text-sm text-slate-500 mb-3">
        Più coach nella stessa squadra: vedono e modificano tutto come te. Il primo coach approva gli altri, ha l'ultima parola ed è l'unico che, togliendo un atleta, può cancellare tutti i suoi dati in una volta.
      </p>

      {approvati.map((c) => (
        <div key={c.coach_id} className="flex items-center justify-between gap-2 border-t border-slate-100 py-2.5">
          <div className="min-w-0">
            <p className="font-semibold text-abisso truncate">{nome(c)}{c.coach_id === user.id ? ' (tu)' : ''}</p>
            <p className="text-xs text-slate-500">{c.primo ? 'Primo coach' : 'Secondo coach'}</p>
          </div>
          {!c.primo && (sonoPrimo || c.coach_id === user.id) && (
            <button type="button" disabled={!!invio}
              onClick={() => window.confirm(c.coach_id === user.id ? `Uscire da ${squadra?.nome || 'questa squadra'}?` : `Togliere ${nome(c)} dagli allenatori?`)
                && azione(c.coach_id, 'togli_coach_squadra', { p_squadra: squadra.id, p_coach: c.coach_id }, c.coach_id === user.id ? 'Sei uscito dalla squadra.' : `${nome(c)} non è più coach della squadra.`)}
              className="shrink-0 min-h-[40px] px-3 rounded-full text-sm font-bold text-red-600 bg-red-50 disabled:opacity-50">
              {c.coach_id === user.id ? 'Esci' : 'Togli'}
            </button>
          )}
        </div>
      ))}

      {sonoPrimo && inAttesa.map((c) => (
        <Richiesta key={c.coach_id} c={c} invio={!!invio} onRispondi={(x, accetta) => azione(x.coach_id, 'rispondi_coach_squadra',
          { p_squadra: squadra.id, p_coach: x.coach_id, p_accetta: accetta }, accetta ? `${nome(x)} ora è coach della squadra.` : 'Richiesta rifiutata.')} />
      ))}

      {/* chi non è già primo o secondo coach può chiedere di entrare in una squadra */}
      {lista && !sonoVice && !sonoPrimo && (
        <details className="border-t border-slate-100 pt-2 mt-1" open={mie.length > 0 || undefined}>
          <summary className="min-h-[44px] flex items-center text-sm font-bold text-blue-700 cursor-pointer">Alleni in una squadra con un altro coach?</summary>
          {mie.map((r) => (
            <p key={r.squadra_id} className="text-sm text-amber-800 bg-amber-50 rounded-xl px-3 py-2 mb-2">
              Hai chiesto di allenare <b>{r.squadra_nome}</b>: aspetta che il primo coach ti approvi.
            </p>
          ))}
          <p className="text-xs text-slate-500 mb-2">Scrivi il nome della squadra come lo vede il suo coach. Lui riceve l'avviso e ti approva.</p>
          <div className="flex gap-2">
            <input className={CAMPO} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Nome della squadra" aria-label="Nome della squadra" maxLength={60} />
            <button type="button" disabled={!testo.trim() || !!invio}
              onClick={() => azione('chiedi', 'chiedi_di_allenare', { p_nome: testo }, (n) => `Richiesta mandata al coach di ${n}.`).then(() => setTesto(''))}
              className="shrink-0 min-h-[46px] px-4 rounded-2xl font-bold text-white bg-blue-600 disabled:opacity-50">Chiedi</button>
          </div>
        </details>
      )}

      {msg.ok && <p role="status" className="text-sm text-green-700 bg-green-50 rounded-xl px-3 py-2 mt-2">{msg.ok}</p>}
      {msg.errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mt-2">{msg.errore}</p>}
    </section>
  )
}
