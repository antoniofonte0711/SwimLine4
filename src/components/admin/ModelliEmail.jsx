import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { riempi, sconosciute, VARIABILI } from '../../lib/modelliEmail'
import { Marchio, Scritta } from '../Logo'
import InviaModello from './InviaModello'
import { BOTTONE_PIENO, Salvato, Scheletro } from './ui'

const CAMPO = 'mt-1 w-full min-h-[46px] border border-slate-300 rounded-xl px-3 text-[15px] bg-white'
const NUOVO = { nome: 'Nuovo modello', oggetto: '', testo: 'Ciao {{nome}},\n\n', bottone: '' }

// Modelli email (migrazione 98): elenco, scrittura e anteprima affiancati
export default function ModelliEmail({ societa = [], societaFissa = null }) {
  const [lista, setLista] = useState(null)
  const [bozza, setBozza] = useState(null)
  const [esito, setEsito] = useState('')
  const testo = useRef(null)

  const carica = useCallback(async (apri) => {
    const { data, error } = await supabase.from('modelli_email').select('*').order('nome')
    if (error) return setEsito('Errore: ' + error.message)
    setLista(data || [])
    setBozza((b) => (data || []).find((m) => m.id === (apri || b?.id)) || data?.[0] || null)
  }, [])
  useEffect(() => { carica() }, [carica])

  const salvato = lista?.find((m) => m.id === bozza?.id)
  const cambiato = !!bozza && !!salvato && ['nome', 'oggetto', 'testo', 'bottone'].some((k) => bozza[k] !== salvato[k])
  const scrivi = (k) => (e) => { setEsito(''); setBozza({ ...bozza, [k]: e.target.value }) }
  const campi = (m) => ({ nome: m.nome.trim(), oggetto: m.oggetto, testo: m.testo, bottone: m.bottone })

  function scegli(m) {
    if (cambiato && !window.confirm('Le modifiche non salvate si perdono. Continuare?')) return
    setEsito('')
    setBozza(m)
  }
  async function crea(da) {
    if (cambiato && !window.confirm('Le modifiche non salvate si perdono. Continuare?')) return
    const { data, error } = await supabase.from('modelli_email').insert(campi(da)).select().single()
    if (error) return setEsito('Errore: ' + error.message)
    carica(data.id)
  }
  async function salva() {
    if (!bozza.nome.trim()) return setEsito('Errore: scrivi il nome del modello')
    const { error } = await supabase.from('modelli_email').update({ ...campi(bozza), aggiornato_il: new Date().toISOString() }).eq('id', bozza.id)
    if (error) return setEsito('Errore: ' + error.message)
    await carica(bozza.id)
    setEsito('Salvato')
  }
  async function elimina() {
    if (!window.confirm(`Eliminare il modello ${bozza.nome}? Non si può annullare.`)) return
    const { error } = await supabase.from('modelli_email').delete().eq('id', bozza.id)
    if (error) return setEsito('Errore: ' + error.message)
    setBozza(null)
    carica()
  }
  // la variabile va dove sta il cursore
  function inserisci(k) {
    const el = testo.current
    const [a, b] = [el.selectionStart, el.selectionEnd]
    setBozza({ ...bozza, testo: bozza.testo.slice(0, a) + `{{${k}}}` + bozza.testo.slice(b) })
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + k.length + 4, a + k.length + 4) })
  }

  const strane = bozza ? sconosciute(`${bozza.oggetto} ${bozza.testo}`) : []
  return (
    <>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-[34px] font-extrabold leading-tight">Modelli email</h1>
          <p className="text-sm text-slate-500">Scegli un modello, sistemalo, guarda l’anteprima e invialo.</p>
        </div>
        <button type="button" onClick={() => crea(NUOVO)} className={BOTTONE_PIENO}>+ Nuovo modello</button>
      </div>
      {!bozza && <Salvato stato={esito} />}
      {!lista && <Scheletro righe={5} />}
      {lista && (
        <div className="flex flex-wrap gap-4 items-start">
          <label className="w-full text-sm font-bold text-slate-600">Modello
            <select aria-label="Modello" value={bozza?.id || ''} onChange={(e) => scegli(lista.find((m) => m.id === e.target.value))} className={CAMPO + ' max-w-md block font-semibold'}>
              {lista.length === 0 && <option value="">Nessun modello</option>}
              {lista.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </label>
          {bozza && (
            <>
              <section aria-label="Scrittura" className="flex-1 basis-[340px] min-w-0 bg-white border border-slate-200 rounded-2xl p-5 flex flex-col gap-3">
                <label className="text-sm font-bold text-slate-600">Nome del modello<input value={bozza.nome} onChange={scrivi('nome')} maxLength={80} className={CAMPO} /></label>
                <label className="text-sm font-bold text-slate-600">Oggetto<input value={bozza.oggetto} onChange={scrivi('oggetto')} maxLength={150} className={CAMPO} /></label>
                <label className="text-sm font-bold text-slate-600">Messaggio<textarea ref={testo} value={bozza.testo} onChange={scrivi('testo')} rows={11} maxLength={5000} className={CAMPO + ' py-2 font-normal'} /></label>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Inserisci una variabile">
                  {VARIABILI.map(([k, nome]) => (
                    <button key={k} type="button" onClick={() => inserisci(k)} className="min-h-[34px] rounded-full px-3 text-xs font-extrabold bg-slate-100 text-slate-700">+ {nome}</button>
                  ))}
                </div>
                {strane.length > 0 && <p role="alert" className="text-sm font-semibold text-amber-800 bg-amber-50 rounded-xl px-3 py-2">Non esiste: {strane.map((k) => `{{${k}}}`).join(', ')}</p>}
                <label className="text-sm font-bold text-slate-600">Testo del pulsante (vuoto = niente pulsante)<input value={bozza.bottone} onChange={scrivi('bottone')} maxLength={40} className={CAMPO} /></label>
                <div className="flex items-center gap-2 flex-wrap pt-2">
                  <button type="button" onClick={salva} disabled={!cambiato} className={BOTTONE_PIENO}>Salva</button>
                  <button type="button" onClick={() => crea({ ...bozza, nome: `${bozza.nome} (copia)`.slice(0, 80) })} className="min-h-[44px] rounded-xl px-4 text-sm font-extrabold bg-slate-100 text-slate-700">Duplica</button>
                  <Salvato stato={esito} />
                  <button type="button" onClick={elimina} className="ml-auto min-h-[44px] px-3 text-sm font-extrabold text-red-700">Elimina</button>
                </div>
              </section>

              <section aria-label="Anteprima" className="flex-1 basis-[320px] min-w-0 rounded-2xl bg-slate-200/70 p-4">
                <p className="text-xs font-extrabold uppercase tracking-wide text-slate-500 mb-2">Anteprima con dati di esempio</p>
                <p className="bg-white rounded-xl px-4 py-2 text-sm mb-3"><span className="text-slate-500">Oggetto: </span><b>{riempi(bozza.oggetto) || '—'}</b></p>
                <div className="bg-white rounded-2xl overflow-hidden shadow-sm">
                  <div className="flex items-center gap-3 px-6 py-4 bg-gradient-to-br from-abisso via-[#0d2a5c] to-blue-700">
                    <Marchio className="w-10 h-10" /><span className="bg-white rounded-lg px-2 py-1"><Scritta className="h-5" /></span>
                  </div>
                  <div className="px-6 py-6">
                    <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{riempi(bozza.testo)}</p>
                    {bozza.bottone && <span className="inline-block mt-5 rounded-xl bg-blue-600 text-white font-extrabold text-sm px-5 py-3">{bozza.bottone}</span>}
                  </div>
                  <p className="px-6 py-3 border-t border-slate-100 text-xs text-slate-400">SwimLine4 · Ricevi questa email perché hai un account.</p>
                </div>
              </section>
            </>
          )}
        </div>
      )}
      {bozza && <InviaModello modello={salvato || bozza} daSalvare={cambiato} societa={societa} societaFissa={societaFissa} />}
    </>
  )
}
