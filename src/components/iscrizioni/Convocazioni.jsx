import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { dataLocale } from '../../lib/lavori'
import { BOTTONE_PIENO, plurale, Salvato } from '../admin/ui'

const CAMPO = 'mt-1 w-full min-h-[46px] border border-slate-300 rounded-xl px-3 text-[15px] bg-white'
const VUOTA = { nome: '', data: '', luogo: '', nota: '' }
const giorno = (d) => new Date(d + 'T12:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'long' })

// Convocazioni di un gruppo: scegli gli atleti, loro o i genitori rispondono Sì o No
export default function Convocazioni({ squadraId, atleti }) {
  const [lista, setLista] = useState([])
  const [gare, setGare] = useState([])
  const [nuova, setNuova] = useState(VUOTA)
  const [scelti, setScelti] = useState([])
  const [esito, setEsito] = useState('')

  const carica = useCallback(async () => {
    const [c, g] = await Promise.all([
      supabase.rpc('convocazioni_squadra', { p_squadra: squadraId }),
      supabase.from('gare_squadra').select('id, data, nome, luogo').eq('squadra_id', squadraId).gte('data', dataLocale()).order('data'),
    ])
    setLista(c.data || [])
    setGare(g.data || [])
  }, [squadraId])
  useEffect(() => { carica() }, [carica])

  const scrivi = (k) => (e) => { setEsito(''); setNuova({ ...nuova, [k]: e.target.value }) }
  const tutti = atleti.length > 0 && scelti.length === atleti.length

  async function convoca(e) {
    e.preventDefault()
    const { data, error } = await supabase.rpc('convoca', { p_squadra: squadraId, p_nome: nuova.nome, p_data: nuova.data || null, p_luogo: nuova.luogo, p_nota: nuova.nota, p_atleti: scelti })
    if (error) return setEsito('Errore: ' + error.message)
    setEsito(`Convocati ${plurale(data, 'atleta', 'atleti')}`)
    setNuova(VUOTA)
    setScelti([])
    carica()
  }

  async function togli(c) {
    if (!window.confirm(`Annullare la convocazione ${c.nome}? Spariscono anche le risposte.`)) return
    const { error } = await supabase.rpc('togli_convocazione', { p_id: c.id })
    if (error) return setEsito('Errore: ' + error.message)
    carica()
  }

  return (
    <div className="flex flex-col gap-5">
      <form onSubmit={convoca} className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-3">
        <h2 className="font-display text-[22px] font-extrabold">Nuova convocazione</h2>
        {gare.length > 0 && (
          <label className="text-sm font-bold text-slate-600">Prendi una gara già in calendario
            <select value="" onChange={(e) => { const g = gare.find((x) => x.id === e.target.value); if (g) setNuova({ ...nuova, nome: g.nome || '', data: g.data, luogo: g.luogo || '' }) }} className={CAMPO}>
              <option value="">Scegli…</option>
              {gare.map((g) => <option key={g.id} value={g.id}>{giorno(g.data)} · {g.nome}</option>)}
            </select>
          </label>
        )}
        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-sm font-bold text-slate-600">Gara<input required value={nuova.nome} onChange={scrivi('nome')} maxLength={80} className={CAMPO} /></label>
          <label className="text-sm font-bold text-slate-600">Giorno<input required type="date" min={dataLocale()} value={nuova.data} onChange={scrivi('data')} className={CAMPO} /></label>
          <label className="text-sm font-bold text-slate-600">Dove<input value={nuova.luogo} onChange={scrivi('luogo')} maxLength={100} className={CAMPO} /></label>
        </div>
        <label className="text-sm font-bold text-slate-600">Nota (ritrovo, orario…)<input value={nuova.nota} onChange={scrivi('nota')} maxLength={300} className={CAMPO} /></label>
        <fieldset>
          <legend className="text-sm font-bold text-slate-600 mb-1">Chi convochi ({scelti.length})</legend>
          {atleti.length === 0 ? <p className="text-sm text-slate-500">Nel gruppo non c’è ancora nessun atleta.</p> : (
            <>
              <button type="button" onClick={() => setScelti(tutti ? [] : atleti.map((a) => a.id))} className="min-h-[36px] text-sm font-extrabold text-blue-600">{tutti ? 'Nessuno' : 'Tutti'}</button>
              <div className="flex flex-wrap gap-2">
                {atleti.map((a) => {
                  const si = scelti.includes(a.id)
                  return (
                    <button key={a.id} type="button" aria-pressed={si} onClick={() => setScelti(si ? scelti.filter((x) => x !== a.id) : [...scelti, a.id])}
                      className={`min-h-[40px] rounded-full px-3 text-sm font-bold ${si ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{si ? '✓ ' : ''}{a.nome}</button>
                  )
                })}
              </div>
            </>
          )}
        </fieldset>
        <div className="flex items-center gap-3 flex-wrap">
          <button type="submit" disabled={!scelti.length} className={BOTTONE_PIENO + ' disabled:opacity-50'}>Convoca</button>
          <Salvato stato={esito} />
        </div>
      </form>

      {lista.map((c) => {
        const gruppi = [['Sì', true, 'bg-emerald-50 text-emerald-800'], ['No', false, 'bg-red-50 text-red-800'], ['Non ha risposto', null, 'bg-slate-100 text-slate-700']]
          .map(([nome, v, colore]) => [nome, c.atleti.filter((a) => a.risposta === v), colore])
        return (
          <section key={c.id} aria-label={c.nome} className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-start gap-3">
              <div className="mr-auto">
                <h3 className="font-display text-[20px] font-extrabold">{c.nome}</h3>
                <p className="text-sm text-slate-600 first-letter:uppercase">{giorno(c.data)}{c.luogo && ` · ${c.luogo}`}{c.nota && ` · ${c.nota}`}</p>
              </div>
              <button type="button" onClick={() => togli(c)} className="min-h-[36px] px-2 text-xs font-extrabold text-red-700">Annulla</button>
            </div>
            <div className="grid gap-3 md:grid-cols-3 mt-3">
              {gruppi.map(([nome, chi, colore]) => (
                <div key={nome} className={`rounded-xl p-3 ${colore}`}>
                  <p className="font-extrabold">{nome} · {chi.length}</p>
                  {chi.map((a) => <p key={a.id} className="text-sm">{a.nome}</p>)}
                </div>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
