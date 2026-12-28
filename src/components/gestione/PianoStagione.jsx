import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { caricaTutto } from '../../lib/caricaTutto'
import { righeStagione, settimaneStagione } from '../../lib/campo'
import { dataLocale } from '../../lib/lavori'
import { useRegole } from '../../lib/regole'
import { PERIODI, applicaPeriodo, periodoDi, salvaPeriodi, usePeriodiSquadra } from '../../lib/periodi'
import { addGiorni } from '../../lib/pianoSquadra'
import { stagione } from '../../lib/previsioni'
import { km } from '../../lib/riepilogo'
import { BOTTONE, Scheda, Scheletro } from '../admin/ui'

const d = (g, opzioni = { day: 'numeric', month: 'short' }) => new Date(g + 'T12:00:00').toLocaleDateString('it-IT', opzioni)

// La stagione intera, settimana per settimana: carico e scarico, gare, km scritti e km fatti
export default function PianoStagione({ squadra, onSettimana }) {
  const oggi = dataLocale()
  const corrente = stagione(oggi).inizio
  const [inizio, setInizio] = useState(corrente)
  const [righe, setRighe] = useState(null)
  const [errore, setErrore] = useState('')
  const { puo } = useRegole()
  const conPeriodi = puo('p_periodi') // carico e scarico: dal piano Base
  const tuttiPeriodi = usePeriodiSquadra(squadra.id)
  const periodi = conPeriodi ? tuttiPeriodi : []
  const persone = squadra.persone.filter((p) => p.ruolo !== 'genitore').map((p) => p.id).join()

  const carica = useCallback(async () => {
    const { fine } = stagione(inizio)
    const lunedi = settimaneStagione({ inizio, fine })
    const [da, a] = [lunedi[0], addGiorni(lunedi[lunedi.length - 1], 6)]
    const [p, g, u] = await Promise.all([
      caricaTutto(() => supabase.from('allenamenti_squadra').select('data, righe, pubblicato, visibilita').eq('squadra_id', squadra.id).gte('data', da).lte('data', a)),
      persone ? caricaTutto(() => supabase.from('gare').select('id, nome_gara, data_gara').in('atleta_id', persone.split(',')).gte('data_gara', da).lte('data_gara', a)) : { data: [] },
      supabase.from('gare_squadra').select('nome, data').eq('squadra_id', squadra.id).gte('data', da).lte('data', a),
    ])
    if (p.error || g.error) return setErrore('Non riesco a caricare la stagione: riprova tra poco.')
    setRighe(righeStagione({ lunedi, piani: p.data || [], gare: [...(g.data || []), ...(u.data || [])], oggi }))
  }, [inizio, squadra.id, persone, oggi])
  useEffect(() => { setRighe(null); setErrore(''); carica() }, [carica])

  async function segna(lunedi, tipo) {
    setErrore('')
    const attuale = periodoDi(periodi, lunedi)
    const e = await salvaPeriodi(squadra.id, applicaPeriodo(periodi, lunedi, addGiorni(lunedi, 6), attuale === tipo ? null : tipo))
    if (e) setErrore(e)
  }

  const massimo = Math.max(1, ...(righe || []).map((r) => r.previsti))
  const anno = Number(inizio.slice(0, 4))
  const totale = (k) => km((righe || []).reduce((s, r) => s + r[k], 0))

  return (
    <Scheda>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <button type="button" aria-label="Stagione prima" onClick={() => setInizio(`${anno - 1}-09-01`)} className={BOTTONE}>‹</button>
        <h2 className="font-display text-xl font-extrabold min-w-[170px] text-center">Stagione {anno}/{String(anno + 1).slice(2)}</h2>
        <button type="button" aria-label="Stagione dopo" disabled={inizio >= corrente} onClick={() => setInizio(`${anno + 1}-09-01`)} className={BOTTONE + ' mr-auto'}>›</button>
        {righe && <span className="text-sm font-bold text-slate-600">{totale('fatti')} km fatti · {totale('previsti')} km scritti</span>}
      </div>
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mb-3">{errore}</p>}
      {!righe ? !errore && <Scheletro righe={6} /> : (
        <>
          <div className="overflow-x-auto">
            <div className="flex items-end gap-[3px] min-w-[860px] h-[190px]" role="group" aria-label="Chilometri settimana per settimana">
              {righe.map((r) => {
                const tipo = periodoDi(periodi, r.lunedi)
                return (
                  <button key={r.lunedi} type="button" onClick={() => onSettimana(r.lunedi)}
                    aria-label={`Settimana del ${d(r.lunedi)}: ${km(r.previsti)} km scritti, ${km(r.fatti)} fatti${r.gare.length ? `, ${r.gare.length} gare` : ''}`}
                    title={`${d(r.lunedi)}: ${km(r.fatti)} / ${km(r.previsti)} km${r.gare.length ? ' · ' + r.gare.map((g) => g.nome).join(', ') : ''}`}
                    className="group flex-1 h-full flex flex-col justify-end items-stretch min-w-0">
                    <span aria-hidden="true" className="h-4 text-[11px] leading-4 text-center">{r.gare.length ? '🏁' : ''}</span>
                    <span aria-hidden="true" className="relative flex-1">
                      <span className="absolute inset-x-0 bottom-0 rounded-t bg-blue-200 group-hover:bg-blue-300" style={{ height: `${(r.previsti / massimo) * 100}%` }} />
                      <span className="absolute inset-x-0 bottom-0 rounded-t bg-blue-600" style={{ height: `${(r.fatti / massimo) * 100}%` }} />
                    </span>
                    <span aria-hidden="true" className={`h-2 mt-1 rounded-full ${tipo ? PERIODI[tipo].pallino : 'bg-slate-200'}`} />
                    <span aria-hidden="true" className="h-4 text-[10px] leading-4 font-bold text-slate-500 whitespace-nowrap">{Number(r.lunedi.slice(8)) <= 7 ? d(r.lunedi, { month: 'short' }) : ''}</span>
                  </button>
                )
              })}
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-2 mb-4">
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-blue-600 mr-1" />fatti (allenamenti pubblicati fino a oggi)
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-blue-200 ml-3 mr-1" />scritti
            {conPeriodi && Object.values(PERIODI).map((p) => <span key={p.sigla}><span className={`inline-block w-2.5 h-2.5 rounded-full ml-3 mr-1 ${p.pallino}`} />{p.nome}</span>)}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-[15px]">
              <thead><tr className="text-left text-xs uppercase tracking-wide text-slate-500"><th className="py-2">Settimana</th>{conPeriodi && <th>Periodo</th>}<th className="text-right">Allenamenti</th><th className="text-right">Km scritti</th><th className="text-right">Km fatti</th><th className="pl-6">Gare</th></tr></thead>
              <tbody>
                {righe.map((r) => {
                  const attuale = periodoDi(periodi, r.lunedi)
                  const questa = oggi >= r.lunedi && oggi <= addGiorni(r.lunedi, 6)
                  return (
                    <tr key={r.lunedi} className={`border-t border-slate-100 ${questa ? 'bg-schiuma' : ''}`}>
                      <td className="py-1 pr-3 whitespace-nowrap"><button type="button" onClick={() => onSettimana(r.lunedi)} className="min-h-[36px] font-bold text-blue-600">{d(r.lunedi)} – {d(addGiorni(r.lunedi, 6))}</button></td>
                      {conPeriodi && <td className="pr-3 whitespace-nowrap" role="group" aria-label={`Periodo della settimana del ${d(r.lunedi)}`}>
                        {Object.entries(PERIODI).map(([k, p]) => (
                          <button key={k} type="button" aria-pressed={attuale === k} aria-label={p.nome} title={p.nome} onClick={() => segna(r.lunedi, k)}
                            className={`min-h-[32px] min-w-[36px] mr-1 rounded-lg text-xs font-extrabold ${attuale === k ? `${p.colore} ring-2 ring-blue-500` : 'bg-slate-100 text-slate-400'}`}>{k}</button>
                        ))}
                      </td>}
                      <td className="text-right tabular-nums">{r.allenamenti || '—'}</td>
                      <td className="text-right tabular-nums">{r.previsti ? km(r.previsti) : '—'}</td>
                      <td className="text-right tabular-nums font-bold">{r.fatti ? km(r.fatti) : '—'}</td>
                      <td className="pl-6 text-sm">{r.gare.map((g) => `${g.nome} (${d(g.data)})`).join(', ')}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Scheda>
  )
}
