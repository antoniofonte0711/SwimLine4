import { useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { scaricaCsv } from '../../lib/csv'
import { dataLocale } from '../../lib/lavori'
import { dataIt, nomeIntero } from '../../lib/segreteria'
import { STATI_QUOTA, csvQuote, euro, leggiImporto, perScadenza, statoQuota, totaliQuote } from '../../lib/societa'
import { BOTTONE, BOTTONE_PIENO, plurale, Scheda, Vuoto } from '../admin/ui'

const CAMPO = 'min-h-[44px] border border-slate-200 bg-bordo rounded-xl px-3 text-sm font-semibold'
const TINTA = { scaduta: 'bg-red-50 text-red-700', da_pagare: 'bg-amber-50 text-amber-800', pagata: 'bg-emerald-50 text-emerald-700' }

const scritto = (n) => Number(n).toFixed(2).replace('.', ',')

// Il registro delle quote: chi ha pagato, chi no e quando scade. Nessun incasso dall'app.
export default function Quote({ societa, squadre, quote, onCambiato }) {
  const [nuova, setNuova] = useState({ causale: '', importo: '', scadenza: '', chi: 'tutti' })
  const [filtro, setFiltro] = useState({ stato: '', squadra: '', causale: '' })
  const [scelte, setScelte] = useState(() => new Set())
  const [invio, setInvio] = useState(false)
  const [esito, setEsito] = useState('')
  const [errore, setErrore] = useState('')

  const atleti = squadre.flatMap((s) => s.persone.filter((p) => p.ruolo !== 'genitore').map((p) => ({ ...p, squadra: s.id })))
  const nomeSquadra = (id) => squadre.find((s) => s.id === id)?.nome || 'Fuori squadra'
  const destinatari = nuova.chi === 'tutti' ? atleti : atleti.filter((a) => a.squadra === nuova.chi || a.id === nuova.chi)
  const causali = [...new Set(quote.map((q) => q.causale))].sort((a, b) => a.localeCompare(b, 'it'))
  const righe = perScadenza(quote).filter((q) => (!filtro.stato || statoQuota(q) === filtro.stato)
    && (!filtro.squadra || q.squadra_id === filtro.squadra) && (!filtro.causale || q.causale === filtro.causale))
  // si agisce solo su quello che si vede
  const selezionate = righe.filter((q) => scelte.has(q.id))
  const daPagare = selezionate.filter((q) => !q.pagata_il)
  const totali = totaliQuote(quote)

  async function fai(rpc, args, messaggio) {
    setInvio(true)
    setErrore('')
    setEsito('')
    const { data, error } = await supabase.rpc(rpc, args)
    if (error) setErrore(error.message)
    else if (messaggio) setEsito(messaggio(data))
    await onCambiato()
    setInvio(false)
    return !error
  }

  async function crea(e) {
    e.preventDefault()
    const importo = leggiImporto(nuova.importo)
    if (!importo) return setErrore('Scrivi l\'importo in euro, per esempio 45 o 45,50.')
    if (!window.confirm(`Creare "${nuova.causale.trim()}" di ${euro(importo)} per ${plurale(destinatari.length, 'atleta', 'atleti')}?`)) return
    const riuscito = await fai('quote_crea', { p_societa: societa.id, p_atleti: destinatari.map((a) => a.id), p_causale: nuova.causale, p_importo: importo, p_scadenza: nuova.scadenza },
      (n) => (n ? `Quota creata per ${plurale(n, 'atleta', 'atleti')}.` : 'Questi atleti l\'avevano già.'))
    if (riuscito) setNuova({ causale: '', importo: '', scadenza: '', chi: 'tutti' })
  }

  async function cambiaImporto(q, campo) {
    const importo = leggiImporto(campo.value)
    if (importo === Number(q.importo)) return
    if (!importo || !(await fai('quote_importo', { p_id: q.id, p_importo: importo }))) {
      campo.value = scritto(q.importo)
      if (!importo) setErrore('Importo non valido: è rimasto quello di prima.')
    }
  }

  const segna = (lista, pagata) => fai('quote_segna', { p_ids: lista.map((q) => q.id), p_pagata: pagata },
    (n) => (pagata ? `${plurale(n, 'quota segnata pagata', 'quote segnate pagate')}.` : `${plurale(n, 'quota torna', 'quote tornano')} da pagare.`))
  const sollecita = () => window.confirm(`Mandare il promemoria per ${plurale(daPagare.length, 'quota', 'quote')} ad atleti e genitori?`)
    && fai('quote_sollecita', { p_ids: daPagare.map((q) => q.id) }, (n) => (n ? `Promemoria mandato per ${plurale(n, 'quota', 'quote')}.` : 'Già avvisati negli ultimi 3 giorni.'))
  const elimina = () => window.confirm(`Eliminare ${plurale(selezionate.length, 'quota', 'quote')}? Non si possono recuperare.`)
    && fai('quote_elimina', { p_ids: selezionate.map((q) => q.id) }, (n) => `${plurale(n, 'quota eliminata', 'quote eliminate')}.`)

  const spunta = (id) => setScelte((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n })

  return (
    <>
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-3">
        {[['Da incassare', totali.da_incassare, ''], ['Di cui scaduto', totali.scaduto, totali.scaduto ? 'text-red-700' : ''], ['Incassato', totali.incassato, '']].map(([nome, n, tinta]) => (
          <div key={nome} className="bg-white border border-slate-200 rounded-2xl px-5 py-4">
            <b className={`block font-display text-[28px] leading-none ${tinta}`}>{euro(n)}</b>
            <span className="text-sm text-slate-600">{nome}</span>
          </div>
        ))}
      </div>

      <Scheda titolo="Nuova quota" nota="È solo un registro: i soldi si incassano come sempre, fuori dall'app.">
        <form onSubmit={crea} className="flex flex-wrap gap-2 items-end">
          <label className="text-xs font-bold text-slate-600 flex-1 min-w-[200px]">Per cosa
            <input required maxLength={80} value={nuova.causale} onChange={(e) => setNuova({ ...nuova, causale: e.target.value })} placeholder="Retta di gennaio" className={CAMPO + ' block w-full mt-1'} />
          </label>
          <label className="text-xs font-bold text-slate-600">Importo €
            <input required inputMode="decimal" value={nuova.importo} onChange={(e) => setNuova({ ...nuova, importo: e.target.value })} className={CAMPO + ' block w-[110px] mt-1'} />
          </label>
          <label className="text-xs font-bold text-slate-600">Scadenza
            <input required type="date" value={nuova.scadenza} onChange={(e) => setNuova({ ...nuova, scadenza: e.target.value })} className={CAMPO + ' block mt-1'} />
          </label>
          <label className="text-xs font-bold text-slate-600">A chi
            <select value={nuova.chi} onChange={(e) => setNuova({ ...nuova, chi: e.target.value })} className={CAMPO + ' block mt-1'}>
              <option value="tutti">Tutti gli atleti ({atleti.length})</option>
              {squadre.map((s) => <option key={s.id} value={s.id}>Squadra {s.nome}</option>)}
              <optgroup label="Un atleta">
                {[...atleti].sort((a, b) => a.nome.localeCompare(b.nome, 'it')).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
              </optgroup>
            </select>
          </label>
          <button type="submit" disabled={invio || !destinatari.length} className={BOTTONE_PIENO + ' disabled:opacity-50'}>Crea per {destinatari.length}</button>
        </form>
      </Scheda>

      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2">{errore}</p>}
      {esito && <p role="status" className="text-sm font-semibold text-emerald-700 bg-emerald-50 rounded-xl px-3 py-2">{esito}</p>}

      <Scheda>
        <div className="flex flex-wrap gap-2 mb-3">
          <select aria-label="Filtra per stato" value={filtro.stato} onChange={(e) => setFiltro({ ...filtro, stato: e.target.value })} className={CAMPO}>
            <option value="">Tutti gli stati</option>
            {Object.entries(STATI_QUOTA).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
          </select>
          <select aria-label="Filtra per squadra" value={filtro.squadra} onChange={(e) => setFiltro({ ...filtro, squadra: e.target.value })} className={CAMPO}>
            <option value="">Tutte le squadre</option>
            {squadre.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
          <select aria-label="Filtra per causale" value={filtro.causale} onChange={(e) => setFiltro({ ...filtro, causale: e.target.value })} className={CAMPO + ' mr-auto'}>
            <option value="">Tutte le causali</option>
            {causali.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <button type="button" disabled={!righe.length} onClick={() => scaricaCsv(csvQuote(righe, nomeSquadra), `quote-${dataLocale()}.csv`)} className={BOTTONE}>Scarica per Excel</button>
        </div>
        {selezionate.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 bg-schiuma rounded-2xl px-4 py-2 mb-3">
            <b className="mr-auto">{plurale(selezionate.length, 'quota scelta', 'quote scelte')} · {euro(selezionate.reduce((s, q) => s + Number(q.importo), 0))}</b>
            <button type="button" disabled={invio || !daPagare.length} onClick={() => segna(daPagare, dataLocale())} className={BOTTONE_PIENO + ' disabled:opacity-50'}>Segna pagate</button>
            <button type="button" disabled={invio || !daPagare.length} onClick={sollecita} className="min-h-[44px] rounded-xl px-4 text-sm font-extrabold bg-white text-blue-600 disabled:opacity-50">Manda promemoria</button>
            <button type="button" disabled={invio} onClick={elimina} className="min-h-[44px] rounded-xl px-4 text-sm font-extrabold bg-white text-red-700">Elimina</button>
          </div>
        )}
        {!righe.length ? <Vuoto titolo={quote.length ? 'Nessuna quota con questi filtri' : 'Ancora nessuna quota'}>{quote.length ? 'Cambia i filtri qui sopra.' : 'Creane una qui sopra.'}</Vuoto> : (
          <div className="overflow-x-auto relative">
            <table className="w-full text-[15px]">
              <thead><tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="py-2 w-10"><input type="checkbox" aria-label="Scegli tutte" className="w-5 h-5" checked={selezionate.length === righe.length}
                  onChange={(e) => setScelte(new Set(e.target.checked ? righe.map((q) => q.id) : []))} /></th>
                <th>Atleta</th><th>Squadra</th><th>Per cosa</th><th>Importo €</th><th>Scadenza</th><th>Stato</th><th>Promemoria</th><th><span className="sr-only">Azioni</span></th>
              </tr></thead>
              <tbody>
                {righe.map((q) => (
                  <tr key={q.id} className="border-t border-slate-100">
                    <td className="py-1.5"><input type="checkbox" className="w-5 h-5" aria-label={`Scegli ${nomeIntero(q)}, ${q.causale}`} checked={scelte.has(q.id)} onChange={() => spunta(q.id)} /></td>
                    <td className="pr-3 font-bold">{nomeIntero(q)}</td>
                    <td className="pr-3">{nomeSquadra(q.squadra_id)}</td>
                    <td className="pr-3">{q.causale}</td>
                    <td className="pr-3">
                      <input key={q.importo} inputMode="decimal" defaultValue={scritto(q.importo)} aria-label={`Importo di ${nomeIntero(q)}, ${q.causale}`}
                        onBlur={(e) => cambiaImporto(q, e.target)} className="min-h-[36px] w-[90px] text-right tabular-nums border border-slate-200 bg-bordo rounded-lg px-2 text-sm font-semibold" />
                    </td>
                    <td className="pr-3 tabular-nums">{dataIt(q.scadenza)}</td>
                    <td className="pr-3 whitespace-nowrap">
                      <span className={`text-xs font-extrabold rounded-full px-2 py-1 ${TINTA[statoQuota(q)]}`}>{STATI_QUOTA[statoQuota(q)]}{q.pagata_il ? ` il ${dataIt(q.pagata_il).slice(0, 5)}` : ''}</span>
                    </td>
                    <td className="pr-3 text-slate-600">{q.sollecitata_il ? new Date(q.sollecitata_il).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) : '—'}</td>
                    <td className="text-right whitespace-nowrap">
                      <button type="button" disabled={invio} aria-label={`${q.pagata_il ? 'Annulla il pagamento' : 'Segna pagata'}: ${nomeIntero(q)}, ${q.causale}`}
                        onClick={() => segna([q], q.pagata_il ? null : dataLocale())} className="min-h-[36px] rounded-lg px-3 text-sm font-extrabold text-blue-600 hover:bg-schiuma">
                        {q.pagata_il ? 'Annulla' : 'Pagata'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Scheda>
    </>
  )
}
