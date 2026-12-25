import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { Marchio, Scritta } from '../components/Logo'

const CAMPO = 'mt-1 w-full min-h-[48px] border border-slate-300 rounded-xl px-3 text-base bg-white text-abisso'
const VUOTO = { nome: '', cognome: '', data_nascita: '', email: '', telefono: '', genitore: '', note: '', consenso: false, sito: '' }

// Modulo pubblico d'iscrizione a una società (migrazione 99): si compila senza account
export default function Iscrizione() {
  const { chiave } = useParams()
  const [societa, setSocieta] = useState(undefined)
  const [dati, setDati] = useState(VUOTO)
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  const [fatto, setFatto] = useState(false)

  useEffect(() => {
    supabase.rpc('modulo_info', { p_chiave: chiave }).then(({ data, error }) => setSocieta(error ? null : data))
  }, [chiave])

  const scrivi = (k) => (e) => { setErrore(''); setDati({ ...dati, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }) }
  const minorenne = dati.data_nascita && new Date(dati.data_nascita) > new Date(new Date().setFullYear(new Date().getFullYear() - 18))

  async function invia(e) {
    e.preventDefault()
    setInvio(true)
    const { error } = await supabase.rpc('modulo_invia', { p_chiave: chiave, p_dati: { ...dati, data_nascita: dati.data_nascita || null } })
    setInvio(false)
    if (error) return setErrore(error.message)
    setFatto(true)
  }

  return (
    <main className="min-h-screen bg-bordo text-abisso px-4 py-8">
      <div className="max-w-md mx-auto">
        <p className="flex items-center gap-3 mb-5"><Marchio className="w-12 h-12" /><Scritta className="h-7" /></p>
        <div className="bg-white rounded-3xl p-5 shadow-card">
          {societa === undefined ? <p>Carico…</p> : !societa ? <p className="font-bold">Questo modulo non è più attivo. Chiedi il link nuovo alla società.</p> : fatto ? (
            <>
              <h1 className="font-display text-2xl font-extrabold">Richiesta mandata</h1>
              <p className="mt-2 text-slate-600">{societa} ti contatterà e ti darà il codice per entrare nell’app.</p>
            </>
          ) : (
            <form onSubmit={invia} className="flex flex-col gap-3">
              <h1 className="font-display text-2xl font-extrabold">Iscrizione a {societa}</h1>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-bold text-slate-600">Nome<input required autoComplete="given-name" maxLength={60} value={dati.nome} onChange={scrivi('nome')} className={CAMPO} /></label>
                <label className="text-sm font-bold text-slate-600">Cognome<input required autoComplete="family-name" maxLength={60} value={dati.cognome} onChange={scrivi('cognome')} className={CAMPO} /></label>
              </div>
              <label className="text-sm font-bold text-slate-600">Data di nascita<input required type="date" value={dati.data_nascita} onChange={scrivi('data_nascita')} className={CAMPO} /></label>
              <label className="text-sm font-bold text-slate-600">Email<input required type="email" autoComplete="email" maxLength={120} value={dati.email} onChange={scrivi('email')} className={CAMPO} /></label>
              <label className="text-sm font-bold text-slate-600">Telefono<input type="tel" autoComplete="tel" maxLength={30} value={dati.telefono} onChange={scrivi('telefono')} className={CAMPO} /></label>
              {minorenne && <label className="text-sm font-bold text-slate-600">Nome e cognome del genitore<input required maxLength={100} value={dati.genitore} onChange={scrivi('genitore')} className={CAMPO} /></label>}
              <label className="text-sm font-bold text-slate-600">Note (livello, orari…)<textarea rows={3} maxLength={500} value={dati.note} onChange={scrivi('note')} className={CAMPO + ' py-2'} /></label>
              <label className="flex items-start gap-3 text-sm text-slate-600">
                <input required type="checkbox" checked={dati.consenso} onChange={scrivi('consenso')} className="w-5 h-5 mt-0.5 shrink-0" />
                <span>Acconsento all’uso di questi dati per l’iscrizione, come scritto nell’<Link to="/privacy" target="_blank" className="font-bold text-blue-600 underline">informativa privacy</Link>. Se ho meno di 18 anni compila un genitore.</span>
              </label>
              {/* invisibile alle persone: se è piena è un robot */}
              <input type="text" name="sito" tabIndex={-1} autoComplete="off" aria-hidden="true" value={dati.sito} onChange={scrivi('sito')} className="absolute -left-[9999px] w-px h-px opacity-0" />
              {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2">{errore}</p>}
              <button type="submit" disabled={invio} className="min-h-[52px] rounded-xl bg-blue-600 text-white font-extrabold disabled:opacity-50">{invio ? 'Mando…' : 'Manda la richiesta'}</button>
            </form>
          )}
        </div>
      </div>
    </main>
  )
}
