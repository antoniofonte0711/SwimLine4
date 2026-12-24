import { useState, useEffect } from 'react'
import { useNavigate, Link, Navigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabaseClient'
import SfondoVasca from '../components/SfondoVasca'
import Icona from '../components/Icona'
import InputPassword from '../components/InputPassword'
import InputData from '../components/InputData'
import BarraPassword from '../components/BarraPassword'
import ControllaEmail from '../components/ControllaEmail'
import { ETA_CONSENSO, erroreAuth, eta } from '../lib/erroriAuth'
import { erroreNascita } from '../lib/dataScritta'
import { SESSI } from '../lib/categorie'
import { STILI_PROPRI } from '../lib/pianoSquadra'

// Proprio stile (PS): quando il coach scrive un lavoro in PS, i tempi dell'atleta vanno in questo stile
const DESCRIZIONE_PS = { Dorso: 'sulla schiena', Rana: 'gambe a rana', Farfalla: 'delfino' }
import { VERSIONE_INFORMATIVA } from '../lib/privacy'
import { MESSAGGIO_RUBATA, volteRubata } from '../lib/passwordRubata'
import { registraErrore } from '../lib/registroErrori'
import { Marchio, Scritta } from '../components/Logo'
import ConEmoji from '../components/ConEmoji'
import TestoPrivacy from '../components/TestoPrivacy'
import { leggiSessione } from '../lib/acquisti'
import { PIANI } from '../lib/presentazione'

const CAMPO = 'w-full min-h-[46px] border border-white/70 bg-white rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white transition'
// Come entra un coach: 'gratis' (squadra nuova nel piano Free), 'codice' titolare, con un 'altro' coach.
// Chi arriva da un pagamento non sceglie: 'acquisto'.
const MODI_COACH = [
  ['gratis', 'Inizio gratis', 'Creo la mia squadra, senza pagare'],
  ['codice', 'Ho il codice titolare', 'Me l\'ha dato SwimLine4 o la mia società'],
  ['altro', 'Alleno con un altro coach', 'La squadra ha già il primo coach'],
]

export default function Registrati() {
  const [nome, setNome] = useState('')
  const [cognome, setCognome] = useState('')
  const [dataNascita, setDataNascita] = useState('')
  const [dataScritta, setDataScritta] = useState('')
  const [sesso, setSesso] = useState('')
  const [proprioStile, setProprioStile] = useState('')
  const [parametri] = useSearchParams()
  const sessione = leggiSessione(parametri.get('acquisto')) // /registrati?acquisto=cs_...: arriva da un pagamento
  const [acquisto, setAcquisto] = useState(null)
  const [role, setRole] = useState(sessione || parametri.has('coach') ? 'coach' : 'atleta')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [codice, setCodice] = useState('') // codice titolare, lo dà l'admin (migrazione 62)
  const [squadre, setSquadre] = useState([])
  const [squadraScelta, setSquadraScelta] = useState('')
  const [modoCoach, setModoCoach] = useState(sessione ? 'acquisto' : 'gratis')
  const [nomeSquadra, setNomeSquadra] = useState('')
  const [nomeSocieta, setNomeSocieta] = useState('')
  const [privacy, setPrivacy] = useState(false)
  const [consensoGenitore, setConsensoGenitore] = useState(false)
  const [leggi, setLeggi] = useState(false) // informativa aperta qui: andando su /privacy si perdeva quello già scritto
  const [invio, setInvio] = useState(false)
  const [entrato, setEntrato] = useState(false) // account attivo subito (senza conferma email)
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  // atleta sotto i 14 anni: serve il consenso di un genitore
  const anni = eta(dataNascita)
  const modo = role === 'coach' ? modoCoach : ''
  const entraComeCoach = modo === 'altro'
  const creaSquadra = modo === 'gratis' || modo === 'acquisto'
  const conSocieta = modo === 'acquisto' && acquisto?.piano === 'intermedio'
  const minore = role === 'atleta' && anni !== null && anni < ETA_CONSENSO
  // proprio stile obbligatorio per tutti gli atleti, come gli altri campi (Antonio, 10/12)
  const psObbligatorio = role === 'atleta'

  useEffect(() => {
    // il nome della società accanto al gruppo: due "Esordienti" di società diverse non si confondono
    supabase.from('squadre').select('id, nome, coach_id, societa(nome)').then(({ data }) => {
      if (data) setSquadre(data.map((s) => ({ id: s.id, conCoach: !!s.coach_id, nome: s.societa?.nome ? `${s.nome} · ${s.societa.nome}` : s.nome }))
        .sort((a, b) => a.nome.localeCompare(b.nome)))
    })
  }, [])

  useEffect(() => {
    if (!sessione) return
    supabase.rpc('stato_acquisto', { p_sessione: sessione }).then(({ data }) => {
      if (data?.tipo !== 'piano' || data.usato) return setModoCoach('gratis')
      setAcquisto(data)
      setEmail((e) => e || data.email || '')
    })
  }, [sessione])

  async function handleRegister(e) {
    e.preventDefault()
    setError('')
    const nascitaSbagliata = erroreNascita(dataScritta)
    // tutti i campi sono obbligatori
    if (!nome.trim() || !cognome.trim()) return setError('Scrivi nome e cognome.')
    if (nascitaSbagliata) return setError(nascitaSbagliata)
    if (role === 'atleta' && !sesso) return setError('Scegli la categoria nelle gare: maschile o femminile.')
    if (conSocieta && nomeSocieta.trim().length < 2) return setError('Scrivi il nome della società.')
    if (creaSquadra && nomeSquadra.trim().length < 2) return setError('Scrivi il nome della squadra.')
    if (modo === 'codice' && !codice.trim()) return setError('Scrivi il codice titolare.')
    if (entraComeCoach && !squadraScelta) return setError('Scegli la squadra in cui alleni.')
    if (role !== 'coach' && !squadraScelta) return setError('Scegli la tua squadra.')
    if (psObbligatorio && !proprioStile) return setError('Scegli il tuo proprio stile: dorso, rana o farfalla.')
    if (password.length < 8) return setError('La password deve avere almeno 8 caratteri.')
    if (!privacy) return setError('Per continuare leggi e accetta l\'informativa privacy.')
    if (minore && !consensoGenitore) return setError('Sotto i 14 anni serve il consenso di un genitore: chiedi a mamma o papà di spuntare la casella.')

    // il consenso resta salvato insieme all'account (data e versione dell'informativa)
    const metadata = {
      nome: nome.trim(), cognome: cognome.trim(), data_nascita: dataNascita, role,
      privacy_accettata: new Date().toISOString(), privacy_versione: VERSIONE_INFORMATIVA,
      ...(minore ? { consenso_genitore: true } : {}),
      ...(role === 'atleta' && sesso ? { sesso } : {}),
      ...(role === 'atleta' && proprioStile ? { proprio_stile: proprioStile } : {}),
    }
    if (entraComeCoach) {
      metadata.squadra_coach_id = squadraScelta
    } else if (modo === 'codice') {
      metadata.codice_titolare = codice.trim()
    } else if (creaSquadra) {
      // la squadra nasce al primo accesso (AttesaCoach o Benvenuto): un'email mai confermata non lascia squadre vuote
      metadata.nome_squadra = nomeSquadra.trim()
      if (conSocieta) metadata.nome_societa = nomeSocieta.trim()
      if (modo === 'acquisto') metadata.acquisto = sessione
      else metadata.inizio_gratis = true
    } else if (role !== 'coach' && squadraScelta) {
      metadata.squadra_id = squadraScelta
    }

    setInvio(true)
    // il codice si controlla prima di creare l'account: se è sbagliato lo si corregge subito
    if (modo === 'codice') {
      const { data: squadra, error: errCodice } = await supabase.rpc('controlla_codice_titolare', { p_codice: codice })
      if (errCodice || !squadra) {
        setInvio(false)
        return setError(errCodice ? 'Non riesco a controllare il codice: riprova tra poco.' : 'Codice non valido o già usato: controllalo, o chiedine uno nuovo.')
      }
    }
    if (creaSquadra) {
      const { data: occupato } = await supabase.rpc('nome_squadra_occupato', { p_nome: nomeSquadra })
      if (occupato) {
        setInvio(false)
        return setError('Esiste già una squadra con questo nome: aggiungi la città o la categoria.')
      }
    }
    if (await volteRubata(password)) {
      setInvio(false)
      return setError(MESSAGGIO_RUBATA)
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: metadata },
    })
    setInvio(false)

    if (error) {
      // email di conferma non partita (servizio email di Supabase): lo sa subito anche l'admin
      if (/sending|not authorized|smtp/i.test(error.message || '')) registraErrore(error, 'Registrazione: email di conferma non inviata')
      setError(erroreAuth(error))
      return
    }

    // Email già registrata: Supabase non dà errore (per non rivelare chi è iscritto) e non manda email.
    // Si riconosce perché l'utente restituito non ha nessuna identità.
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      setError('Esiste già un account con questa email: accedi, oppure usa "Password dimenticata?" nella pagina di accesso.')
      return
    }

    // Se Supabase non chiede la conferma dell'email l'account è già attivo: si entra subito.
    // Altrimenti la schermata "Controlla la tua email" (link o codice), senza uscire dall'app.
    const attivo = !!data?.session
    setEntrato(attivo)
    setSuccess(true)
    if (attivo) setTimeout(() => navigate('/dashboard'), 3500)
  }

  // già collegato: dritto nel proprio account (non dopo la registrazione appena fatta, che mostra il suo messaggio)
  if (!loading && user && !success) return <Navigate to="/dashboard" replace />

  if (success) {
    return (
      <div className="min-h-screen relative overflow-hidden flex items-center justify-center bg-[#0a3fbf] px-4 py-8">
      <SfondoVasca />
        <div className="relative bg-white rounded-[28px] shadow-[0_24px_60px_rgba(4,26,77,0.35)] p-7 w-full max-w-sm">
          {entrato ? (
            <div className="text-center">
              <span className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-blue-600 text-white flex items-center justify-center">
                <Icona nome="spunta" className="w-8 h-8" />
              </span>
              <p className="font-display text-xl font-extrabold text-abisso">Registrazione completata!</p>
              <p className="text-sm text-slate-600 mt-2">Il tuo account è pronto: tra un attimo entri nell'app.</p>
            </div>
          ) : (
            <ControllaEmail email={email} tipo="signup" onFatto={() => navigate('/dashboard')} onIndietro={() => setSuccess(false)} />
          )}
          {creaSquadra && (
            <p className="text-sm text-slate-600 mt-4 text-center">{modo === 'acquisto' ? 'Appena entri, il tuo piano si attiva da solo.' : 'Appena entri trovi la tua squadra pronta.'}</p>
          )}
          {modo === 'codice' && (
            <p className="text-sm text-slate-600 mt-4 text-center">Sei il primo coach della squadra. Dai il suo nome agli atleti per farli entrare.</p>
          )}
          {entraComeCoach && (
            <p className="text-sm text-slate-600 mt-4 text-center">Il primo coach della squadra riceve la tua richiesta: diventi coach quando la approva.</p>
          )}
          {role !== 'coach' && squadraScelta && (
            <p className="text-sm text-slate-600 mt-4 text-center">Il coach della squadra riceve la tua richiesta: entri quando la approva.</p>
          )}
          {!entrato && (
            <p className="text-xs text-slate-500 mt-3 text-center">
              Non arriva nemmeno dopo qualche minuto? Avvisa il tuo coach: l'amministratore può attivarti.
            </p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen relative overflow-hidden flex items-center justify-center bg-[#0a3fbf] px-4 py-8">
      <SfondoVasca />
      <form onSubmit={handleRegister} className="su-acqua w-full max-w-sm relative px-1 py-2">
        <div className="flex justify-center mb-4">
          <Marchio className="w-16 h-16 shadow-md" />
        </div>
        <h1 className="flex justify-center mb-2"><Scritta className="h-14 drop-shadow-[0_6px_18px_rgba(2,14,45,0.65)]" /></h1>
        <p className="text-base font-semibold text-white/90 text-center mb-6">Crea il tuo account</p>
        {acquisto && modo === 'acquisto' && (
          <p className="senza-ombra mb-5 flex items-center gap-3 rounded-2xl bg-white px-4 py-3 text-sm font-semibold text-abisso">
            <Icona nome="spunta" className="h-6 w-6 shrink-0 text-blue-600" />
            Piano {PIANI.find((p) => p.id === acquisto.piano)?.nome} pagato. Si attiva quando entri.
          </p>
        )}

        <label className="block text-sm font-bold text-white mb-1"><ConEmoji>Nome</ConEmoji></label>
        <input value={nome} onChange={(e) => setNome(e.target.value)}
          className="w-full min-h-[46px] border border-white/70 bg-white rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white transition mb-4" required />

        <label className="block text-sm font-bold text-white mb-1"><ConEmoji>Cognome</ConEmoji></label>
        <input value={cognome} onChange={(e) => setCognome(e.target.value)}
          className="w-full min-h-[46px] border border-white/70 bg-white rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white transition mb-4" required />

        <label htmlFor="data-nascita" className="block text-sm font-bold text-white mb-1"><ConEmoji>Data di nascita</ConEmoji></label>
        <InputData id="data-nascita" valore={dataNascita} required
          onChange={(iso, testo) => { setDataNascita(iso); setDataScritta(testo) }}
          className="w-full min-h-[46px] border border-white/70 bg-white rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white transition" />
        <p id="data-nascita-aiuto" className="text-xs text-white/85 mt-1 mb-4">Scrivi solo i numeri, es. 05032012: le barre si mettono da sole.</p>

        {modo !== 'acquisto' && <><label className="block text-sm font-bold text-white mb-1"><ConEmoji>Sei...</ConEmoji></label>
        <select value={role} onChange={(e) => setRole(e.target.value)}
          className="w-full min-h-[46px] border border-white/70 bg-white rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white transition mb-4">
          <option value="atleta">Atleta</option>
          <option value="coach">Coach</option>
          <option value="genitore">Genitore</option>
        </select></>}

        {role === 'atleta' && (
          <>
            <label htmlFor="sesso" className="block text-sm font-bold text-white mb-1"><ConEmoji>Categoria nelle gare</ConEmoji></label>
            <select id="sesso" value={sesso} onChange={(e) => setSesso(e.target.value)} required
              className="w-full min-h-[46px] border border-white/70 bg-white rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white transition">
              <option value="" disabled>Scegli</option>
              {SESSI.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
            <p className="text-xs text-white/85 mt-1 mb-4">Serve solo a calcolare la tua categoria FIN (maschi e femmine hanno età diverse).</p>

            <p id="ps-etichetta" className="block text-sm font-bold text-white mb-1">Il tuo proprio stile{psObbligatorio ? '' : ' (facoltativo)'}</p>
            <div className="grid gap-2" role="radiogroup" aria-labelledby="ps-etichetta" aria-describedby="ps-aiuto">
              {STILI_PROPRI.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={proprioStile === s} onClick={() => setProprioStile(psObbligatorio || proprioStile !== s ? s : '')}
                  className={`min-h-[46px] rounded-2xl px-3.5 border-2 flex items-center justify-between gap-2 text-left transition-colors ${
                    proprioStile === s ? 'border-blue-600 bg-schiuma' : 'border-white/70 bg-white'}`}>
                  <span><b className="text-abisso">{s}</b> <span className="text-sm text-slate-500">· {DESCRIZIONE_PS[s]}</span></span>
                  <span aria-hidden="true" className={`w-5 h-5 rounded-full border-2 shrink-0 ${proprioStile === s ? 'border-blue-600 bg-blue-600 shadow-[inset_0_0_0_3px_white]' : 'border-slate-300'}`} />
                </button>
              ))}
            </div>
            <p id="ps-aiuto" className="text-xs text-white/85 mt-1 mb-4">Quando il coach scrive un lavoro in <b>PS</b>, i tuoi tempi vanno in questo stile. Potrai cambiarlo dal Profilo.</p>
          </>
        )}

        {role === 'coach' && modo !== 'acquisto' && (
          <div className="grid gap-2 mb-4" role="radiogroup" aria-label="La squadra del coach">
            {MODI_COACH.map(([v, titolo, sotto]) => (
              <button key={titolo} type="button" role="radio" aria-checked={modoCoach === v}
                onClick={() => { setModoCoach(v); setSquadraScelta('') }}
                className={`min-h-[56px] rounded-2xl px-3.5 py-2 border-2 flex items-center justify-between gap-2 text-left transition-colors ${
                  modoCoach === v ? 'border-blue-600 bg-schiuma' : 'border-white/70 bg-white'}`}>
                <span><b className="block text-abisso">{titolo}</b><span className="text-sm text-slate-500">{sotto}</span></span>
                <span aria-hidden="true" className={`w-5 h-5 rounded-full border-2 shrink-0 ${modoCoach === v ? 'border-blue-600 bg-blue-600 shadow-[inset_0_0_0_3px_white]' : 'border-slate-300'}`} />
              </button>
            ))}
          </div>
        )}

        {creaSquadra ? (
          <>
            {conSocieta && (
              <>
                <label htmlFor="nome-societa" className="block text-sm font-bold text-white mb-1"><ConEmoji>Nome della società</ConEmoji></label>
                <input id="nome-societa" value={nomeSocieta} onChange={(e) => setNomeSocieta(e.target.value)} required maxLength={60} className={CAMPO + ' mb-4'} />
              </>
            )}
            <label htmlFor="nome-squadra" className="block text-sm font-bold text-white mb-1"><ConEmoji>{conSocieta ? 'La squadra che alleni tu' : 'Nome della squadra'}</ConEmoji></label>
            <input id="nome-squadra" value={nomeSquadra} onChange={(e) => setNomeSquadra(e.target.value)} required maxLength={60} className={CAMPO + ' mb-1'} />
            <p className="text-xs text-white/85 mb-4">{conSocieta ? 'Le altre squadre le aggiungi dopo, dal Profilo.' : 'I tuoi atleti la cercano con questo nome.'}</p>
          </>
        ) : modo === 'codice' ? (
          <>
            <label htmlFor="codice-titolare" className="block text-sm font-bold text-white mb-1"><ConEmoji>Codice titolare</ConEmoji></label>
            <input id="codice-titolare" value={codice} onChange={(e) => setCodice(e.target.value.toUpperCase())} required
              maxLength={20} autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck="false" placeholder="Es. K7MP-2QXD"
              className="w-full min-h-[46px] border border-white/70 bg-white rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold tracking-widest text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white transition mb-1" />
            <p className="text-xs text-white/85 mb-4">Lo ricevi da SwimLine4 quando la tua squadra viene attivata.</p>
          </>
        ) : (
          <>
            <label className="block text-sm font-bold text-white mb-1">{entraComeCoach ? 'La squadra in cui alleni' : 'La tua squadra'}</label>
            <select value={squadraScelta} onChange={(e) => setSquadraScelta(e.target.value)} required
              className="w-full min-h-[46px] border border-white/70 bg-white rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white transition mb-4">
              <option value="" disabled>Scegli la tua squadra</option>
              {squadre.filter((s) => !entraComeCoach || s.conCoach).map((s) => (
                <option key={s.id} value={s.id}>{s.nome}</option>
              ))}
            </select>
            <p className="text-xs text-white/85 -mt-3 mb-4">{entraComeCoach ? 'Il primo coach deve approvarti: finché non lo fa non vedi la squadra.' : 'Entri quando il coach approva la richiesta.'}</p>
          </>
        )}

        <label className="block text-sm font-bold text-white mb-1"><ConEmoji>Email</ConEmoji></label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)}
          className="w-full min-h-[46px] border border-white/70 bg-white rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white transition mb-4" required />

        <label className="block text-sm font-bold text-white mb-1"><ConEmoji>Password (almeno 8 caratteri)</ConEmoji></label>
        <InputPassword value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password"
          className="w-full min-h-[46px] border border-white/70 bg-white rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white transition mb-4" />
        <BarraPassword password={password} />

        {minore && (
          <label className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-2xl p-3 mb-3 cursor-pointer">
            <input type="checkbox" checked={consensoGenitore} onChange={(e) => setConsensoGenitore(e.target.checked)} className="mt-1 w-5 h-5 shrink-0 accent-blue-600" />
            <span className="text-sm text-amber-900">
              <b>Per il genitore:</b> l'atleta ha meno di 14 anni. Sono il genitore (o chi ne fa le veci), ho letto l'informativa e do il consenso al trattamento dei suoi dati.
            </span>
          </label>
        )}
        <label className="flex items-start gap-3 mb-4 cursor-pointer">
          <input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} className="mt-1 w-5 h-5 shrink-0 accent-blue-600" />
          <span className="text-sm text-white/90">
            Ho letto l'informativa privacy e accetto il trattamento dei dati per usare l'app.
          </span>
        </label>
        <button type="button" onClick={() => setLeggi(!leggi)} aria-expanded={leggi} className="min-h-[44px] -mt-3 mb-2 ml-8 text-sm text-sky-200 font-bold underline">
          {leggi ? 'Chiudi l\'informativa' : 'Leggi l\'informativa privacy'}
        </button>
        {leggi && <div className="max-h-[50vh] overflow-y-auto bg-white rounded-2xl p-4 mb-4 senza-ombra"><TestoPrivacy /></div>}

        {error && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mb-4">{error}</p>}

        <button type="submit" disabled={invio}
          className="w-full min-h-[52px] bg-blue-600 text-white font-display font-extrabold text-lg rounded-2xl hover:bg-blue-700 active:scale-[0.98] transition disabled:opacity-60">
          {invio ? 'Creo l\'account…' : 'Crea account'}
        </button>

        <p className="text-sm text-white/90 text-center mt-5">
          Hai già un account?{' '}
          <Link to="/login" className="text-sky-200 font-bold underline">Accedi</Link>
        </p>
      </form>
    </div>
  )
}