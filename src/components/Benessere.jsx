import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useFigli } from '../lib/famiglia'
import { dataLocale } from '../lib/lavori'
import { DOMANDE, completo, perIlCoach, riassunto, siPuoRispondere } from '../lib/benessere'
import { Riga } from './Impostazione'

// "Com'è andata?" (migrazione 86): fatica, sonno e dolori. Sono dati sulla salute: niente consenso, niente domande.
// Le regole vere stanno nella banca dati; qui si decide solo cosa mostrare. Se la migrazione manca non compare niente.

const BOTTONE_SI = 'cliccabile min-h-[48px] font-bold text-white bg-blue-600 rounded-2xl disabled:opacity-60'
const BOTTONE_NO = 'cliccabile min-h-[48px] font-bold text-slate-600 bg-bordo rounded-2xl'

function useStato(atletaId) {
  const [stato, setStato] = useState(null)
  const carica = useCallback(async () => {
    const { data, error } = await supabase.rpc('stato_benessere', { p_atleta: atletaId })
    setStato(error ? null : data)
  }, [atletaId])
  useEffect(() => { carica() }, [carica])
  return [stato, carica]
}

const decidi = (atletaId, si) => supabase.rpc('consenso_benessere', { p_atleta: atletaId, p_si: si })

function Errore({ children }) {
  return children ? <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mt-3">{children}</p> : null
}

// La richiesta di consenso, per l'atleta (nome vuoto) o per il genitore (nome del figlio)
function Richiesta({ atletaId, nome, onFatto, onDopo }) {
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')
  async function si() {
    setInvio(true)
    setErrore('')
    const { error } = await decidi(atletaId, true)
    setInvio(false)
    if (error) return setErrore('Non sono riuscito a salvare: ' + error.message)
    onFatto()
  }
  return (
    <>
      <p className="text-[15px] text-slate-600 mt-1">
        {nome
          ? <>Dopo l'allenamento {nome} può dire al coach, con tre tocchi, quanta fatica ha fatto, come ha dormito e se ha dolori. {nome} ha meno di 14 anni: serve il tuo consenso di genitore.</>
          : <>Dopo l'allenamento puoi dire al coach, con tre tocchi, quanta fatica hai fatto, come hai dormito e se hai dolori.</>}
      </p>
      <p className="text-[13px] text-slate-500 mt-2">
        Sono dati sulla salute. Li vedono {nome ? `${nome}, i coach della squadra` : 'solo tu, i coach della squadra'} e l'amministratore dell'app; i compagni no.
        Se dici di no, il resto dell'app funziona uguale. Puoi cambiare idea dal Profilo: le risposte si cancellano.{' '}
        <Link to="/privacy" className="inline-block py-1 font-bold text-blue-600 underline">Informativa</Link>
      </p>
      <div className={`grid gap-2 mt-3 ${onDopo ? 'grid-cols-2' : ''}`}>
        {onDopo && <button type="button" onClick={onDopo} className={BOTTONE_NO}>No, grazie</button>}
        <button type="button" onClick={si} disabled={invio} className={BOTTONE_SI}>{invio ? 'Salvo…' : 'Do il consenso'}</button>
      </div>
      <Errore>{errore}</Errore>
    </>
  )
}

const RIQUADRO = 'bg-white rounded-3xl p-4 mt-3 mb-3 shadow-card'
const TITOLO = 'font-display text-xl font-extrabold text-abisso'

// "No, grazie" resta su questo telefono: il riquadro non torna a chiedere ogni giorno
const chiaveNo = (id) => `swimline4:benessereNo:${id}`
function useDettoNo(id) {
  const [no, setNo] = useState(() => { try { return localStorage.getItem(chiaveNo(id)) === '1' } catch { return false } })
  const dici = () => {
    setNo(true)
    try { localStorage.setItem(chiaveNo(id), '1') } catch { /* non disponibile */ }
  }
  return [no, dici]
}

// Atleta, pagina Oggi. finito = l'allenamento c'è già stato di sicuro (presenza o tempi scritti)
export function BenessereOggi({ atletaId, giorno, finito }) {
  const [stato, ricarica] = useStato(atletaId)
  const [no, diciNo] = useDettoNo(atletaId)
  const oggi = dataLocale()
  if (!stato?.acceso || !siPuoRispondere(giorno, oggi)) return null
  if (stato.consenso) {
    // prima dell'allenamento il riquadro resta una riga sola
    const aperto = finito || giorno < oggi || new Date().getHours() >= 18
    return <Domande key={giorno} atletaId={atletaId} giorno={giorno} apertoSubito={aperto} />
  }
  if (no) return null
  return (
    <section className={RIQUADRO} aria-label="Com'è andata?">
      <p className={TITOLO}>Com'è andata?</p>
      {stato.sotto14 === null ? (
        <p className="text-[15px] text-slate-600 mt-1">Per usarla serve la tua data di nascita: chiedi al coach di farla aggiungere.</p>
      ) : stato.sotto14 ? (
        <>
          <p className="text-[15px] text-slate-600 mt-1">
            Qui puoi dire al coach fatica, sonno e dolori dopo l'allenamento. Hai meno di 14 anni: serve il sì di un genitore.{' '}
            {stato.genitori > 0
              ? 'Chiedi a mamma o papà di aprire SwimLine4 sul loro telefono: trovano la domanda in Oggi.'
              : 'Chiedi a mamma o papà di registrarsi come genitore e di collegarsi a te.'}
          </p>
          <button type="button" onClick={diciNo} className={BOTTONE_NO + ' w-full mt-3'}>Non mi interessa</button>
        </>
      ) : <Richiesta atletaId={atletaId} onFatto={ricarica} onDopo={diciNo} />}
    </section>
  )
}

function Domande({ atletaId, giorno, apertoSubito }) {
  const [risposte, setRisposte] = useState(undefined) // undefined = non ancora lette
  const [aperto, setAperto] = useState(apertoSubito)
  const [errore, setErrore] = useState('')

  useEffect(() => {
    let attivo = true
    supabase.from('benessere').select('fatica, sonno, dolori').eq('atleta_id', atletaId).eq('data', giorno).maybeSingle()
      .then(({ data, error }) => {
        if (!attivo || error) return
        setRisposte(data || {})
        if (completo(data)) setAperto(false)
      })
    return () => { attivo = false }
  }, [atletaId, giorno])

  if (risposte === undefined) return null

  // un tocco = salvato. Parte solo la domanda toccata: due tocchi veloci non si cancellano a vicenda
  async function tocca(campo, valore) {
    const prima = risposte[campo] ?? null
    if (prima === valore) return
    setRisposte((r) => ({ ...r, [campo]: valore }))
    setErrore('')
    const { error } = await supabase.from('benessere').upsert({ atleta_id: atletaId, data: giorno, [campo]: valore }, { onConflict: 'atleta_id,data' })
    if (!error) return
    setRisposte((r) => (r[campo] === valore ? { ...r, [campo]: prima } : r))
    setErrore('Risposta non salvata: controlla la connessione e tocca di nuovo.')
  }

  const testo = riassunto(risposte)
  if (!aperto) {
    return (
      <section className={RIQUADRO} aria-label="Com'è andata?">
        <button type="button" onClick={() => setAperto(true)} aria-expanded="false" className="cliccabile w-full min-h-[44px] flex items-center justify-between gap-3 text-left">
          <span className="min-w-0">
            <span className="block font-display text-lg font-extrabold text-abisso">Com'è andata?</span>
            <span className="block text-[13px] text-slate-500">{testo || 'Dopo l\'allenamento: fatica, sonno e dolori'}</span>
          </span>
          <span className="shrink-0 text-sm font-bold text-blue-600">{testo ? 'Cambia' : 'Rispondi'}</span>
        </button>
      </section>
    )
  }
  return (
    <section className={RIQUADRO} aria-label="Com'è andata?">
      <div className="flex items-baseline justify-between gap-3">
        <p className={TITOLO}>Com'è andata?</p>
        <p role="status" className="text-[13px] font-semibold text-slate-500">{completo(risposte) ? 'Salvato ✓' : 'Lo vede il coach'}</p>
      </div>
      {DOMANDE.map((d) => (
        <div key={d.campo} role="group" aria-label={d.nome} className="mt-3">
          <p className="text-[13px] font-bold text-slate-500 mb-1.5">{d.nome}</p>
          <div className="grid grid-flow-col auto-cols-fr gap-1.5">
            {d.voci.map(([v, nome]) => {
              const scelto = risposte[d.campo] === v
              return (
                <button key={v} type="button" aria-pressed={scelto} onClick={() => tocca(d.campo, v)}
                  className={`cliccabile min-h-[52px] rounded-2xl px-0.5 text-[12px] min-[360px]:text-[13px] leading-tight font-bold ${scelto ? 'bg-blue-600 text-white' : 'bg-bordo text-abisso'}`}>
                  {nome}
                </button>
              )
            })}
          </div>
        </div>
      ))}
      {risposte.dolori === 2 && <p className="text-[13px] font-semibold text-slate-600 mt-3">Dillo anche a voce al coach e a casa, prima di tornare in acqua.</p>}
      <Errore>{errore}</Errore>
    </section>
  )
}

// Atleta, Profilo › Privacy: ritirare il consenso (compare solo se c'è)
export function RitiraBenessere() {
  const { user } = useAuth()
  const [stato, ricarica] = useStato(user.id)
  const [errore, setErrore] = useState('')
  if (!stato?.consenso) return null
  async function ritira() {
    if (!window.confirm('Non dire più al coach com\'è andata? Le risposte già date si cancellano.')) return
    const { error } = await decidi(user.id, false)
    if (error) return setErrore('Non sono riuscito a salvare: ' + error.message)
    ricarica()
  }
  return (
    <div>
      <Riga etichetta="Com'è andata?" descrizione="Il coach vede fatica, sonno e dolori che scrivi. Se ritiri il consenso si cancellano">
        <button type="button" onClick={ritira} className="cliccabile min-h-[44px] px-3 rounded-campo text-sm font-bold text-blue-600 bg-schiuma">Ritira</button>
      </Riga>
      <Errore>{errore}</Errore>
    </div>
  )
}

// Genitore, Profilo › I miei figli: dare o ritirare il consenso (solo figli sotto i 14 anni)
export function ConsensoFiglio({ atletaId, nome }) {
  const [stato, ricarica] = useStato(atletaId)
  const [errore, setErrore] = useState('')
  if (!stato?.sotto14 || (!stato.acceso && !stato.consenso)) return null
  async function ritira() {
    if (!window.confirm(`${nome} non dirà più al coach com'è andata e le risposte già date si cancellano. Continuare?`)) return
    const { error } = await decidi(atletaId, false)
    if (error) return setErrore('Non sono riuscito a salvare: ' + error.message)
    ricarica()
  }
  return (
    <div className="bg-bordo rounded-2xl p-3.5 mt-3">
      <p className="text-[15px] font-bold text-abisso">Com'è andata?</p>
      {stato.consenso ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] text-slate-600">Consenso dato il {new Date(stato.consenso).toLocaleDateString('it-IT')}: il coach vede fatica, sonno e dolori.</p>
          <button type="button" onClick={ritira} className="cliccabile shrink-0 min-h-[44px] px-3 rounded-campo text-sm font-bold text-blue-600 bg-white">Ritira</button>
        </div>
      ) : <Richiesta atletaId={atletaId} nome={nome} onFatto={ricarica} />}
      <Errore>{errore}</Errore>
    </div>
  )
}

// Genitore, pagina Oggi: la domanda per ogni figlio sotto i 14 anni che aspetta un sì
export function ConsensoFigli() {
  const { approvati } = useFigli()
  return approvati.map((f) => <ConsensoInAttesa key={f.id} atletaId={f.atleta_id} nome={f.nome} />)
}

function ConsensoInAttesa({ atletaId, nome }) {
  const [stato, ricarica] = useStato(atletaId)
  const [no, diciNo] = useDettoNo(atletaId)
  if (no || !stato?.acceso || !stato.sotto14 || stato.consenso) return null
  return (
    <section className={RIQUADRO} aria-label={`Com'è andata? Consenso per ${nome}`}>
      <p className={TITOLO}>Com'è andata? · {nome}</p>
      <Richiesta atletaId={atletaId} nome={nome} onFatto={ricarica} onDopo={diciNo} />
    </section>
  )
}

const COLORE_DOLORI = { 1: 'bg-amber-100 text-amber-800', 2: 'bg-red-100 text-red-700' }

// Coach, pagina Oggi: le risposte del giorno. nomi = { id: 'Anna R.' }
export function BenessereSquadra({ nomi, giorno }) {
  const [righe, setRighe] = useState(null)
  const ids = Object.keys(nomi).join(',')
  useEffect(() => {
    let attivo = true
    setRighe(null)
    if (!ids) return
    supabase.from('benessere').select('atleta_id, fatica, sonno, dolori').in('atleta_id', ids.split(',')).eq('data', giorno)
      .then(({ data, error }) => { if (attivo && !error) setRighe(perIlCoach(data || [])) })
    return () => { attivo = false }
  }, [ids, giorno])
  if (!righe) return null
  return (
    <section aria-label="Com'è andata?" className="bg-white rounded-3xl px-4 pt-3 pb-2 mb-3 shadow-card">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-xs font-bold tracking-widest text-slate-500 uppercase">Com'è andata?</p>
        {righe.length > 0 && <p className="text-[13px] text-slate-500">{righe.length} {righe.length === 1 ? 'risposta' : 'risposte'}</p>}
      </div>
      {righe.length === 0 ? <p className="text-[15px] text-slate-500 py-3">Nessuna risposta per questo giorno.</p> : (
        <ul>
          {righe.map((r) => (
            <li key={r.atleta_id} className="py-2.5 border-t border-slate-100 first:border-t-0 flex items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-[15px] font-bold text-abisso truncate">{nomi[r.atleta_id]}</span>
                <span className="block text-[13px] text-slate-500">{riassunto({ ...r, dolori: null })}</span>
              </span>
              {r.dolori > 0 && <span className={`shrink-0 text-xs font-bold rounded-full px-2.5 py-1 ${COLORE_DOLORI[r.dolori]}`}>{r.dolori === 2 ? 'Dolori forti' : 'Un po\' di dolori'}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
