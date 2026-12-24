import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import ConEmoji from './ConEmoji'

// Il capo di una società con un piano pagato: le sue squadre, quante ne può ancora aggiungere
// e il codice da mandare al coach di ognuna (migrazione 88). Per tutti gli altri non compare.
const mostra = (codice) => `${codice.slice(0, 4)}-${codice.slice(4)}`

export default function MiaSocieta() {
  const [societa, setSocieta] = useState(null)
  const [nome, setNome] = useState('')
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')
  const [copiato, setCopiato] = useState('')

  const carica = useCallback(async () => {
    const { data } = await supabase.rpc('mia_societa')
    setSocieta(data || null)
  }, [])
  useEffect(() => { carica() }, [carica])

  async function azione(rpc, args) {
    setInvio(true)
    setErrore('')
    const { error } = await supabase.rpc(rpc, args)
    setInvio(false)
    if (error) return setErrore(error.message)
    setNome('')
    carica()
  }

  async function manda(s) {
    const testo = `La tua squadra "${s.nome}" è pronta su SwimLine4. Vai su ${window.location.origin}/registrati, scegli Coach, poi "Ho il codice titolare" e scrivi: ${mostra(s.codice)}. Vale una volta sola.`
    try {
      if (navigator.share) await navigator.share({ text: testo })
      else {
        await navigator.clipboard.writeText(testo)
        setCopiato(s.id)
      }
    } catch (e) {
      if (e?.name !== 'AbortError') setErrore('Non riesco a copiare: ricopia il codice a mano.')
    }
  }

  if (!societa) return null
  const squadre = societa.squadre || []
  const libere = societa.massimo - squadre.length
  return (
    <section className="mb-4 rounded-3xl bg-white p-5 shadow-card" aria-label="La tua società">
      <h2 className="font-display text-xl font-extrabold text-abisso">{societa.nome}</h2>
      <p className="mb-2 text-sm text-slate-500">{squadre.length} {squadre.length === 1 ? 'squadra' : 'squadre'} su {societa.massimo}. A ogni coach mandi il codice della sua.</p>
      {squadre.map((s) => (
        <div key={s.id} className="flex items-center justify-between gap-3 border-t border-slate-100 py-3">
          <div className="min-w-0">
            <p className="truncate font-bold text-abisso">{s.nome}</p>
            <p className="text-sm text-slate-500">{s.coach ? `Coach: ${s.coach}` : s.codice ? <>Codice <b className="tracking-wider text-abisso">{mostra(s.codice)}</b></> : 'Senza coach'}</p>
          </div>
          {!s.coach && (s.codice
            ? <button type="button" onClick={() => manda(s)} className="min-h-[44px] shrink-0 rounded-campo bg-schiuma px-4 font-bold text-blue-700">{copiato === s.id ? 'Copiato' : 'Manda'}</button>
            : <button type="button" disabled={invio} onClick={() => azione('capo_codice_titolare', { p_squadra: s.id })} className="min-h-[44px] shrink-0 rounded-campo bg-schiuma px-4 font-bold text-blue-700 disabled:opacity-50">Crea codice</button>)}
        </div>
      ))}
      {libere > 0 && (
        <form onSubmit={(e) => { e.preventDefault(); azione('capo_crea_squadra', { p_nome: nome }) }} className="border-t border-slate-100 pt-3">
          <label htmlFor="squadra-societa" className="mb-1 block font-bold text-abisso"><ConEmoji>Aggiungi una squadra</ConEmoji></label>
          <div className="flex gap-2">
            <input id="squadra-societa" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} placeholder="Es. Esordienti A"
              className="min-h-[46px] w-full rounded-2xl border border-slate-200 bg-bordo px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400" />
            <button disabled={invio || nome.trim().length < 2} className="min-h-[46px] shrink-0 rounded-2xl bg-blue-600 px-4 font-bold text-white disabled:opacity-50">Aggiungi</button>
          </div>
        </form>
      )}
      {errore && <p role="alert" className="mt-3 rounded-xl bg-red-600 px-3 py-2 text-sm text-white">{errore}</p>}
    </section>
  )
}
