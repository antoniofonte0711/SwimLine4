import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { useAuth } from '../../context/AuthContext'
import { scaricaCsv } from '../../lib/csv'
import { dataLocale } from '../../lib/lavori'
import { STATI, STATI_BREVI } from '../../lib/presenze'
import { SIGLE, chiaveSegno, contaMese, csvMese, giorniDelMese, nomeIntero, spostaMese } from '../../lib/segreteria'
import { storicoDal, useRegole } from '../../lib/regole'
import { FinoAQui } from '../DalPiano'
import { BOTTONE, Scheda } from '../admin/ui'

const COLORI = { presente: 'bg-emerald-100 text-emerald-800', assente: 'bg-red-100 text-red-800', non_penale: 'bg-amber-100 text-amber-800' }
const TASTI = { p: 'presente', a: 'assente', g: 'non_penale', Delete: null, Backspace: null }
const lettera = (g) => new Date(g + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'narrow' }).toUpperCase()
const festa = (g) => [0, 6].includes(new Date(g + 'T12:00:00').getDay())
const esteso = (g) => new Date(g + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })

// Il mese intero: atleti in riga, giorni in colonna. Prima si sceglie cosa segnare, poi si toccano le caselle:
// passando da P ad A a G un'assenza finta farebbe partire l'avviso ai genitori.
export default function PresenzeMese({ squadra, dati, mese, onMese }) {
  const { user } = useAuth()
  const { puo } = useRegole()
  const dal = storicoDal(puo)
  const [segni, setSegni] = useState(null) // { 'atleta|giorno': stato }
  const [pennello, setPennello] = useState('presente') // null = togli
  const [errore, setErrore] = useState('')
  const oggi = dataLocale()
  const interi = giorniDelMese(mese)
  const [primo, ultimo] = [interi[0], interi[interi.length - 1]]
  const giorni = interi.filter((g) => !dal || g >= dal)

  const carica = useCallback(async () => {
    const { data, error } = await supabase.rpc('gestione_presenze', { p_squadra: squadra.id, p_da: primo, p_a: ultimo })
    if (error) throw error
    return Object.fromEntries(data.map((r) => [chiaveSegno(r.atleta_id, r.data), r.stato]))
  }, [squadra.id, primo, ultimo])

  useEffect(() => {
    let attivo = true
    setSegni(null)
    setErrore('')
    carica().then((s) => { if (attivo) setSegni(s) }, () => { if (attivo) setErrore('Non riesco a caricare le presenze: riprova tra poco.') })
    return () => { attivo = false }
  }, [carica])

  // Si vede subito; se il salvataggio non riesce si rilegge dal database
  async function segna(atleti, giorno, stato) {
    if (!atleti.length) return
    setErrore('')
    setSegni((s) => ({ ...s, ...Object.fromEntries(atleti.map((a) => [chiaveSegno(a.id, giorno), stato || undefined])) }))
    const { error } = stato
      ? await supabase.from('presenze').upsert(atleti.map((a) => ({ atleta_id: a.id, data: giorno, stato, segnato_da: user.id })), { onConflict: 'atleta_id,data' })
      : await supabase.from('presenze').delete().in('atleta_id', atleti.map((a) => a.id)).eq('data', giorno)
    if (error) {
      setErrore('Non sono riuscito a salvare: ' + error.message)
      carica().then(setSegni, () => {})
    }
  }

  const tocca = (a, g) => {
    const attuale = segni[chiaveSegno(a.id, g)] || null
    if (attuale !== pennello) segna([a], g, pennello)
  }
  const mancanti = (g) => dati.atleti.filter((a) => !segni[chiaveSegno(a.id, g)])
  const presenti = (g) => dati.atleti.filter((a) => segni[chiaveSegno(a.id, g)] === 'presente').length
  const titolo = new Date(primo + 'T12:00:00').toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })

  return (
    <Scheda azioni={(
      <div className="flex flex-wrap items-center gap-2 w-full print:hidden">
        <button type="button" aria-label="Mese prima" onClick={() => onMese(spostaMese(mese, -1))} className={BOTTONE}>‹</button>
        <h2 className="font-display text-xl font-extrabold first-letter:uppercase min-w-[170px] text-center" aria-live="polite">{titolo}</h2>
        <button type="button" aria-label="Mese dopo" disabled={mese >= oggi.slice(0, 7)} onClick={() => onMese(spostaMese(mese, 1))} className={BOTTONE + ' mr-auto'}>›</button>
        <button type="button" disabled={!segni} onClick={() => scaricaCsv(csvMese(dati.atleti, giorni, segni), `presenze-${mese}.csv`)} className={BOTTONE}>Scarica per Excel</button>
        <button type="button" disabled={!segni} onClick={() => window.print()} className={BOTTONE}>Stampa</button>
      </div>
    )}>
      <style>{'@media print { @page { size: A4 landscape; margin: 10mm } body { background: #fff !important } }'}</style>
      <h2 className="hidden print:block text-lg font-bold mb-2">Presenze di {squadra.nome}, {titolo}</h2>
      {dal && primo < dal && <FinoAQui dal={dal} className="my-3 print:hidden" />}
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 my-3">{errore}</p>}
      {dati.presenze && (
        <div className="flex flex-wrap items-center gap-2 my-3 print:hidden" role="group" aria-label="Cosa segnare">
          <span className="text-sm font-bold">Segna:</span>
          {[...Object.entries(STATI_BREVI), [null, 'Togli']].map(([k, nome]) => (
            <button key={nome} type="button" aria-pressed={pennello === k} onClick={() => setPennello(k)}
              className={`min-h-[44px] rounded-xl px-4 text-sm font-extrabold ${pennello === k ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{nome}</button>
          ))}
          <span className="text-sm text-slate-500">poi tocca le caselle. Il numero del giorno segna presenti tutti quelli ancora vuoti.</span>
        </div>
      )}
      {!dati.atleti.length ? <p className="text-sm text-slate-500">Ancora nessun atleta in questa squadra.</p> : segni && (
        <div className="overflow-x-auto print:overflow-visible mt-3">
          <table className="w-full border-separate border-spacing-0 text-sm print:text-[10px]">
            <thead>
              <tr>
                <th className="sticky left-0 bg-white text-left pr-3 text-xs uppercase tracking-wide text-slate-500 z-10">Atleta</th>
                {giorni.map((g) => {
                  const vuoti = dati.presenze && g <= oggi ? mancanti(g) : []
                  return (
                    <th key={g} className={`p-0 text-center ${festa(g) ? 'bg-slate-100' : ''} ${g === oggi ? 'text-blue-600' : 'text-slate-600'}`}>
                      <button type="button" disabled={!vuoti.length} aria-label={`${esteso(g)}: segna presenti i ${vuoti.length} ancora vuoti`} title={vuoti.length ? 'Segna presenti quelli ancora vuoti' : undefined}
                        onClick={() => { if (window.confirm(`Segnare presenti ${vuoti.length} atleti per ${esteso(g)}?`)) segna(vuoti, g, 'presente') }}
                        className="w-full min-w-[28px] print:min-w-0 min-h-[44px] print:min-h-0 rounded-lg leading-tight enabled:hover:bg-schiuma">
                        <span className="block text-[11px] font-semibold">{lettera(g)}</span>{Number(g.slice(8))}
                      </button>
                    </th>
                  )
                })}
                <th className="pl-3 text-xs uppercase text-slate-500">Pres.</th>
                <th className="pl-3 text-xs uppercase text-slate-500">%</th>
              </tr>
            </thead>
            <tbody>
              {dati.atleti.map((a) => {
                const c = contaMese(a.id, giorni, segni)
                return (
                  <tr key={a.id}>
                    <th scope="row" className="sticky left-0 bg-white text-left font-bold pr-3 whitespace-nowrap border-t border-slate-100 z-10">{nomeIntero(a)}</th>
                    {giorni.map((g) => {
                      const stato = segni[chiaveSegno(a.id, g)]
                      return (
                        <td key={g} className={`p-px text-center border-t border-slate-100 ${festa(g) ? 'bg-slate-100' : ''}`}>
                          <button type="button" disabled={!dati.presenze || g > oggi} onClick={() => tocca(a, g)}
                            onKeyDown={(e) => {
                              const tasto = e.key.length === 1 ? e.key.toLowerCase() : e.key
                              if (e.ctrlKey || e.metaKey || e.altKey || !(tasto in TASTI)) return
                              e.preventDefault()
                              if ((stato || null) !== TASTI[tasto]) segna([a], g, TASTI[tasto])
                            }}
                            aria-label={`${nomeIntero(a)}, ${esteso(g)}: ${STATI[stato] || 'da segnare'}`}
                            className={`w-full min-w-[26px] print:min-w-0 h-8 print:h-5 rounded-md font-extrabold ${COLORI[stato] || 'enabled:hover:bg-schiuma'}`}>
                            {SIGLE[stato] || ''}
                          </button>
                        </td>
                      )
                    })}
                    <td className="pl-3 text-center font-bold tabular-nums border-t border-slate-100">{c.presenti}</td>
                    <td className="pl-3 text-center tabular-nums border-t border-slate-100">{c.percentuale ?? '—'}</td>
                  </tr>
                )
              })}
              <tr className="text-xs text-slate-600">
                <th scope="row" className="sticky left-0 bg-white text-left pr-3 py-2 border-t border-slate-200 z-10">Presenti</th>
                {giorni.map((g) => <td key={g} className={`text-center tabular-nums border-t border-slate-200 ${festa(g) ? 'bg-slate-100' : ''}`}>{presenti(g) || ''}</td>)}
                <td colSpan={2} className="border-t border-slate-200" />
              </tr>
            </tbody>
          </table>
          <p className="text-xs text-slate-500 mt-3">P presente, A assente, G assenza giustificata (non conta nella percentuale).</p>
        </div>
      )}
      {dati.presenze && <p className="text-xs text-slate-500 mt-1 print:hidden">Le assenze degli ultimi 7 giorni avvisano i genitori, quelle più vecchie no.</p>}
    </Scheda>
  )
}
