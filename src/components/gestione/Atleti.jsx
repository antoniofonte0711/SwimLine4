import { useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { SESSI } from '../../lib/categorie'
import { scaricaCsv } from '../../lib/csv'
import { dataLocale } from '../../lib/lavori'
import { CERTIFICATI, categoriaDi, csvAtleti, dataIt, nomeIntero, perCognome, percentualePresenze, statoCertificato } from '../../lib/segreteria'
import { BOTTONE, BOTTONE_PIENO, plurale, Scheda } from '../admin/ui'
import { useRegole } from '../../lib/regole'
import ChipCertificato from './ChipCertificato'

const CAMPO = 'min-h-[40px] w-full border border-slate-300 bg-white rounded-xl px-2.5 text-sm font-semibold'
const FILTRO = 'min-h-[44px] border border-slate-200 bg-bordo rounded-xl px-3 text-sm font-semibold'

// Colonne: [chiave, titolo, valore per ordinare, solo per i coach]
const COLONNE = [
  ['nome', 'Atleta', nomeIntero],
  ['anno', 'Anno', (a) => a.anno, true],
  ['categoria', 'Categoria', (a) => categoriaDi(a), true],
  ['id_fin', 'Tessera FIN', (a) => a.id_fin, true],
  ['id_uisp', 'Tessera UISP', (a) => a.id_uisp, true],
  ['certificato', 'Certificato', (a) => a.certificato],
  ['presenze', 'Presenze', percentualePresenze],
]

// Chi non ha il dato va sempre in fondo, in qualunque verso si ordini
function ordina(atleti, chiave, verso) {
  const valore = COLONNE.find(([k]) => k === chiave)[2]
  return [...atleti].sort((a, b) => {
    const x = valore(a) || valore(a) === 0 ? valore(a) : null
    const y = valore(b) || valore(b) === 0 ? valore(b) : null
    if (x === null || y === null) return (x === null) - (y === null) || perCognome(a, b)
    return verso * (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'it', { numeric: true })) || perCognome(a, b)
  })
}

// Tutti gli atleti della squadra in una tabella: si cerca, si filtra, si ordina, si corregge e si scarica
export default function Atleti({ squadra, dati, onCambiato }) {
  const { puo } = useRegole()
  const conCertificati = puo('p_certificati') // certificati e tessere: dal piano Intermedio
  const [cerca, setCerca] = useState('')
  const [categoria, setCategoria] = useState('')
  const [certificato, setCertificato] = useState('')
  const [ordine, setOrdine] = useState(['nome', 1])
  const [bozza, setBozza] = useState(null) // la riga che si sta correggendo
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')

  const colonne = COLONNE.filter(([k, , , soloCoach]) => (!soloCoach || dati.schede) && (conCertificati || !['id_fin', 'id_uisp', 'certificato'].includes(k)))
  const categorie = [...new Set(dati.atleti.map((a) => categoriaDi(a)).filter(Boolean))].sort()
  const visti = ordina(dati.atleti.filter((a) => `${a.nome || ''} ${nomeIntero(a)}`.toLowerCase().includes(cerca.trim().toLowerCase())
    && (!categoria || categoriaDi(a) === categoria) && (!certificato || statoCertificato(a.certificato) === certificato)), ...ordine)
  const campo = (k) => ({ value: bozza[k] || '', onChange: (e) => setBozza({ ...bozza, [k]: e.target.value }) })

  async function salva() {
    setInvio(true)
    setErrore('')
    const prima = dati.atleti.find((a) => a.id === bozza.id)
    const pulito = (v) => v?.trim() || null
    let { error } = await supabase.from('atleta_riferimenti').upsert({
      atleta_id: bozza.id, categoria: pulito(bozza.categoria),
      ...(conCertificati && { id_fin: pulito(bozza.id_fin), id_uisp: pulito(bozza.id_uisp), certificato_scadenza: bozza.certificato || null }),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'atleta_id' })
    if (!error && (bozza.sesso || null) !== (prima.sesso || null)) {
      ;({ error } = await supabase.rpc('imposta_sesso', { p_persona: bozza.id, p_sesso: bozza.sesso || null }))
    }
    if (!error) await onCambiato()
    setInvio(false)
    if (error) return setErrore('Non sono riuscito a salvare: ' + error.message)
    setBozza(null)
  }

  return (
    <Scheda titolo={plurale(dati.atleti.length, 'atleta', 'atleti')} nota="Presenze contate da settembre. Tocca un titolo per ordinare."
      azioni={<button type="button" disabled={!visti.length} className={BOTTONE} onClick={() => scaricaCsv(csvAtleti(visti, dati.schede), `atleti-${squadra.nome.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}-${dataLocale()}.csv`)}>Scarica per Excel</button>}>
      <div className="flex flex-wrap gap-2 mb-3">
        <input type="search" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Cerca per nome…" aria-label="Cerca per nome" className={FILTRO + ' w-full max-w-[260px]'} />
        {dati.schede && (
          <select value={categoria} onChange={(e) => setCategoria(e.target.value)} aria-label="Categoria" className={FILTRO}>
            <option value="">Tutte le categorie</option>
            {categorie.map((c) => <option key={c}>{c}</option>)}
          </select>
        )}
        {conCertificati && <select value={certificato} onChange={(e) => setCertificato(e.target.value)} aria-label="Certificato" className={FILTRO}>
          <option value="">Tutti i certificati</option>
          {Object.entries(CERTIFICATI).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>}
      </div>
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mb-3">{errore}</p>}
      {visti.length === 0 ? <p className="text-sm text-slate-500">{dati.atleti.length ? 'Nessun atleta con questi filtri.' : 'Ancora nessun atleta in questa squadra.'}</p> : (
        <div className="overflow-x-auto relative">
          <table className="w-full text-[15px]">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-slate-500">
                {colonne.map(([k, titolo]) => (
                  <th key={k} aria-sort={ordine[0] === k ? (ordine[1] > 0 ? 'ascending' : 'descending') : 'none'} className="pr-3">
                    <button type="button" onClick={() => setOrdine([k, ordine[0] === k ? -ordine[1] : 1])} className={`min-h-[44px] font-bold uppercase whitespace-nowrap ${ordine[0] === k ? 'text-blue-600' : ''}`}>
                      {titolo}{ordine[0] === k && <span aria-hidden="true">{ordine[1] > 0 ? ' ↑' : ' ↓'}</span>}
                    </button>
                  </th>
                ))}
                {dati.modifica && <th><span className="sr-only">Azioni</span></th>}
              </tr>
            </thead>
            <tbody>
              {visti.map((a) => (bozza?.id === a.id ? (
                <tr key={a.id} className="border-t border-slate-100 bg-schiuma align-top">
                  <td className="py-2 px-2 font-bold">{nomeIntero(a)}</td>
                  <td colSpan={colonne.length - 1} className="py-2 pr-3">
                    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                      <label className="text-xs font-semibold text-slate-600">Gare
                        <select {...campo('sesso')} className={CAMPO}>
                          <option value="">Non indicato</option>
                          {SESSI.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                        </select>
                      </label>
                      <label className="text-xs font-semibold text-slate-600">Categoria
                        <input {...campo('categoria')} maxLength={60} placeholder={categoriaDi({ ...bozza, categoria: null }) || 'Calcolata'} className={CAMPO} />
                      </label>
                      {conCertificati && <>
                      <label className="text-xs font-semibold text-slate-600">Tessera FIN<input {...campo('id_fin')} maxLength={40} className={CAMPO} /></label>
                      <label className="text-xs font-semibold text-slate-600">Tessera UISP<input {...campo('id_uisp')} maxLength={40} className={CAMPO} /></label>
                      <label className="text-xs font-semibold text-slate-600">Scadenza certificato<input type="date" {...campo('certificato')} className={CAMPO} /></label>
                      </>}
                    </div>
                  </td>
                  <td className="py-2">
                    <div className="flex gap-2 justify-end pt-3">
                      <button type="button" onClick={salva} disabled={invio} className={BOTTONE_PIENO}>{invio ? 'Salvo…' : 'Salva'}</button>
                      <button type="button" onClick={() => { setBozza(null); setErrore('') }} disabled={invio} className="min-h-[44px] rounded-xl px-3 text-sm font-extrabold bg-white text-slate-600">Annulla</button>
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={a.id} className="border-t border-slate-100">
                  <td className="py-2 pr-3 font-bold whitespace-nowrap">{nomeIntero(a)}</td>
                  {dati.schede && (
                    <>
                      <td className="pr-3 tabular-nums">{a.anno || '—'}</td>
                      <td className="pr-3">{categoriaDi(a) || '—'}</td>
                      {conCertificati && <td className="pr-3 tabular-nums">{a.id_fin || '—'}</td>}
                      {conCertificati && <td className="pr-3 tabular-nums">{a.id_uisp || '—'}</td>}
                    </>
                  )}
                  {conCertificati && <td className="pr-3 whitespace-nowrap"><ChipCertificato scadenza={a.certificato} /> <span className="text-sm text-slate-500 tabular-nums">{dataIt(a.certificato)}</span></td>}
                  <td className="pr-3 whitespace-nowrap tabular-nums">{percentualePresenze(a) === null ? '—' : <><b>{percentualePresenze(a)}%</b> <span className="text-sm text-slate-500">{a.presenti} su {a.presenti + a.assenti}</span></>}</td>
                  {dati.modifica && (
                    <td className="text-right"><button type="button" aria-label={`Modifica ${nomeIntero(a)}`} onClick={() => { setErrore(''); setBozza(a) }} className="min-h-[40px] rounded-xl px-3 text-sm font-extrabold text-blue-600 hover:bg-schiuma">Modifica</button></td>
                  )}
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      )}
    </Scheda>
  )
}
