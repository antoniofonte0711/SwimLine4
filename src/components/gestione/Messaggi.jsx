import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { BOTTONE_PIENO, plurale, Scheda, Scheletro } from '../admin/ui'

const CAMPO = 'border border-slate-200 bg-bordo rounded-xl px-3 text-sm font-semibold'
const CHI = { tutti: 'Atleti e genitori', atleti: 'Solo atleti', genitori: 'Solo genitori' }

// Un messaggio a una squadra o a più squadre: arriva nell'app e sul telefono.
// squadre: quelle a cui si può scrivere da qui; nomi: quelli di tutte le squadre che si gestiscono.
export default function Messaggi({ squadre, nomi, insieme }) {
  const [verso, setVerso] = useState(insieme ? 'tutte' : squadre[0].id)
  const [a, setA] = useState('tutti')
  const [titolo, setTitolo] = useState('')
  const [testo, setTesto] = useState('')
  const [lista, setLista] = useState(null)
  const [invio, setInvio] = useState(false)
  const [esito, setEsito] = useState('')
  const [errore, setErrore] = useState('')

  const ids = squadre.map((s) => s.id).join()
  const carica = useCallback(async () => {
    const { data, error } = await supabase.rpc('gestione_comunicazioni')
    if (error) setErrore('Non riesco a leggere i messaggi già mandati.')
    const qui = ids.split(',')
    setLista((data || []).filter((m) => m.squadre.some((id) => qui.includes(id))))
  }, [ids])
  useEffect(() => { carica() }, [carica])

  async function manda(e) {
    e.preventDefault()
    const scelte = verso === 'tutte' ? squadre : squadre.filter((s) => s.id === verso)
    const dove = verso === 'tutte' ? insieme : `la squadra ${scelte[0].nome}`
    if (!window.confirm(`Mandare "${titolo.trim()}" a ${dove} (${CHI[a].toLowerCase()})? Una volta mandato non si ritira.`)) return
    setInvio(true)
    setErrore('')
    setEsito('')
    const { data, error } = await supabase.rpc('gestione_comunica', { p_squadre: scelte.map((s) => s.id), p_a: a, p_titolo: titolo, p_testo: testo })
    if (error) setErrore('Messaggio non partito: ' + error.message)
    else {
      setEsito(`Mandato a ${plurale(data, 'persona', 'persone')}.`)
      setTitolo('')
      setTesto('')
      await carica()
    }
    setInvio(false)
  }

  return (
    <>
      <Scheda titolo="Nuovo messaggio" nota="Arriva nelle notifiche dell'app, e sul telefono a chi le ha accese.">
        <form onSubmit={manda} className="flex flex-col gap-3 max-w-2xl">
          <div className="flex flex-wrap gap-2">
            <label className="text-xs font-bold text-slate-600">A
              <select value={verso} onChange={(e) => setVerso(e.target.value)} className={CAMPO + ' block min-h-[44px] mt-1'}>
                {insieme && <option value="tutte">{insieme[0].toUpperCase() + insieme.slice(1)}</option>}
                {squadre.map((s) => <option key={s.id} value={s.id}>Squadra {s.nome}</option>)}
              </select>
            </label>
            <label className="text-xs font-bold text-slate-600">Chi lo riceve
              <select value={a} onChange={(e) => setA(e.target.value)} className={CAMPO + ' block min-h-[44px] mt-1'}>
                {Object.entries(CHI).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
              </select>
            </label>
          </div>
          <label className="text-xs font-bold text-slate-600">Titolo
            <input required maxLength={80} value={titolo} onChange={(e) => setTitolo(e.target.value)} className={CAMPO + ' block w-full min-h-[44px] mt-1'} />
          </label>
          <label className="text-xs font-bold text-slate-600">Messaggio
            <textarea required rows={4} maxLength={900} value={testo} onChange={(e) => setTesto(e.target.value)} className={CAMPO + ' block w-full py-2 mt-1'} />
            <span className="font-semibold text-slate-500">{testo.length}/900</span>
          </label>
          {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2">{errore}</p>}
          {esito && <p role="status" className="text-sm font-semibold text-emerald-700 bg-emerald-50 rounded-xl px-3 py-2">{esito}</p>}
          <button type="submit" disabled={invio || !titolo.trim() || !testo.trim()} className={BOTTONE_PIENO + ' self-start disabled:opacity-50'}>{invio ? 'Mando…' : 'Manda'}</button>
        </form>
      </Scheda>
      <Scheda titolo="Già mandati">
        {!lista ? <Scheletro righe={3} /> : !lista.length ? <p className="text-sm text-slate-500">Ancora nessun messaggio.</p> : (
          <ul>
            {lista.map((m) => (
              <li key={m.id} className="border-t border-slate-100 py-3">
                <p className="flex flex-wrap items-baseline gap-x-3"><b>{m.titolo}</b>
                  <span className="text-xs text-slate-500">{new Date(m.creata_il).toLocaleString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</span></p>
                <p className="text-sm whitespace-pre-wrap">{m.testo}</p>
                <p className="text-xs text-slate-500 mt-1">{m.squadre.map((id) => nomi[id]).filter(Boolean).join(', ')} · {CHI[m.a].toLowerCase()} · {plurale(m.persone, 'persona', 'persone')}{m.autore ? ` · da ${m.autore}` : ''}</p>
              </li>
            ))}
          </ul>
        )}
      </Scheda>
    </>
  )
}
