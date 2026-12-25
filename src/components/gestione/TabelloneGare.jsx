import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'
import { caricaTutto } from '../../lib/caricaTutto'
import { tabellone } from '../../lib/campo'
import { dataLocale } from '../../lib/lavori'
import { BOTTONE, BOTTONE_PIENO, Scheda, Scheletro, Vuoto } from '../admin/ui'

const d = (g, opzioni = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(g + 'T12:00:00').toLocaleDateString('it-IT', opzioni)

// Le gare in arrivo: chi va, a quali gare, con che tempo. Da ogni gara esce il foglio convocati da stampare.
export default function TabelloneGare({ squadra }) {
  const [t, setT] = useState(null)
  const [errore, setErrore] = useState('')
  const [foglio, setFoglio] = useState(null) // chiave della gara del foglio convocati
  const [indicazioni, setIndicazioni] = useState('')
  const atleti = squadra.persone.filter((p) => p.ruolo !== 'genitore')
  const persone = atleti.map((p) => p.id).join()

  const carica = useCallback(async () => {
    const { data, error } = persone
      ? await caricaTutto(() => supabase.from('gare').select('*').in('atleta_id', persone.split(',')))
      : { data: [] }
    if (error) return setErrore('Non riesco a caricare le gare: riprova tra poco.')
    setT(tabellone(data || [], dataLocale()))
  }, [persone])
  useEffect(() => { carica() }, [carica])

  if (errore) return <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2">{errore}</p>
  if (!t) return <Scheletro righe={5} />

  const prove = (a, g) => t.celle[`${a.id}|${g.data}|${g.nome}`] || []
  const convocati = (g) => atleti.filter((a) => prove(a, g).some((p) => !p.daConfermare))
  const gara = t.gare.find((g) => g.chiave === foglio)

  if (gara) {
    const chi = convocati(gara)
    const attesa = atleti.filter((a) => prove(a, gara).some((p) => p.daConfermare)).length
    return (
      <Scheda>
        <style>{'@media print { @page { size: A4; margin: 14mm } body { background: #fff !important } }'}</style>
        <div className="print:hidden flex flex-wrap gap-2 mb-4">
          <button type="button" onClick={() => setFoglio(null)} className={BOTTONE + ' mr-auto'}>← Tabellone</button>
          <button type="button" onClick={() => window.print()} className={BOTTONE_PIENO}>Stampa</button>
        </div>
        <h2 className="font-display text-2xl font-extrabold">Convocati: {gara.nome}</h2>
        <p className="font-semibold first-letter:uppercase">{d(gara.data, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}{gara.luogo ? ` · ${gara.luogo}` : ''}{gara.orario ? ` · prima gara alle ${gara.orario.slice(0, 5)}` : ''}</p>
        <p className="text-slate-600">{squadra.nome} · {chi.length} {chi.length === 1 ? 'atleta' : 'atleti'}</p>
        {gara.note && <p className="mt-1">{gara.note}</p>}
        <label className="print:hidden block mt-3 text-sm font-semibold text-slate-600">Ritrovo e indicazioni (compaiono sul foglio)
          <textarea value={indicazioni} onChange={(e) => setIndicazioni(e.target.value)} rows={2} maxLength={600} placeholder="Es. Ritrovo alle 8:00 all'ingresso, cuffia della squadra"
            className="mt-1 w-full border border-slate-200 bg-bordo rounded-xl px-3 py-2 text-sm font-semibold" />
        </label>
        {indicazioni && <p className="hidden print:block mt-2 whitespace-pre-wrap font-semibold">{indicazioni}</p>}
        <table className="w-full mt-4 text-[15px] print:text-[13px]">
          <thead><tr className="text-left text-xs uppercase tracking-wide text-slate-500"><th className="py-2">Atleta</th><th>Gare (orario e tempo)</th><th className="w-[140px]">Conferma</th></tr></thead>
          <tbody>
            {chi.map((a) => (
              <tr key={a.id} className="border-t border-slate-300 align-top">
                <td className="py-2 font-bold">{a.nome}</td>
                <td className="py-2">{prove(a, gara).filter((p) => !p.daConfermare).map((p) => <span key={p.id} className="block">{p.prova}{p.orario ? ` · ${p.orario}` : ''}{p.iscrizione || p.personale ? ` · ${p.iscrizione || p.personale}` : ''}</span>)}</td>
                <td />
              </tr>
            ))}
          </tbody>
        </table>
        {attesa > 0 && <p className="print:hidden text-sm text-amber-800 bg-amber-50 rounded-xl px-3 py-2 mt-3">{attesa} {attesa === 1 ? 'atleta ha una gara' : 'atleti hanno gare'} da confermare: non compare sul foglio. Confermala dalla pagina Gare.</p>}
      </Scheda>
    )
  }

  return (
    <Scheda titolo="Gare in arrivo" nota="Il tempo è quello di iscrizione; se manca, il migliore già nuotato (scritto in grigio)."
      azioni={<Link to="/gare" className={BOTTONE + ' flex items-center'}>Assegna le gare</Link>}>
      {t.gare.length === 0 ? <Vuoto titolo="Nessuna gara in arrivo">Si assegnano dalla pagina Gare dell'app.</Vuoto> : (
        <div className="overflow-x-auto">
          <table className="text-sm border-separate border-spacing-0 min-w-full">
            <thead>
              <tr>
                <th className="sticky left-0 bg-white text-left pr-4 text-xs uppercase tracking-wide text-slate-500 z-10">Atleta</th>
                {t.gare.map((g) => (
                  <th key={g.chiave} className="text-left align-top px-3 py-2 min-w-[170px] max-w-[230px]">
                    <span className="block text-xs font-extrabold uppercase text-blue-600">{d(g.data)}</span>
                    <span className="block font-bold">{g.nome}</span>
                    {g.luogo && <span className="block text-xs font-semibold text-slate-500">{g.luogo}</span>}
                    <button type="button" disabled={!convocati(g).length} onClick={() => { setIndicazioni(''); setFoglio(g.chiave) }} className="mt-1 min-h-[36px] rounded-lg px-2.5 text-xs font-extrabold bg-schiuma text-blue-600 disabled:opacity-40">Foglio convocati ({convocati(g).length})</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {atleti.map((a) => (
                <tr key={a.id}>
                  <th scope="row" className="sticky left-0 bg-white text-left font-bold pr-4 whitespace-nowrap border-t border-slate-100 z-10">{a.nome}</th>
                  {t.gare.map((g) => (
                    <td key={g.chiave} className="px-3 py-2 align-top border-t border-slate-100">
                      {prove(a, g).map((p) => (
                        <p key={p.id} className="whitespace-nowrap">
                          <b>{p.prova}</b>{' '}
                          {p.iscrizione ? <span className="tabular-nums">{p.iscrizione}</span> : p.personale && <span className="tabular-nums text-slate-400">{p.personale}</span>}
                          {p.daConfermare && <span className="ml-1 text-xs font-bold text-amber-700">da confermare</span>}
                        </p>
                      ))}
                      {!prove(a, g).length && <span aria-label="non va" className="text-slate-300">—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Scheda>
  )
}
