import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useAuth } from '../../context/AuthContext'
import { aperte, COLONNE, diSocieta, inOrdine } from '../../lib/assistenza'
import { ErroriApp } from '../SegnalazioniAdmin'
import { BOTTONE_PIENO, Indietro, Scheletro } from './ui'

const quando = (d) => new Date(d).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const TASTO = 'min-h-[40px] rounded-xl px-3 text-sm font-extrabold'

// Bacheca dell'assistenza (migrazione 96): società a sinistra, una colonna per stato
export default function Assistenza({ onIndietro, societaFissa = null }) {
  const { user } = useAuth()
  const [lista, setLista] = useState(null)
  const [persone, setPersone] = useState({})
  const [societa, setSocieta] = useState([])
  const [scelta, setScelta] = useState(societaFissa || '')
  const [aperta, setAperta] = useState(null)
  const [nuova, setNuova] = useState(null)
  const [risposta, setRisposta] = useState('')
  const [errore, setErrore] = useState('')

  const carica = useCallback(async () => {
    const [{ data, error }, so] = await Promise.all([
      supabase.from('segnalazioni').select('*').order('created_at', { ascending: false }).limit(300),
      supabase.from('societa').select('id, nome').order('nome'),
    ])
    if (error) return setErrore('Non riesco a caricare le segnalazioni: ricarica la pagina.')
    setLista(data || [])
    setSocieta(so.data || [])
    const ids = [...new Set((data || []).map((s) => s.autore_id).filter(Boolean))]
    if (!ids.length) return
    const { data: p } = await supabase.from('profiles').select('id, nome, cognome, role').in('id', ids)
    setPersone(Object.fromEntries((p || []).map((x) => [x.id, `${x.nome || ''} ${x.cognome || ''}`.trim()])))
  }, [])
  // si rilegge ogni mezzo minuto: un "c'è ancora" deve comparire senza ricaricare
  useEffect(() => {
    carica()
    const t = setInterval(carica, 30000)
    return () => clearInterval(t)
  }, [carica])

  async function esegui(richiesta) {
    setErrore('')
    const { error } = await richiesta
    if (error) setErrore(error.message)
    await carica()
    return !error
  }
  const cambia = (id, stato, urgente = null) => esegui(supabase.rpc('assistenza_cambia', { p_id: id, p_stato: stato, p_urgente: urgente }))

  const chi = (s) => (s.autore_id === user.id ? 'Aggiunta da te' : persone[s.autore_id] || 'Account eliminato')
  const nomeSocieta = (id) => societa.find((x) => x.id === id)?.nome || 'Senza società'
  const visibili = diSocieta(lista || [], scelta)
  const s = lista?.find((x) => x.id === aperta)
  const voci = [['', 'Generale'], ...societa.map((x) => [x.id, x.nome]), ['senza', 'Senza società']]

  async function aggiungi(e) {
    e.preventDefault()
    if (!nuova.testo.trim()) return
    const ok = await esegui(supabase.from('segnalazioni').insert({
      autore_id: user.id, testo: nuova.testo.trim().slice(0, 2000), urgente: nuova.urgente, societa_id: nuova.societa || null,
    }))
    if (ok) setNuova(null)
  }

  async function invia(e) {
    e.preventDefault()
    if (await esegui(supabase.rpc('assistenza_scrivi', { p_id: s.id, p_testo: risposta }))) setRisposta('')
  }

  return (
    <>
      {!societaFissa && <Indietro onClick={onIndietro} />}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="font-display text-[34px] font-extrabold leading-tight">Assistenza</h1>
        <button type="button" onClick={() => setNuova({ testo: '', urgente: false, societa: scelta === 'senza' ? '' : scelta })} className={BOTTONE_PIENO}>+ Attività</button>
      </div>
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2">{errore}</p>}

      {nuova && (
        <form onSubmit={aggiungi} className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col gap-3 max-w-xl">
          <textarea aria-label="Cosa c’è da fare" autoFocus rows={3} maxLength={2000} value={nuova.testo} onChange={(e) => setNuova({ ...nuova, testo: e.target.value })}
            placeholder="Cosa c’è da fare" className="w-full border border-slate-300 rounded-xl px-3 py-2" />
          <div className="flex items-center gap-3 flex-wrap">
            <select aria-label="Società" value={nuova.societa} onChange={(e) => setNuova({ ...nuova, societa: e.target.value })} className="min-h-[44px] border border-slate-300 rounded-xl px-3 text-sm font-semibold bg-white">
              <option value="">Senza società</option>
              {societa.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
            </select>
            <label className="flex items-center gap-2 min-h-[44px] text-sm font-bold"><input type="checkbox" checked={nuova.urgente} onChange={(e) => setNuova({ ...nuova, urgente: e.target.checked })} className="w-5 h-5" /> Urgente</label>
            <button type="submit" disabled={!nuova.testo.trim()} className={BOTTONE_PIENO + ' ml-auto disabled:opacity-50'}>Aggiungi</button>
            <button type="button" onClick={() => setNuova(null)} className={TASTO + ' bg-slate-100 text-slate-600'}>Annulla</button>
          </div>
        </form>
      )}

      <div className="flex flex-col lg:flex-row gap-4">
        <nav aria-label="Società" hidden={!!societaFissa} style={societaFissa ? { display: 'none' } : undefined} className="lg:w-[220px] shrink-0 self-start w-full bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {voci.map(([id, nome]) => (
            <button key={id} type="button" onClick={() => setScelta(id)} aria-current={scelta === id ? 'page' : undefined}
              className={`w-full flex items-center gap-2 min-h-[50px] px-4 border-b border-slate-100 text-left font-semibold ${scelta === id ? 'bg-schiuma text-blue-600' : 'hover:bg-slate-50'}`}>
              <span className="mr-auto">{nome}</span>
              {aperte(diSocieta(lista || [], id)) > 0 && <span className="min-w-[24px] h-6 px-1.5 rounded-full bg-blue-600 text-white text-xs font-extrabold flex items-center justify-center">{aperte(diSocieta(lista || [], id))}</span>}
            </button>
          ))}
        </nav>

        {!lista ? <div className="flex-1"><Scheletro righe={5} /></div> : (
          <div className="flex-1 min-w-0 flex gap-3 overflow-x-auto pb-2 items-start">
            {COLONNE.map((c) => {
              const carte = inOrdine(visibili.filter((x) => x.stato === c.id))
              return (
                <section key={c.id} aria-label={c.nome} className="flex-1 min-w-[210px] flex flex-col gap-2 rounded-2xl bg-slate-100/70 p-2 min-h-[240px]"
                  onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData('text'); if (id) cambia(id, c.id) }}>
                  <h2 className="flex items-center gap-2 px-1 py-1">
                    <span className={`rounded-lg px-2 py-1 text-xs font-extrabold uppercase text-white ${c.colore}`}>{c.nome}</span>
                    <span className="text-sm font-bold text-slate-500">{carte.length}</span>
                  </h2>
                  {carte.map((x) => (
                    <button key={x.id} type="button" draggable onDragStart={(e) => e.dataTransfer.setData('text', x.id)} onClick={() => { setAperta(x.id); setRisposta('') }}
                      className="text-left bg-white border border-slate-200 rounded-xl p-3 hover:border-blue-200 hover:shadow-md transition">
                      <span className="block font-bold line-clamp-3 break-words">{x.testo}</span>
                      <span className="block text-[13px] text-slate-500 mt-1">{chi(x)} · {nomeSocieta(x.societa_id)}</span>
                      <span className="flex items-center gap-2 mt-2 text-xs font-bold text-slate-500">
                        <span>{quando(x.created_at)}</span>
                        {x.risposte.length > 0 && <span>💬 {x.risposte.length}</span>}
                        {x.urgente && <span className="ml-auto text-red-700">⚑ Urgente</span>}
                      </span>
                    </button>
                  ))}
                </section>
              )
            })}
          </div>
        )}
      </div>

      {s && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/40" onClick={() => setAperta(null)}>
          <div role="dialog" aria-modal="true" aria-label="Segnalazione" className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white rounded-t-2xl sm:rounded-2xl p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <p className="text-sm text-slate-500">{chi(s)} · {nomeSocieta(s.societa_id)} · {quando(s.created_at)}</p>
            <p className="whitespace-pre-wrap break-words font-semibold mt-2">{s.testo}</p>
            {s.dispositivo && <p className="text-[11px] text-slate-500 mt-2 break-all">{s.pagina ? `${s.pagina} · ` : ''}{s.dispositivo}</p>}

            <div className="flex flex-wrap gap-2 mt-4" role="group" aria-label="Stato">
              {COLONNE.filter((c) => c.id !== 'ancora').map((c) => (
                <button key={c.id} type="button" aria-pressed={s.stato === c.id} onClick={() => cambia(s.id, c.id)}
                  className={`${TASTO} ${s.stato === c.id ? `${c.colore} text-white` : 'bg-slate-100 text-slate-700'}`}>{c.id === 'nuova' ? 'Nuova' : c.nome}</button>
              ))}
              <button type="button" aria-pressed={s.urgente} onClick={() => cambia(s.id, null, !s.urgente)}
                className={`${TASTO} ml-auto ${s.urgente ? 'bg-red-600 text-white' : 'bg-red-50 text-red-700'}`}>⚑ Urgente</button>
            </div>

            {s.risposte.map((r, i) => (
              <div key={i} className={`mt-3 rounded-xl px-3 py-2 ${r.admin ? 'bg-schiuma ml-8' : 'bg-slate-100 mr-8'}`}>
                <p className="text-xs font-bold text-slate-500">{r.admin || s.autore_id === user.id ? 'Tu' : chi(s)} · {quando(r.il)}</p>
                <p className="text-sm whitespace-pre-wrap break-words">{r.testo}</p>
              </div>
            ))}

            <form onSubmit={invia} className="mt-4">
              <textarea aria-label="Rispondi" rows={3} maxLength={1000} value={risposta} onChange={(e) => setRisposta(e.target.value)}
                placeholder={s.autore_id === user.id ? 'Aggiungi una nota' : 'Rispondi: gli arriva una notifica'} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
              <div className="flex gap-2 mt-2">
                <button type="submit" disabled={!risposta.trim()} className={BOTTONE_PIENO + ' disabled:opacity-50'}>Invia</button>
                <button type="button" onClick={async () => { if (window.confirm('Eliminare questa segnalazione? Non si può annullare.')) { await esegui(supabase.from('segnalazioni').delete().eq('id', s.id)); setAperta(null) } }}
                  className={TASTO + ' text-red-700'}>Elimina</button>
                <button type="button" onClick={() => setAperta(null)} className={TASTO + ' ml-auto text-slate-500'}>Chiudi</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {!societaFissa && <ErroriApp />}
    </>
  )
}
