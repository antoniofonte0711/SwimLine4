import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useAuth } from '../../context/AuthContext'
import { useRegole } from '../../lib/regole'
import { elencoGare, giorniSettimana } from '../../lib/campo'
import { dataLocale } from '../../lib/lavori'
import { addGiorni, metriPiano, minutiPiano } from '../../lib/pianoSquadra'
import { momentoSpostato, programmato } from '../../lib/programmazione'
import { km } from '../../lib/riepilogo'
import { useTipiLavoro } from '../../lib/useTipiLavoro'
import EditorAllenamento from '../EditorAllenamento'
import PeriodoSettimana from '../PeriodoSettimana'
import { BOTTONE, BOTTONE_PIENO, Scheda, Scheletro } from '../admin/ui'

const d = (g, opzioni) => new Date(g + 'T12:00:00').toLocaleDateString('it-IT', opzioni)
const esteso = (g) => d(g, { weekday: 'long', day: 'numeric', month: 'long' })
const stato = (p) => (p.visibilita === 'coach' ? ['Solo coach', 'bg-slate-200 text-slate-700'] : !p.pubblicato ? ['Bozza', 'bg-amber-50 text-amber-800']
  : programmato(p) ? ['Programmato', 'bg-violet-50 text-violet-800'] : ['Pubblicato', 'bg-emerald-50 text-emerald-700'])
const rigaBreve = (r) => `${r.ripetizioni > 1 ? `${r.ripetizioni}×` : ''}${r.distanza || ''} ${r.stile || ''} ${r.tipo_lavoro || ''}`.trim()

// La settimana di allenamenti: sette giorni affiancati. Si scrive con lo stesso editor dell'app,
// si copia (anche in un'altra squadra che alleno) e si sposta toccando "Copia" o "Sposta" e poi il giorno.
export default function Settimana({ squadra, altre, giorno, scrivi, onApri }) {
  const { user } = useAuth()
  const { puo } = useRegole()
  useTipiLavoro()
  const giorni = giorniSettimana(giorno)
  const [primo, ultimo] = [giorni[0], giorni[6]]
  const [dati, setDati] = useState(null) // { piani: { data: piano }, gare: [] }
  const [preso, setPreso] = useState(null) // { piano, modo: 'copia' | 'sposta' }
  const [destinazione, setDestinazione] = useState(squadra.id)
  const [errore, setErrore] = useState('')
  const [ok, setOk] = useState('')
  const [invio, setInvio] = useState(false)
  const persone = squadra.persone.filter((p) => p.ruolo !== 'genitore').map((p) => p.id).join()

  const carica = useCallback(async () => {
    const [p, g, u] = await Promise.all([
      supabase.from('allenamenti_squadra').select('*').eq('squadra_id', squadra.id).gte('data', primo).lte('data', ultimo),
      persone ? supabase.from('gare').select('nome_gara, data_gara').in('atleta_id', persone.split(',')).gte('data_gara', primo).lte('data_gara', ultimo) : { data: [] },
      supabase.from('gare_squadra').select('nome, data').eq('squadra_id', squadra.id).gte('data', primo).lte('data', ultimo),
    ])
    if (p.error) return setErrore('Non riesco a caricare gli allenamenti: riprova tra poco.')
    setDati({ piani: Object.fromEntries((p.data || []).map((x) => [x.data, x])), gare: elencoGare([...(g.data || []), ...(u.data || [])]) })
  }, [squadra.id, primo, ultimo, persone])
  useEffect(() => { setDati(null); carica() }, [carica])
  useEffect(() => {
    if (!preso) return
    const esc = (e) => e.key === 'Escape' && setPreso(null)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [preso])

  if (scrivi) {
    return (
      <div className="w-full max-w-2xl">
        <EditorAllenamento key={giorno} squadra={{ id: squadra.id, nome: squadra.nome, coach_id: squadra.coach.find((c) => c.stato === 'primo')?.id || user.id }}
          giorno={giorno} onChiudi={(messaggio) => { setOk(messaggio || ''); onApri(giorno, false) }} />
      </div>
    )
  }

  // la copia nasce sempre come bozza: la pubblica il coach quando vuole
  const copiaDi = (p, squadraId, data) => ({
    squadra_id: squadraId, coach_id: user.id, data, titolo: p.titolo, categorie: p.categorie || [], righe: p.righe || [],
    visibilita: p.visibilita, pubblicato: false, visibile_dal: null,
  })

  async function metti(data, presa = preso, inSquadra = destinazione) {
    const { piano, modo } = presa
    const stessa = inSquadra === piano.squadra_id
    if (stessa && data === piano.data) return setPreso(null)
    setErrore('')
    setOk('')
    setInvio(true)
    const fine = (messaggio, errato) => {
      setInvio(false)
      setPreso(null)
      if (errato) setErrore(errato)
      else setOk(messaggio)
      carica()
    }
    const { data: la, error: e0 } = await supabase.from('allenamenti_squadra').select('id').eq('squadra_id', inSquadra).eq('data', data).maybeSingle()
    if (e0) return fine('', 'Non riesco a controllare quel giorno: ' + e0.message)
    const nomeSquadra = stessa ? '' : ` in ${altre.find((s) => s.id === inSquadra)?.nome || squadra.nome}`
    if (la && !window.confirm(`${esteso(data)}${nomeSquadra} c'è già un allenamento: sostituirlo? Non si potrà recuperare.`)) return fine('')
    if (modo === 'copia') {
      const { error } = await supabase.from('allenamenti_squadra').upsert(copiaDi(piano, inSquadra, data), { onConflict: 'squadra_id,data' })
      return fine(`Copiato a ${esteso(data)}${nomeSquadra}, come bozza.`, error && 'Non sono riuscito a copiare: ' + error.message)
    }
    // spostare: i tempi già scritti dagli atleti quel giorno vanno con l'allenamento
    const ids = persone ? persone.split(',') : []
    const { data: tempi } = ids.length ? await supabase.from('allenamenti').select('id').in('atleta_id', ids).eq('data_allenamento', piano.data) : { data: [] }
    if (la) {
      const { error } = await supabase.from('allenamenti_squadra').delete().eq('squadra_id', inSquadra).eq('data', data)
      if (error) return fine('', 'Non sono riuscito a togliere l\'allenamento che c\'era: ' + error.message)
    }
    const dal = momentoSpostato(piano, data)
    const { error } = await supabase.from('allenamenti_squadra').update({ data, ...(dal && { visibile_dal: dal }) }).eq('id', piano.id)
    if (error) return fine('', 'Non sono riuscito a spostarlo: ' + error.message)
    if (tempi?.length) {
      const { error: e2 } = await supabase.from('allenamenti').update({ data_allenamento: data }).in('id', tempi.map((t) => t.id))
      if (e2) return fine('', `Allenamento spostato, ma i tempi degli atleti sono rimasti a ${esteso(piano.data)}: ${e2.message}`)
    }
    fine(`Spostato a ${esteso(data)}${tempi?.length ? ', con i tempi degli atleti' : ''}.`)
  }

  // riempie solo i giorni vuoti con quelli della settimana prima
  async function copiaSettimana() {
    setErrore('')
    setOk('')
    setInvio(true)
    const { data: prima, error } = await supabase.from('allenamenti_squadra').select('*').eq('squadra_id', squadra.id).gte('data', addGiorni(primo, -7)).lte('data', addGiorni(primo, -1))
    const nuove = (prima || []).filter((p) => p.righe?.length && !dati.piani[addGiorni(p.data, 7)]).map((p) => copiaDi(p, squadra.id, addGiorni(p.data, 7)))
    if (error || !nuove.length) {
      setInvio(false)
      return error ? setErrore('Non sono riuscito a leggere la settimana prima: ' + error.message) : setOk('Niente da copiare: la settimana prima è vuota o questi giorni sono già scritti.')
    }
    const { error: e2 } = await supabase.from('allenamenti_squadra').insert(nuove)
    setInvio(false)
    if (e2) setErrore('Non sono riuscito a copiare: ' + e2.message)
    else setOk(`Copiati ${nuove.length} allenamenti come bozze.`)
    carica()
  }

  const piani = Object.values(dati?.piani || {})
  const scrive = puo('c_pubblica')
  const oggi = dataLocale()

  return (
    <Scheda>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <button type="button" aria-label="Settimana prima" onClick={() => onApri(addGiorni(primo, -7), false)} className={BOTTONE}>‹</button>
        <h2 className="font-display text-xl font-extrabold min-w-[230px] text-center" aria-live="polite">{d(primo, { day: 'numeric', month: 'short' })} – {d(ultimo, { day: 'numeric', month: 'short', year: 'numeric' })}</h2>
        <button type="button" aria-label="Settimana dopo" onClick={() => onApri(addGiorni(primo, 7), false)} className={BOTTONE}>›</button>
        {!giorni.includes(oggi) && <button type="button" onClick={() => onApri(oggi, false)} className={BOTTONE}>Oggi</button>}
        <span className="text-sm font-bold text-slate-600 mr-auto ml-2">{km(piani.reduce((s, p) => s + metriPiano(p.righe || []), 0))} km scritti</span>
        <PeriodoSettimana squadraId={squadra.id} giorno={primo} />
        {scrive && <button type="button" disabled={!dati || invio} onClick={copiaSettimana} className={BOTTONE}>Copia la settimana prima</button>}
      </div>

      {preso && (
        <div role="status" className="flex flex-wrap items-center gap-3 bg-schiuma rounded-2xl px-4 py-3 mb-3">
          <b className="mr-auto">{preso.modo === 'copia' ? 'Copia' : 'Sposta'} l'allenamento di {esteso(preso.piano.data)}: scegli il giorno (anche in un'altra settimana).</b>
          {preso.modo === 'copia' && altre.length > 0 && (
            <label className="text-sm font-semibold">In{' '}
              <select value={destinazione} onChange={(e) => setDestinazione(e.target.value)} className="min-h-[40px] border border-slate-300 rounded-xl px-2 bg-white font-semibold">
                <option value={squadra.id}>{squadra.nome}</option>
                {altre.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </label>
          )}
          <button type="button" onClick={() => setPreso(null)} className="min-h-[40px] rounded-xl px-3 text-sm font-extrabold bg-white text-slate-600">Annulla</button>
        </div>
      )}
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mb-3">{errore}</p>}
      {ok && <p role="status" className="text-sm font-semibold text-emerald-700 bg-emerald-50 rounded-xl px-3 py-2 mb-3">{ok}</p>}

      {!dati ? <Scheletro righe={4} /> : (
        <div className="overflow-x-auto">
          <div className="grid grid-cols-7 gap-2 min-w-[980px] items-stretch">
            {giorni.map((g) => {
              const p = dati.piani[g]
              const pieno = p?.righe?.length > 0
              const [nome, tinta] = p ? stato(p) : []
              return (
                <section key={g} aria-label={esteso(g)}
                  onDragOver={(e) => preso && e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (preso && !invio) metti(g) }}
                  className={`flex flex-col min-w-0 rounded-2xl border p-2.5 ${g === oggi ? 'border-blue-600 border-2' : 'border-slate-200'} ${preso ? 'bg-schiuma/40' : 'bg-white'}`}>
                  <p className={`text-xs font-extrabold uppercase ${g === oggi ? 'text-blue-600' : 'text-slate-500'}`}>{d(g, { weekday: 'short', day: 'numeric' })}</p>
                  {dati.gare.filter((x) => x.data === g).map((x) => <p key={x.chiave} className="mt-1.5 text-xs font-bold rounded-lg bg-violet-50 text-violet-800 px-2 py-1">🏁 {x.nome}</p>)}
                  {p && (
                    <div draggable={scrive && puo('c_sposta')} onDragStart={(e) => { e.dataTransfer.setData('text/plain', p.id); setPreso({ piano: p, modo: 'sposta' }); setDestinazione(squadra.id) }} onDragEnd={() => setPreso(null)} className="mt-2">
                      <span className={`inline-block text-[11px] font-extrabold rounded-full px-2 py-0.5 ${tinta}`}>{nome}</span>
                      <p className="font-display text-2xl font-extrabold leading-tight mt-1">{km(metriPiano(p.righe || []))} <span className="text-sm">km</span></p>
                      {minutiPiano(p.righe || []) > 0 && <p className="text-xs text-slate-500">{minutiPiano(p.righe)} min</p>}
                      {p.titolo && <p className="text-sm font-bold break-words">{p.titolo}</p>}
                      <ul className="mt-1 text-xs text-slate-600 space-y-0.5">
                        {(p.righe || []).slice(0, 8).map((r, i) => <li key={i} className="break-words">{rigaBreve(r)}</li>)}
                        {p.righe?.length > 8 && <li>+ altri {p.righe.length - 8}</li>}
                      </ul>
                    </div>
                  )}
                  <div className="mt-auto pt-3 flex flex-col gap-1.5">
                    {preso ? (
                      <button type="button" disabled={invio} onClick={() => metti(g)} className={BOTTONE_PIENO + ' !px-2'}>Metti qui</button>
                    ) : scrive && (
                      <>
                        <button type="button" onClick={() => { setOk(''); onApri(g, true) }} className={(pieno ? BOTTONE : BOTTONE_PIENO) + ' !px-2'} aria-label={`${p ? 'Modifica' : 'Scrivi'} ${esteso(g)}`}>{p ? 'Modifica' : '+ Scrivi'}</button>
                        {pieno && (
                          <div className="flex gap-1">
                            {[['copia', 'Copia'], ...(puo('c_sposta') ? [['sposta', 'Sposta']] : [])].map(([modo, testo]) => (
                              <button key={modo} type="button" onClick={() => { setOk(''); setDestinazione(squadra.id); setPreso({ piano: p, modo }) }}
                                className="flex-1 min-h-[36px] rounded-lg text-xs font-extrabold bg-slate-100 text-slate-600">{testo}</button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </section>
              )
            })}
          </div>
        </div>
      )}
    </Scheda>
  )
}
