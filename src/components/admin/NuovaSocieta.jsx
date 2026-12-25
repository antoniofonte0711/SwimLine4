import { useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { BOTTONE_PIENO, Scheda } from './ui'

const CAMPO = 'w-full min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 text-[15px] font-semibold'
const SECONDO = 'min-h-[44px] rounded-xl px-4 text-sm font-extrabold bg-slate-100 text-slate-600'
export const conTrattino = (c = '') => c.includes('-') ? c : `${c.slice(0, 4)}-${c.slice(4)}`

// Il testo da mandare a chi deve entrare: atleti, genitori e coach della società
export const messaggioIngresso = (societa, codice) =>
  `Entra in ${societa} su SwimLine4: vai su ${window.location.origin}/registrati, scrivi il codice ${codice} e scegli la tua squadra. Poi il coach ti approva.`
const messaggioTitolare = (squadra, codice) =>
  `La squadra "${squadra}" è pronta su SwimLine4. Vai su ${window.location.origin}/registrati, scegli Coach, poi "Ho il codice titolare" e scrivi: ${conTrattino(codice)}. Il codice vale una volta sola.`

export function Copia({ testo, children, classe = BOTTONE_PIENO }) {
  const [esito, setEsito] = useState('')
  async function copia() {
    try {
      await navigator.clipboard.writeText(testo)
      setEsito('Copiato ✓')
    } catch {
      setEsito('Non riesco a copiare')
    }
    setTimeout(() => setEsito(''), 2000)
  }
  return <button type="button" onClick={copia} className={classe} aria-live="polite">{esito || children}</button>
}

// Nuova società in un passaggio (migrazione 91): nome, squadre, capo e piano; alla fine i codici da mandare
export default function NuovaSocieta({ persone, onFatto, onAnnulla }) {
  const [nome, setNome] = useState('')
  const [squadre, setSquadre] = useState([''])
  const [capo, setCapo] = useState('')
  const [omaggio, setOmaggio] = useState(false)
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  const [fatta, setFatta] = useState(null)

  async function crea(e) {
    e.preventDefault()
    setErrore('')
    if (!nome.trim()) return setErrore('Scrivi il nome della società.')
    setInvio(true)
    const { data, error } = await supabase.rpc('admin_crea_societa', { p_nome: nome, p_squadre: squadre.map((s) => s.trim()).filter(Boolean), p_capo: capo || null, p_omaggio: omaggio })
    setInvio(false)
    if (error) return setErrore(error.message)
    setFatta(data)
  }

  if (fatta) {
    return (
      <Scheda titolo={`${nome.trim()} è pronta`} nota="Copia i messaggi e mandali. I codici li ritrovi qui sotto quando vuoi.">
        <div className="rounded-2xl bg-schiuma p-4 mb-3">
          <p className="text-sm font-bold text-slate-600">Codice per entrare (atleti, genitori, coach)</p>
          <p className="font-display text-[34px] font-extrabold tracking-widest text-abisso select-all">{fatta.codice}</p>
          <Copia testo={messaggioIngresso(nome.trim(), fatta.codice)}>Copia il messaggio</Copia>
        </div>
        {fatta.squadre.map((s) => (
          <div key={s.nome} className="flex items-center gap-3 flex-wrap border-t border-slate-100 py-2">
            <span className="font-bold mr-auto">{s.nome}<span className="block text-xs font-semibold text-slate-500">Codice titolare: il primo coach, una volta sola</span></span>
            <span className="font-display text-xl font-extrabold tracking-widest select-all">{conTrattino(s.codice_titolare)}</span>
            <Copia testo={messaggioTitolare(s.nome, s.codice_titolare)} classe={SECONDO}>Copia messaggio</Copia>
          </div>
        ))}
        <button type="button" onClick={onFatto} className={BOTTONE_PIENO + ' mt-2'}>Fatto</button>
      </Scheda>
    )
  }

  return (
    <Scheda titolo="Nuova società" nota="Fai tutto qui: il codice per entrare nasce da solo.">
      <form onSubmit={crea}>
        <div className="grid gap-x-8 lg:grid-cols-2">
        <div>
        <label className="block text-sm font-semibold text-slate-600 mb-1" htmlFor="ns-nome">1. Nome della società</label>
        <input id="ns-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} placeholder="Es. Delfini Nuoto" className={CAMPO + ' mb-4'} />

        <p className="text-sm font-semibold text-slate-600 mb-1">2. Squadre</p>
        {squadre.map((s, i) => (
          <input key={i} value={s} aria-label={`Squadra ${i + 1}`} maxLength={60} placeholder={i ? 'Altra squadra' : 'Es. Delfini Esordienti'}
            onChange={(e) => setSquadre(squadre.map((x, j) => (j === i ? e.target.value : x)))} className={CAMPO + ' mb-2'} />
        ))}
        <button type="button" onClick={() => setSquadre([...squadre, ''])} className="min-h-[40px] mb-3 text-sm font-extrabold text-blue-600">+ Aggiungi squadra</button>
        </div>
        <div>

        <label className="block text-sm font-semibold text-slate-600 mb-1" htmlFor="ns-capo">3. Capo della società (facoltativo)</label>
        <select id="ns-capo" value={capo} onChange={(e) => setCapo(e.target.value)} className={CAMPO + ' mb-4'}>
          <option value="">Lo scelgo dopo</option>
          {persone.map((p) => <option key={p.id} value={p.id}>{`${p.nome || ''} ${p.cognome || ''}`.trim()} ({p.role})</option>)}
        </select>

        <label className="block text-sm font-semibold text-slate-600 mb-1" htmlFor="ns-piano">4. Piano</label>
        <select id="ns-piano" value={omaggio ? 'omaggio' : ''} onChange={(e) => setOmaggio(e.target.value === 'omaggio')} className={CAMPO + ' mb-4'}>
          <option value="">Nessun piano: lo compra la società</option>
          <option value="omaggio">Avanzato gratis (0 € l'anno)</option>
        </select>
        </div>
        </div>

        {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mb-3">{errore}</p>}
        <div className="flex gap-2 flex-wrap">
          <button type="submit" disabled={invio} className={BOTTONE_PIENO}>{invio ? 'Creo…' : 'Crea società'}</button>
          <button type="button" onClick={onAnnulla} className={SECONDO}>Annulla</button>
        </div>
      </form>
    </Scheda>
  )
}
