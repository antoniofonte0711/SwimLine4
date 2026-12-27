import { useEffect, useRef, useState } from 'react'
import Icona from './Icona'
import { adessoRoma, dataItaliana, giorniPrenotabili, ORARI, oraLibera, PIANI } from '../lib/presentazione'

const VUOTO = { nome: '', email: '', telefono: '', squadra: '', piano: '' }
const CAMPO = 'w-full min-h-[48px] rounded-campo border border-linea bg-white px-3.5 py-2.5 text-base text-abisso focus:outline-none focus:ring-2 focus:ring-blue-500 aria-[invalid=true]:border-stato-errore'
const PRIMARIO = 'min-h-[48px] rounded-2xl bg-blue-600 px-6 font-display font-extrabold text-white transition hover:bg-blue-700 active:scale-[0.98] disabled:opacity-40 disabled:hover:bg-blue-600'
const SECONDARIO = 'min-h-[48px] rounded-2xl px-4 font-bold text-blue-600 transition hover:bg-schiuma'

const fascia = (h, ore = 0) => (ore ? `${h}:00 – ${h + ore}:00` : `${h}:00 – ${h}:30`)
const GIORNO = 864e5
const data = (g) => dataItaliana(g, { weekday: 'long', day: 'numeric', month: 'long' })

const SETTIMANA = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom']
const FRECCIA = 'flex h-11 w-11 items-center justify-center rounded-full border border-linea text-xl shadow-card transition hover:border-blue-500 disabled:opacity-30 disabled:hover:border-linea'

// Calendario di un mese (mese: "AAAA-MM"). Si toccano solo i giorni con almeno un orario libero.
function Calendario({ mese, cambiaMese, giorni, scelto, oggi, scegli }) {
  const [anno, m] = mese.split('-').map(Number)
  const vuote = (new Date(Date.UTC(anno, m - 1, 1)).getUTCDay() + 6) % 7
  const quanti = new Date(Date.UTC(anno, m, 0)).getUTCDate()
  const sposta = (n) => cambiaMese(new Date(Date.UTC(anno, m - 1 + n, 1)).toISOString().slice(0, 7))
  return (
    <div className="rounded-2xl border border-linea p-2 sm:p-4">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className={FRECCIA} aria-label="Mese precedente" disabled={mese <= giorni[0].slice(0, 7)} onClick={() => sposta(-1)}>‹</button>
        <p className="font-bold" aria-live="polite">{dataItaliana(`${mese}-01`, { month: 'long', year: 'numeric' })}</p>
        <button type="button" className={FRECCIA} aria-label="Mese successivo" disabled={mese >= giorni.at(-1).slice(0, 7)} onClick={() => sposta(1)}>›</button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {SETTIMANA.map((g) => <span key={g} aria-hidden="true" className="py-1 text-sm text-slate-500">{g}</span>)}
        {Array.from({ length: vuote }, (_, i) => <span key={`v${i}`} />)}
        {Array.from({ length: quanti }, (_, i) => {
          const g = `${mese}-${String(i + 1).padStart(2, '0')}`
          const libero = giorni.includes(g)
          return (
            <button key={g} type="button" disabled={!libero} aria-pressed={g === scelto} onClick={() => scegli(g)}
              aria-label={dataItaliana(g, { weekday: 'long', day: 'numeric', month: 'long' })}
              className={`mx-auto h-11 w-full max-w-[44px] rounded-campo transition ${g === scelto ? 'bg-blue-600 font-bold text-white' : libero ? 'font-bold hover:bg-schiuma' : `text-slate-400 opacity-40 ${g === oggi ? 'bg-bordo' : ''}`}`}>
              {i + 1}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Campo({ id, etichetta, errore, facoltativo, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-bold">
        {etichetta}{facoltativo && <span className="font-normal text-slate-500"> (facoltativo)</span>}
      </label>
      {children}
      {errore && <p id={`${id}-errore`} className="mt-1 text-sm text-stato-errore">{errore}</p>}
    </div>
  )
}

// Prenotazione della call: data e ora dal calendario del mese, poi i dati.
// piano: id del piano scelto nella pagina (facoltativo).
// consulenza: { intero, prezzo, quante, durata } al posto della call gratuita di 30 minuti: si scelgono "quante" call
// di "durata" ore (più call: tutte nella stessa settimana) e alla fine si paga.
// onConferma(dati): salva la prenotazione; finché non viene passata il modulo è solo dimostrativo e lo dice.
// Con la consulenza riceve dati.slot = [{ giorno, ora }] e porta al pagamento.
export default function PrenotaCall({ piano = '', onConferma, chiusi, avvisoOrari = '', viaEmail = false, consulenza = null, iniziali, diProva = false }) {
  const [passo, setPasso] = useState(1)
  const [mese, setMese] = useState('')
  const [giorno, setGiorno] = useState('')
  const [ora, setOra] = useState(null)
  const [presi, setPresi] = useState([]) // le call già scelte, quando sono più di una
  const [dati, setDati] = useState({ ...VUOTO, piano })
  const [errori, setErrori] = useState({})
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  const [link, setLink] = useState('')
  const [roma, setRoma] = useState(() => adessoRoma())
  const titolo = useRef(null)
  const primoGiro = useRef(true)

  // piano scelto con un pulsante della pagina
  useEffect(() => { setDati((d) => ({ ...d, piano })) }, [piano])
  // chi è già nell'app trova i suoi dati scritti
  const { nome: mioNome = '', email: miaEmail = '', squadra: miaSquadra = '' } = iniziali || {}
  useEffect(() => { setDati((d) => ({ ...d, nome: d.nome || mioNome, email: d.email || miaEmail, squadra: d.squadra || miaSquadra })) }, [mioNome, miaEmail, miaSquadra])
  // l'ora avanza anche se la pagina resta aperta: gli orari passati si spengono da soli
  useEffect(() => {
    const t = setInterval(() => setRoma(adessoRoma()), 60000)
    return () => clearInterval(t)
  }, [])
  // a ogni passo la tastiera e il lettore di schermo ripartono dal titolo
  useEffect(() => {
    if (primoGiro.current) { primoGiro.current = false; return }
    titolo.current?.focus({ preventScroll: true })
    titolo.current?.scrollIntoView({ block: 'nearest' })
  }, [passo])

  const quante = consulenza?.quante || 1
  const durata = consulenza?.durata || 0
  const ultima = Math.max(...Object.values(ORARI.fasce).flat())
  const inizio = (g, h) => Date.parse(g) + h * 36e5
  // più call: tutte entro 7 giorni l'una dall'altra, senza sovrapporsi
  const insieme = (g, h) => presi.every((p) => Math.abs(Date.parse(g) - Date.parse(p.giorno)) < 7 * GIORNO && inizio(g, h) !== inizio(p.giorno, p.ora))
  const tutti = giorniPrenotabili(roma)
  const giorni = presi.length ? tutti.filter((g) => presi.every((p) => Math.abs(Date.parse(g) - Date.parse(p.giorno)) < 7 * GIORNO)) : tutti
  const giornoScelto = giorni.includes(giorno) ? giorno : ''
  const meseVisto = mese || giorni[0].slice(0, 7)
  // chiusi: orari impegnati nel calendario ("AAAA-MM-GG|ora"). null = non ancora caricati, undefined = nessun calendario collegato
  const unOra = (g, h) => h <= ultima && oraLibera(g, h, roma) && chiusi !== null && !chiusi?.has(`${g}|${h}`)
  const libera = (g, h) => Array.from({ length: Math.max(durata, 1) }, (_, i) => h + i).every((x) => unOra(g, x)) && insieme(g, h)
  const oraScelta = giornoScelto && ora !== null && libera(giornoScelto, ora) ? ora : null
  const scelti = [...presi, ...(oraScelta === null || presi.length >= quante ? [] : [{ giorno: giornoScelto, ora: oraScelta }])]
    .sort((x, y) => inizio(x.giorno, x.ora) - inizio(y.giorno, y.ora))
  const completa = scelti.length === quante
  const testo = (p) => `${data(p.giorno)}, ${fascia(p.ora, durata)}`
  const quando = scelti.map(testo).join(' · ')

  function aggiungi() {
    setPresi([...presi, { giorno: giornoScelto, ora: oraScelta }])
    setOra(null)
  }

  function scrivi(e) {
    const { name, value } = e.target
    setDati((d) => ({ ...d, [name]: value }))
    setErrori((x) => ({ ...x, [name]: '' }))
  }

  async function conferma(e) {
    e.preventDefault()
    if (invio) return
    const nuovi = {}
    if (dati.nome.trim().length < 2) nuovi.nome = 'Scrivi il tuo nome.'
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(dati.email.trim())) nuovi.email = 'Scrivi un\'email valida, per esempio nome@squadra.it.'
    if (dati.squadra.trim().length < 2) nuovi.squadra = 'Scrivi il nome della squadra o della società.'
    setErrori(nuovi)
    const primo = Object.keys(nuovi)[0]
    if (primo) return document.getElementById(`call-${primo}`)?.focus()
    // l'orario è scaduto mentre si compilava
    if (!completa || (presi.length < quante && oraScelta === null)) return setPasso(1)

    setErrore('')
    setInvio(true)
    try {
      const risposta = await onConferma?.(consulenza ? { ...dati, slot: scelti } : { ...dati, giorno: giornoScelto, ora: oraScelta })
      if (viaEmail) setLink(risposta)
      if (!consulenza) setPasso(3) // con la consulenza si va al pagamento
    } catch (problema) {
      if (problema.message === 'occupato') {
        setOra(null)
        setPresi([])
        setPasso(1)
        setErrore('Quell\'orario è appena stato preso. Scegline un altro: i tuoi dati restano qui.')
      } else {
        setErrore(problema.message === 'troppe'
          ? 'Troppe richieste con questa email o da questo collegamento. Riprova tra un\'ora.'
          : 'Non riesco a salvare la prenotazione. Riprova tra poco: i tuoi dati restano qui.')
      }
    } finally {
      setInvio(false)
    }
  }

  function daCapo() {
    setDati({ ...VUOTO, piano })
    setGiorno('')
    setMese('')
    setOra(null)
    setPresi([])
    setPasso(1)
  }

  const attributi = (nome) => ({
    id: `call-${nome}`, name: nome, value: dati[nome], onChange: scrivi, className: CAMPO,
    'aria-invalid': !!errori[nome], 'aria-describedby': errori[nome] ? `call-${nome}-errore` : undefined,
  })

  return (
    <div className="min-w-0 rounded-barra bg-white p-5 shadow-card sm:p-8">
      <div className="mb-6 text-center">
        <img src={`${import.meta.env.BASE_URL}icons/icon-512.png`} alt="SwimLine4" width="512" height="512" className="mx-auto h-36 w-36 rounded-card" />
        <p className="mt-4 flex items-center justify-center gap-2 text-lg font-bold">
          <Icona nome="calendario" className="h-5 w-5" />{consulenza ? 'Consulenza con Antonio' : 'Call con Antonio'}
        </p>
        <p className="text-slate-500">SwimLine4 · {consulenza ? `${consulenza.intero}, ${consulenza.prezzo} €` : 'Durata: 30 minuti'}</p>
      </div>

      {passo === 1 && (
        <>
          <h3 ref={titolo} tabIndex={-1} className="mb-2 font-bold outline-none">{quante > 1 ? `Scegli la call ${Math.min(presi.length + 1, quante)} di ${quante}` : 'Seleziona una data'}</h3>
          {presi.length > 0 && (
            <ul className="mb-3 grid gap-2">
              {presi.map((p, i) => (
                <li key={`${p.giorno}|${p.ora}`} className="flex items-center justify-between gap-2 rounded-campo bg-schiuma py-1 pl-3 pr-1 font-bold">
                  <span>{testo(p)}</span>
                  <button type="button" aria-label={`Togli ${testo(p)}`} className={SECONDARIO} onClick={() => setPresi(presi.filter((_, x) => x !== i))}>Togli</button>
                </li>
              ))}
            </ul>
          )}
          <Calendario mese={meseVisto} cambiaMese={setMese} giorni={giorni} scelto={giornoScelto} oggi={new Date(roma).toISOString().slice(0, 10)}
            scegli={(g) => { setGiorno(g); setOra(null) }} />
          <p className="mt-2 text-sm text-slate-500">Ora italiana.</p>
          {(errore || avvisoOrari) && <p role="alert" className="mt-2 text-stato-errore">{errore || avvisoOrari}</p>}
          {giornoScelto && (
            <>
              <p className="mt-5 font-bold">Orari di {data(giornoScelto)}{durata > 1 && `: inizio delle ${durata} ore`}</p>
              {Object.entries(ORARI.fasce).map(([nome, ore]) => (
                <div key={nome} role="group" aria-label={nome} className="mt-2 grid grid-cols-4 gap-2">
                  {ore.map((h) => (
                    <button key={h} type="button" aria-pressed={h === oraScelta} disabled={!libera(giornoScelto, h)} onClick={() => setOra(h)}
                      className={`min-h-[48px] rounded-campo border font-bold transition disabled:text-slate-400 disabled:line-through disabled:opacity-60 ${h === oraScelta ? 'border-blue-600 bg-blue-600 text-white' : 'border-linea enabled:hover:border-blue-500'}`}>
                      {h}:00
                    </button>
                  ))}
                </div>
              ))}
            </>
          )}
          {(giornoScelto || completa) && (
            <div className="mt-5 text-right">
              {!completa || (presi.length === quante - 1 && oraScelta !== null) || quante === 1
                ? presi.length < quante - 1
                  ? <button type="button" onClick={aggiungi} disabled={oraScelta === null} className={PRIMARIO}>Aggiungi e scegli la prossima</button>
                  : <button type="button" onClick={() => { setErrore(''); setPasso(2) }} disabled={!completa} className={PRIMARIO}>Continua</button>
                : <button type="button" onClick={() => { setErrore(''); setPasso(2) }} className={PRIMARIO}>Continua</button>}
            </div>
          )}
        </>
      )}

      {passo === 2 && (
        <form onSubmit={conferma} noValidate>
          <h3 ref={titolo} tabIndex={-1} className="mb-1 font-display text-2xl font-bold outline-none">Con chi parlo?</h3>
          <p className="mb-5 font-bold">{quando}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo id="call-nome" etichetta="Nome e cognome" errore={errori.nome}>
              <input {...attributi('nome')} autoComplete="name" maxLength={80} />
            </Campo>
            <Campo id="call-squadra" etichetta="Squadra o società" errore={errori.squadra}>
              <input {...attributi('squadra')} autoComplete="organization" maxLength={120} />
            </Campo>
            <Campo id="call-email" etichetta="Email" errore={errori.email}>
              <input {...attributi('email')} type="email" autoComplete="email" maxLength={160} />
            </Campo>
            <Campo id="call-telefono" etichetta="Telefono" facoltativo>
              <input {...attributi('telefono')} type="tel" autoComplete="tel" maxLength={30} />
            </Campo>
            {!consulenza && <div className="sm:col-span-2">
              <Campo id="call-piano" etichetta="Piano che ti interessa" facoltativo>
                <select {...attributi('piano')}>
                  <option value="">Non lo so ancora</option>
                  {PIANI.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </select>
              </Campo>
            </div>}
          </div>
          {/* invisibile alle persone: se è piena è un robot */}
          <input type="text" name="sito" value={dati.sito || ''} onChange={scrivi} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] w-px h-px opacity-0" />
          <p className="mt-4 text-sm text-slate-500">Questi dati servono solo per organizzare la call e risponderti.</p>
          {consulenza && <p className="mt-2 text-sm font-semibold">{diProva ? 'Pagamento di prova: non si paga niente davvero. ' : ''}{quante > 1 ? 'Le call si prenotano' : 'La call si prenota'} quando il pagamento è confermato: intanto ti teniamo l'orario per 30 minuti.</p>}
          {errore && <p role="alert" className="mt-3 text-stato-errore">{errore}</p>}
          <div className="mt-5 flex items-center justify-between">
            <button type="button" onClick={() => setPasso(1)} className={SECONDARIO}>Indietro</button>
            <button type="submit" disabled={invio} className={PRIMARIO}>{consulenza ? (invio ? 'Ti porto al pagamento…' : `Paga ${consulenza.prezzo} €`) : viaEmail ? 'Scrivi l\'email' : invio ? 'Prenoto…' : 'Prenota la call'}</button>
          </div>
        </form>
      )}

      {passo === 3 && (
        <div role="status">
          <h3 ref={titolo} tabIndex={-1} className="mb-2 font-display text-3xl font-bold outline-none">
            {viaEmail ? 'Manca solo l\'invio' : onConferma ? 'Call prenotata' : 'Ecco cosa vedrà il coach'}
          </h3>
          <p className="text-lg">{viaEmail ? 'Orario richiesto:' : 'Ci sentiamo'} <b>{quando}</b>.</p>
          <p className="mt-3 text-slate-500">
            {viaEmail
              ? 'Premi Invia nell\'email che si è aperta. Ti rispondo io per confermare l\'orario.'
              : onConferma
              ? 'L\'orario è segnato. Ti scrivo io con il link per collegarti.'
              : 'Questa è una prova: nessuna call è stata prenotata e i dati non sono stati inviati.'}
          </p>
          {viaEmail && <a href={link} className={`${SECONDARIO} mr-2 mt-6 inline-flex items-center`}>Riapri l'email</a>}
          <button type="button" onClick={daCapo} className={`${PRIMARIO} mt-6`}>{onConferma && !viaEmail ? 'Prenota un\'altra call' : 'Riprova da capo'}</button>
        </div>
      )}
    </div>
  )
}
