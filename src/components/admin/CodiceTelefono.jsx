import { useCallback, useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { supabase } from '../../lib/supabaseClient'
import { codiciAttivi, preparaCodice, provaCodice } from '../../lib/dueFattori'
import { BOTTONE_PIENO, Scheda } from './ui'

// Pannello › Sicurezza: attiva il codice dal telefono per il proprio account admin
export default function CodiceTelefono() {
  const [attivi, setAttivi] = useState(undefined)
  const [nuovo, setNuovo] = useState(null)
  const [codice, setCodice] = useState('')
  const [errore, setErrore] = useState('')

  const carica = useCallback(() => codiciAttivi().then(setAttivi), [])
  useEffect(() => { carica() }, [carica])

  async function comincia() {
    setErrore('')
    setCodice('')
    try {
      setNuovo(await preparaCodice())
    } catch {
      setErrore('Non riesco a preparare il codice. Riprova tra poco.')
    }
  }

  async function conferma(e) {
    e.preventDefault()
    setErrore('')
    try {
      if (!(await provaCodice(codice, nuovo.id))) return setErrore('Codice sbagliato: scrivi quello che vedi adesso nell\'app.')
      setNuovo(null)
      carica()
    } catch {
      setErrore('Non riesco a controllare il codice. Riprova tra un minuto.')
    }
  }

  async function togli(f) {
    if (!window.confirm(attivi.length > 1 ? 'Togliere questo telefono?' : 'Togliere l\'unico telefono? Per entrare nel Pannello basterà la password.')) return
    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id })
    if (error) return setErrore('Non sono riuscito a toglierlo: riprova.')
    carica()
  }

  if (attivi === undefined) return null
  if (attivi === null) return <Scheda><p className="text-sm text-red-700 font-bold">Non riesco a leggere lo stato del codice dal telefono.</p></Scheda>
  return (
    <Scheda>
      <div className="flex items-center gap-3">
        <h2 className="flex-1 font-display text-[22px] font-extrabold">Codice dal telefono</h2>
        <span className={`font-extrabold ${attivi.length ? 'text-emerald-700' : 'text-red-700'}`}>{attivi.length ? 'Attivo' : 'Spento'}</span>
      </div>
      <p className="text-sm text-slate-600 mt-1">Per entrare come amministratore serve anche un codice di 6 cifre: chi scopre la password non arriva ai dati.</p>
      {attivi.map((f) => (
        <div key={f.id} className="flex items-center gap-3 border-t border-slate-100 py-2 mt-2 text-sm">
          <span className="flex-1 font-semibold">{f.friendly_name || 'Telefono'}</span>
          <button type="button" onClick={() => togli(f)} className="min-h-[44px] px-2 font-extrabold text-red-700">Togli</button>
        </div>
      ))}
      {nuovo ? (
        <form onSubmit={conferma} className="mt-4 flex flex-wrap gap-5 items-start">
          <QRCodeSVG value={nuovo.uri} size={168} title="QR da inquadrare con l'app dei codici" />
          <div className="flex-1 min-w-[230px] text-sm">
            <p><b>1.</b> Apri Google Authenticator, Password di Apple o un’app simile e inquadra il QR.</p>
            <p className="mt-1 text-slate-600">Dal telefono, senza inquadrare, scrivi questa chiave: <b className="break-all select-all">{nuovo.segreto}</b></p>
            <label className="block mt-3"><b>2.</b> Scrivi il codice che compare
              <input inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={codice} onChange={(e) => { setErrore(''); setCodice(e.target.value) }}
                className="mt-1 block w-full max-w-[220px] min-h-[46px] border border-slate-300 rounded-xl px-3 text-xl font-extrabold tracking-widest" />
            </label>
            <div className="flex gap-2 mt-3">
              <button type="submit" disabled={codice.replace(/\D/g, '').length !== 6} className={BOTTONE_PIENO + ' disabled:opacity-50'}>Attiva</button>
              <button type="button" onClick={() => setNuovo(null)} className="min-h-[44px] px-3 font-extrabold text-slate-600">Annulla</button>
            </div>
          </div>
        </form>
      ) : <button type="button" onClick={comincia} className={BOTTONE_PIENO + ' mt-3'}>{attivi.length ? 'Aggiungi un altro telefono' : 'Attiva'}</button>}
      {errore && <p role="alert" className="mt-3 text-sm font-bold text-red-700">{errore}</p>}
      {attivi.length === 1 && !nuovo && <p className="text-xs text-slate-500 mt-2">Aggiungi un secondo dispositivo: se perdi il telefono entri con quello.</p>}
    </Scheda>
  )
}
