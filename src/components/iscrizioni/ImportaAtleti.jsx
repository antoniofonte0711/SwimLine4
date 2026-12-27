import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { daTesto, persone } from '../../lib/importa'
import { BOTTONE_PIENO, plurale, Salvato } from '../admin/ui'

const CAMPO = 'mt-1 w-full min-h-[46px] border border-slate-300 rounded-xl px-3 text-[15px] bg-white'

// Importa da Excel nella lista d'attesa di un gruppo (migrazione 99)
export default function ImportaAtleti({ squadre }) {
  const [scelta, setScelta] = useState('')
  const squadraId = squadre.some((s) => s.id === scelta) ? scelta : squadre[0]?.id
  const [testo, setTesto] = useState('')
  const [righe, setRighe] = useState(null) // da file
  const [lista, setLista] = useState([])
  const [esito, setEsito] = useState('')
  const trovate = persone(righe || daTesto(testo))

  const carica = useCallback(async () => {
    if (!squadraId) return
    const { data } = await supabase.rpc('attesi_lista', { p_squadra: squadraId })
    setLista(data || [])
  }, [squadraId])
  useEffect(() => { carica() }, [carica])

  async function scegliFile(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setEsito('')
    try {
      if (/\.xlsx$/i.test(file.name)) {
        // il lettore si scarica solo quando serve
        const leggi = (await import('read-excel-file/browser')).default
        const fogli = await leggi(file)
        setRighe(fogli[0]?.data || fogli)
      } else setRighe(daTesto(await file.text()))
      setTesto('')
    } catch {
      setEsito('Errore: non riesco a leggere il file. Usa .xlsx o .csv, oppure incolla le celle.')
    }
  }

  async function importa() {
    const { data, error } = await supabase.rpc('attesi_importa', { p_squadra: squadraId, p_righe: trovate.valide.slice(0, 200) })
    if (error) return setEsito('Errore: ' + error.message)
    setEsito(`Aggiunte ${plurale(data, 'persona', 'persone')}`)
    setTesto('')
    setRighe(null)
    carica()
  }

  async function togli(a) {
    if (!window.confirm(`Togliere ${a.nome} ${a.cognome} dalla lista?`)) return
    const { error } = await supabase.rpc('attesi_togli', { p_id: a.id })
    if (error) return setEsito('Errore: ' + error.message)
    carica()
  }

  if (!squadraId) return <p className="text-sm text-slate-500">Prima crea un gruppo.</p>
  return (
    <section aria-label="Importa atleti" className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-3">
      <div>
        <h2 className="font-display text-[22px] font-extrabold">Importa atleti da Excel</h2>
        <p className="text-sm text-slate-500">Servono nome ed email. Ognuno si registra con quella email e il codice, poi chiede di entrare con un tocco e il coach approva.</p>
      </div>
      {squadre.length > 1 && (
        <label className="text-sm font-bold text-slate-600 max-w-sm">Gruppo
          <select value={squadraId} onChange={(e) => setScelta(e.target.value)} className={CAMPO}>
            {squadre.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
        </label>
      )}
      <label className="self-start min-h-[44px] rounded-xl px-4 bg-schiuma text-blue-600 font-extrabold text-sm flex items-center cursor-pointer">
        Scegli il file Excel
        <input type="file" accept=".xlsx,.csv,.txt" onChange={scegliFile} className="sr-only" />
      </label>
      <label className="text-sm font-bold text-slate-600">oppure incolla qui le celle
        <textarea rows={4} value={testo} onChange={(e) => { setTesto(e.target.value); setRighe(null); setEsito('') }} placeholder={'Nome\tCognome\tEmail'} className={CAMPO + ' py-2'} />
      </label>
      {(trovate.valide.length > 0 || trovate.scartate > 0) && (
        <div className="rounded-xl bg-slate-50 p-3 text-sm">
          <p className="font-bold">{plurale(trovate.valide.length, 'persona pronta', 'persone pronte')}{trovate.scartate > 0 && `, ${plurale(trovate.scartate, 'riga saltata', 'righe saltate')}`}</p>
          {trovate.valide.slice(0, 5).map((p) => <p key={p.email}>{p.nome} {p.cognome} · <span className="text-slate-500">{p.email}</span></p>)}
          {trovate.valide.length > 5 && <p className="text-slate-500">e altre {trovate.valide.length - 5}</p>}
          {trovate.valide.length > 200 && <p className="text-amber-800">Ne entrano 200 alla volta.</p>}
        </div>
      )}
      <div className="flex items-center gap-3 flex-wrap">
        <button type="button" onClick={importa} disabled={!trovate.valide.length} className={BOTTONE_PIENO + ' disabled:opacity-50'}>Importa</button>
        <Salvato stato={esito} />
      </div>
      {lista.length > 0 && (
        <ul className="border-t border-slate-100">
          {lista.map((a) => (
            <li key={a.id} className="flex items-center gap-3 flex-wrap py-2 border-b border-slate-100 text-sm">
              <b>{a.nome} {a.cognome}</b><span className="text-slate-500 mr-auto">{a.email}</span>
              <span className={`text-xs font-extrabold rounded-full px-2.5 py-1 ${a.entrato_il ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{a.entrato_il ? 'Entrato' : 'Non ancora'}</span>
              <button type="button" onClick={() => togli(a)} className="min-h-[36px] px-2 text-xs font-extrabold text-red-700">Togli</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
