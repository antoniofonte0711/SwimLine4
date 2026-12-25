import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { BOTTONE_PIENO, Salvato } from '../admin/ui'
import ImportaAtleti from './ImportaAtleti'

// Modulo d'iscrizione online della società, richieste arrivate e importazione
export default function Iscrizioni({ societaId, squadre }) {
  const [modulo, setModulo] = useState(null)
  const [richieste, setRichieste] = useState([])
  const [gruppi, setGruppi] = useState({})
  const [esito, setEsito] = useState('')
  const [giro, setGiro] = useState(0)

  const carica = useCallback(async () => {
    const [m, r] = await Promise.all([supabase.rpc('modulo_stato', { p_societa: societaId }), supabase.rpc('iscrizioni_lista', { p_societa: societaId })])
    setModulo(m.data?.[0] || null)
    setRichieste(r.data || [])
  }, [societaId])
  useEffect(() => { carica() }, [carica])

  const link = modulo && `${window.location.origin}/iscrizione/${modulo.chiave}`

  async function imposta(attivo, nuovo = false) {
    if (nuovo && !window.confirm('Fare un link nuovo? Quello di prima non funziona più.')) return
    const { error } = await supabase.rpc('modulo_imposta', { p_societa: societaId, p_attivo: attivo, p_nuovo: nuovo })
    setEsito(error ? 'Errore: ' + error.message : '')
    carica()
  }

  async function copia() {
    try { await navigator.clipboard.writeText(link); setEsito('Link copiato') } catch { setEsito('Errore: copialo a mano') }
  }

  async function chiudi(r, squadra) {
    if (!squadra && !window.confirm(`Scartare la richiesta di ${r.nome} ${r.cognome}? Si cancella.`)) return
    const { error } = await supabase.rpc('iscrizione_chiudi', { p_id: r.id, p_squadra: squadra })
    if (error) return setEsito('Errore: ' + error.message)
    setEsito(squadra ? `${r.nome} è nella lista del gruppo: mandagli il codice` : '')
    setGiro((n) => n + 1)
    carica()
  }

  return (
    <div className="flex flex-col gap-5">
      <section aria-label="Modulo d'iscrizione" className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-3">
        <div>
          <h2 className="font-display text-[22px] font-extrabold">Modulo d’iscrizione online</h2>
          <p className="text-sm text-slate-500">Un link da mandare a chi vuole iscriversi. Non serve avere un account.</p>
        </div>
        {!modulo?.attivo ? (
          <button type="button" onClick={() => imposta(true)} className={BOTTONE_PIENO + ' self-start'}>Accendi il modulo</button>
        ) : (
          <>
            <p className="rounded-xl bg-slate-50 px-3 py-3 text-sm font-semibold break-all select-all">{link}</p>
            <div className="flex gap-2 flex-wrap">
              <button type="button" onClick={copia} className={BOTTONE_PIENO}>Copia il link</button>
              <button type="button" onClick={() => imposta(false)} className="min-h-[44px] rounded-xl px-4 text-sm font-extrabold bg-slate-100 text-slate-700">Spegni</button>
              <button type="button" onClick={() => imposta(true, true)} className="min-h-[44px] px-3 text-sm font-extrabold text-blue-600">Cambia link</button>
            </div>
          </>
        )}
        <Salvato stato={esito} />
      </section>

      {richieste.length > 0 && (
        <section aria-label="Richieste di iscrizione" className="bg-white border border-slate-200 rounded-2xl p-5">
          <h2 className="font-display text-[22px] font-extrabold mb-1">Richieste ({richieste.length})</h2>
          {richieste.map((r) => {
            const g = gruppi[r.id] || squadre[0]?.id
            return (
              <div key={r.id} className="border-t border-slate-100 py-3 flex items-start gap-3 flex-wrap">
                <div className="mr-auto text-sm">
                  <b className="text-base">{r.nome} {r.cognome}</b>
                  <p className="text-slate-600">Nato il {new Date(r.data_nascita + 'T12:00').toLocaleDateString('it-IT')} · {r.email}{r.telefono && ` · ${r.telefono}`}</p>
                  {r.genitore && <p className="text-slate-600">Genitore: {r.genitore}</p>}
                  {r.note && <p className="text-slate-500">{r.note}</p>}
                </div>
                <select aria-label={`Gruppo per ${r.nome}`} value={g || ''} onChange={(e) => setGruppi({ ...gruppi, [r.id]: e.target.value })} className="min-h-[44px] border border-slate-300 rounded-xl px-2 text-sm font-semibold bg-white">
                  {squadre.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </select>
                <button type="button" onClick={() => chiudi(r, g)} disabled={!g} className={BOTTONE_PIENO + ' disabled:opacity-50'}>Accetta</button>
                <button type="button" onClick={() => chiudi(r, null)} className="min-h-[44px] px-2 text-sm font-extrabold text-red-700">Scarta</button>
              </div>
            )
          })}
        </section>
      )}
      <ImportaAtleti key={giro} squadre={squadre} />
    </div>
  )
}
