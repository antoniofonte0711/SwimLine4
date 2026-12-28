import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import SchermataPubblica from '../components/SchermataPubblica'
import Icona from '../components/Icona'
import ConEmoji from '../components/ConEmoji'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabaseClient'
import { dimenticaAcquisto, leggiSessione, prenotazioneFatta, ricordaAcquisto } from '../lib/acquisti'
import { statoPrenotazione } from '../lib/call'
import { dataItaliana, PIANI } from '../lib/presentazione'

// Qui riporta Stripe dopo il pagamento: /benvenuto?sessione=cs_...
// - senza account: ci si registra (o si entra) e si torna qui da soli
// - con un account da coach: si attiva la squadra o la società
// - consulenza: giorno e ora sono scelti prima di pagare, qui si vede la call confermata
const PROVE = 30 // ogni 2 secondi: l'avviso di Stripe di solito arriva subito

const CAMPO = 'w-full min-h-[50px] rounded-campo border border-linea bg-bordo px-3.5 text-[15px] font-semibold text-abisso focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-400'
const BLU = 'flex w-full min-h-[54px] items-center justify-center rounded-campo bg-blue-600 px-4 font-display text-lg font-extrabold text-white transition hover:bg-blue-700 active:scale-[0.98] disabled:opacity-60'
const CHIARO = 'flex w-full min-h-[50px] items-center justify-center rounded-campo bg-schiuma px-4 font-bold text-blue-700'

const Avviso = ({ children }) => <p role="alert" className="rounded-campo bg-red-600 px-3 py-2 text-sm text-white">{children}</p>

function Attiva({ sessione, piano }) {
  const { user, profile, ricaricaProfilo } = useAuth()
  const navigate = useNavigate()
  const scritti = user.user_metadata || {}
  const haSquadra = profile.role === 'coach'
  const societa = piano === 'intermedio'
  const [squadra, setSquadra] = useState(scritti.nome_squadra || '')
  const [nomeSocieta, setNomeSocieta] = useState(scritti.nome_societa || '')
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')
  const partito = useRef(false)

  const attiva = useCallback(async () => {
    setInvio(true)
    setErrore('')
    const { error } = await supabase.rpc('attiva_acquisto', { p_sessione: sessione, p_squadra: squadra, p_societa: nomeSocieta })
    if (error) {
      setInvio(false)
      return setErrore(error.message)
    }
    dimenticaAcquisto()
    await ricaricaProfilo()
    navigate('/dashboard', { replace: true })
  }, [sessione, squadra, nomeSocieta, ricaricaProfilo, navigate])

  // nomi già scritti in registrazione (o non servono): parte da solo, una volta
  const pronto = (haSquadra || squadra) && (!societa || nomeSocieta)
  useEffect(() => {
    if (partito.current || !pronto) return
    partito.current = true
    attiva()
  }, [pronto, attiva])

  if (invio) return <p role="status" className="text-slate-600">{haSquadra ? 'Attivo il piano…' : 'Preparo la tua squadra…'}</p>
  return (
    <form onSubmit={(e) => { e.preventDefault(); partito.current = true; attiva() }} className="grid gap-4">
      {societa && (
        <div>
          <label htmlFor="nome-societa" className="mb-1 block font-bold"><ConEmoji>Nome della società</ConEmoji></label>
          <input id="nome-societa" className={CAMPO} value={nomeSocieta} maxLength={60} required
            onChange={(e) => { partito.current = true; setNomeSocieta(e.target.value) }} />
        </div>
      )}
      {!haSquadra && (
        <div>
          <label htmlFor="nome-squadra" className="mb-1 block font-bold"><ConEmoji>{societa ? 'La squadra che alleni tu' : 'Nome della squadra'}</ConEmoji></label>
          <input id="nome-squadra" className={CAMPO} value={squadra} maxLength={60} required
            onChange={(e) => { partito.current = true; setSquadra(e.target.value) }} />
        </div>
      )}
      {errore && <Avviso>{errore}</Avviso>}
      <button className={BLU}>{errore ? 'Riprova' : 'Attiva'}</button>
      <button type="button" className={CHIARO} onClick={() => { dimenticaAcquisto(); navigate('/dashboard') }}>Vai all'app</button>
    </form>
  )
}

// La call si conferma con l'avviso di Stripe: si chiede finché non risulta scritta in calendario
function Call({ user }) {
  const [id] = useState(prenotazioneFatta)
  const [stato, setStato] = useState(null) // { confermata, quando: [{ giorno, ora, ore }] }

  useEffect(() => {
    if (!id) return
    let attivo = true
    let timer
    let prove = 0
    async function chiedi() {
      const s = await statoPrenotazione(id).catch(() => null)
      if (!attivo) return
      if (s) setStato(s)
      if (!s?.confermata && ++prove < PROVE) timer = setTimeout(chiedi, 3000)
    }
    chiedi()
    return () => { attivo = false; clearTimeout(timer) }
  }, [id])

  return (
    <>
      <p role="status" className="text-slate-600">
        {stato?.confermata ? 'Prenotato. Ti arriva l\'invito per email.'
          : id ? 'Pagamento ricevuto. Segno la call in calendario…'
          : 'Pagamento ricevuto. L\'invito con giorno e ora arriva per email.'}
      </p>
      {stato?.confermata && (
        <ul className="grid gap-2">
          {stato.quando.map((q) => (
            <li key={`${q.giorno}|${q.ora}`} className="rounded-campo bg-schiuma px-3 py-2 font-bold">
              {dataItaliana(q.giorno, { weekday: 'long', day: 'numeric', month: 'long' })}, {q.ora}:00 – {q.ora + q.ore}:00
            </li>
          ))}
        </ul>
      )}
      {user && <Link to="/dashboard" className={CHIARO}>Torna all'app</Link>}
    </>
  )
}

export default function Benvenuto() {
  const [parametri] = useSearchParams()
  const sessione = leggiSessione(parametri.get('sessione'))
  const { user, profile, loading } = useAuth()
  const [acquisto, setAcquisto] = useState(null) // { tipo, piano, ore, usato, email }
  const [scaduto, setScaduto] = useState(false)
  const [giro, setGiro] = useState(0)

  useEffect(() => {
    if (!sessione) return
    let attivo = true
    let timer
    let prove = 0
    async function chiedi() {
      const { data } = await supabase.rpc('stato_acquisto', { p_sessione: sessione })
      if (!attivo) return
      if (data) {
        // resta da attivare anche dopo la registrazione e l'email di conferma
        if (data.tipo === 'piano' && !data.usato && data.attivo) ricordaAcquisto(sessione)
        else dimenticaAcquisto()
        return setAcquisto(data)
      }
      if (++prove >= PROVE) return setScaduto(true)
      timer = setTimeout(chiedi, 2000)
    }
    setScaduto(false)
    chiedi()
    return () => { attivo = false; clearTimeout(timer) }
  }, [sessione, giro])

  const nome = PIANI.find((p) => p.id === acquisto?.piano)?.nome
  const coach = ['coach', 'coach_in_attesa'].includes(profile?.role)
  let titolo = 'Controllo il pagamento…', corpo

  if (!sessione) {
    titolo = 'Link non completo'
    corpo = <><p className="text-slate-600">Qui si arriva dopo un pagamento. Se hai già pagato, apri l'ultima pagina di Stripe e torna da lì.</p><Link to="/piani" className={BLU}>Vedi i piani</Link></>
  } else if (scaduto) {
    titolo = 'Il pagamento non è ancora arrivato'
    corpo = <><p className="text-slate-600">Con alcuni metodi serve più tempo. Tieni aperta questa pagina, oppure torna con lo stesso link più tardi: non pagare di nuovo.</p><button type="button" className={BLU} onClick={() => setGiro(giro + 1)}>Controlla di nuovo</button></>
  } else if (!acquisto || loading) {
    corpo = <p role="status" className="text-slate-600">Ci vuole un attimo.</p>
  } else if (acquisto.tipo === 'consulenza') {
    titolo = 'Consulenza pagata: ci siamo'
    corpo = <Call user={user} />
  } else if (acquisto.rimborsato || !acquisto.attivo) {
    titolo = acquisto.rimborsato ? 'Pagamento rimborsato' : 'Abbonamento finito'
    corpo = <><p className="text-slate-600">Questo acquisto non attiva più il piano {nome}.</p><Link to="/piani" className={BLU}>Vedi i piani</Link></>
  } else if (acquisto.usato) {
    titolo = `Il piano ${nome} è attivo`
    corpo = <Link to={user ? '/dashboard' : '/login'} className={BLU}>{user ? 'Vai alla tua squadra' : 'Accedi'}</Link>
  } else if (user && coach) {
    titolo = `Piano ${nome}: pagamento ricevuto`
    corpo = <Attiva sessione={sessione} piano={acquisto.piano} />
  } else if (user) {
    titolo = `Piano ${nome}: pagamento ricevuto`
    corpo = <><p className="text-slate-600">Il tuo account non è da allenatore. Esci dal Profilo e registrati come coach con un'altra email: il pagamento resta valido e lo ritrovi con questo link.</p><Link to="/profilo" className={BLU}>Vai al Profilo</Link></>
  } else {
    titolo = `Piano ${nome}: pagamento ricevuto`
    corpo = (
      <>
        <p className="text-slate-600">Manca solo il tuo account: {acquisto.piano === 'intermedio' ? 'la tua società' : 'la tua squadra'} si attiva da sola, senza codici.</p>
        <Link to={`/registrati?acquisto=${sessione}`} className={BLU}>Crea il tuo account</Link>
        <Link to="/login" className={CHIARO}>Ho già un account</Link>
      </>
    )
  }

  return (
    <SchermataPubblica larghezza="max-w-md">
      <section className="rounded-card bg-white p-6 shadow-card">
        {acquisto?.attivo && (
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white"><Icona nome="spunta" className="h-8 w-8" /></span>
        )}
        <h1 className="mb-3 font-display text-[28px] font-extrabold leading-tight">{titolo}</h1>
        <div className="grid gap-3">{corpo}</div>
      </section>
    </SchermataPubblica>
  )
}
