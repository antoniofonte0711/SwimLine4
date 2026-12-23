import { useEffect, useRef, useState } from 'react'
import { adessoRoma, BOZZA, dataItaliana, giorniPrenotabili, ORARI, oraLibera, PIANI } from '../lib/presentazione'

const PER_CHI = [
  ['Una squadra', 'Alleno un gruppo e voglio usarla con loro.'],
  ['Una società', 'Abbiamo più squadre da mettere insieme.'],
  ['Voglio capire', 'Prima vorrei vedere come funziona.'],
]
const PASSI = ['Per chi', 'Giorno e ora', 'I tuoi dati']
const VUOTO = { nome: '', email: '', telefono: '', squadra: '', piano: '' }
const CAMPO = 'w-full min-h-[48px] rounded-campo border border-linea bg-white px-3.5 py-2.5 text-base text-abisso focus:outline-none focus:ring-2 focus:ring-blue-500 aria-[invalid=true]:border-stato-errore'
const PRIMARIO = 'min-h-[48px] rounded-2xl bg-blue-600 px-6 font-display font-extrabold text-white transition hover:bg-blue-700 active:scale-[0.98] disabled:opacity-40 disabled:hover:bg-blue-600'
const SECONDARIO = 'min-h-[48px] rounded-2xl px-4 font-bold text-blue-600 transition hover:bg-schiuma'

const fascia = (h) => `${h}:00 – ${h}:30`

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

// Prenotazione della call in 3 passi, sul modello della pagina "Prenota una call" di FONTE.
// piano: id del piano scelto nella pagina (facoltativo).
// onConferma(dati): salva la prenotazione; finché non viene passata il modulo è solo dimostrativo e lo dice.
export default function PrenotaCall({ piano = '', onConferma }) {
  const [passo, setPasso] = useState(1)
  const [perChi, setPerChi] = useState('')
  const [giorno, setGiorno] = useState('')
  const [ora, setOra] = useState(null)
  const [dati, setDati] = useState({ ...VUOTO, piano })
  const [errori, setErrori] = useState({})
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  const [roma, setRoma] = useState(() => adessoRoma())
  const titolo = useRef(null)
  const primoGiro = useRef(true)

  // piano scelto con un pulsante della pagina
  useEffect(() => { setDati((d) => ({ ...d, piano })) }, [piano])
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

  const giorni = giorniPrenotabili(roma)
  const giornoScelto = giorni.includes(giorno) ? giorno : giorni[0]
  const oraScelta = ora !== null && oraLibera(giornoScelto, ora, roma) ? ora : null
  const quando = `${dataItaliana(giornoScelto, { weekday: 'long', day: 'numeric', month: 'long' })}, ${oraScelta === null ? '' : fascia(oraScelta)}`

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
    if (oraScelta === null) return setPasso(2)

    setErrore('')
    setInvio(true)
    try {
      await onConferma?.({ ...dati, perChi, giorno: giornoScelto, ora: oraScelta })
      setPasso(4)
    } catch {
      setErrore('Non riesco a salvare la prenotazione. Riprova tra poco: i tuoi dati restano qui.')
    } finally {
      setInvio(false)
    }
  }

  function daCapo() {
    setDati({ ...VUOTO, piano })
    setPerChi('')
    setOra(null)
    setPasso(1)
  }

  const attributi = (nome) => ({
    id: `call-${nome}`, name: nome, value: dati[nome], onChange: scrivi, className: CAMPO,
    'aria-invalid': !!errori[nome], 'aria-describedby': errori[nome] ? `call-${nome}-errore` : undefined,
  })

  return (
    <div className="min-w-0 rounded-barra bg-white p-5 shadow-flottante sm:p-8">
      {passo < 4 && (
        <ol className="mb-6 grid grid-cols-3 gap-2" aria-label="Passi della prenotazione">
          {PASSI.map((nome, i) => (
            <li key={nome} aria-current={passo === i + 1 ? 'step' : undefined}
              className={`border-t-4 pt-2 text-sm font-bold ${i < passo ? 'border-blue-600 text-abisso' : 'border-linea text-slate-500'}`}>
              {nome}
            </li>
          ))}
        </ol>
      )}

      {passo === 1 && (
        <>
          <h3 ref={titolo} tabIndex={-1} className="mb-4 font-display text-2xl font-bold outline-none">Per chi ti serve?</h3>
          <div className="grid gap-3">
            {PER_CHI.map(([nome, cosa]) => (
              <button key={nome} type="button" aria-pressed={perChi === nome} onClick={() => { setPerChi(nome); setPasso(2) }}
                className={`cliccabile rounded-2xl border px-4 py-4 text-left ${perChi === nome ? 'border-blue-600 bg-schiuma' : 'border-linea'}`}>
                <span className="block text-lg font-bold">{nome}</span>
                <span className="block text-slate-500">{cosa}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {passo === 2 && (
        <>
          <h3 ref={titolo} tabIndex={-1} className="mb-1 font-display text-2xl font-bold outline-none">Quando ti va bene?</h3>
          <p className="mb-4 text-slate-500">30 minuti, ora italiana.{BOZZA && ' Giorni e orari di esempio.'}</p>
          <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-3 pt-1" role="group" aria-label="Giorno">
            {giorni.map((g) => (
              <button key={g} type="button" aria-pressed={g === giornoScelto} onClick={() => { setGiorno(g); setOra(null) }}
                aria-label={dataItaliana(g, { weekday: 'long', day: 'numeric', month: 'long' })}
                className={`w-[64px] shrink-0 snap-start rounded-2xl border py-2.5 text-center transition ${g === giornoScelto ? 'border-blue-600 bg-blue-600 text-white' : 'border-linea hover:border-blue-500'}`}>
                <span className="block text-sm">{dataItaliana(g, { weekday: 'short' })}</span>
                <span className="block text-xl font-bold">{dataItaliana(g, { day: 'numeric' })}</span>
                <span className="block text-sm">{dataItaliana(g, { month: 'short' })}</span>
              </button>
            ))}
          </div>
          {Object.entries(ORARI.fasce).map(([nome, ore]) => (
            <div key={nome} role="group" aria-label={nome} className="mt-3">
              <p className="mb-2 text-sm font-bold">{nome}</p>
              <div className="grid grid-cols-4 gap-2">
                {ore.map((h) => (
                  <button key={h} type="button" aria-pressed={h === oraScelta} disabled={!oraLibera(giornoScelto, h, roma)} onClick={() => setOra(h)}
                    className={`min-h-[48px] rounded-campo border font-bold transition disabled:text-slate-400 disabled:line-through disabled:opacity-60 ${h === oraScelta ? 'border-blue-600 bg-blue-600 text-white' : 'border-linea enabled:hover:border-blue-500'}`}>
                    {h}:00
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="mt-6 flex items-center justify-between">
            <button type="button" onClick={() => setPasso(1)} className={SECONDARIO}>Indietro</button>
            <button type="button" onClick={() => setPasso(3)} disabled={oraScelta === null} className={PRIMARIO}>Continua</button>
          </div>
        </>
      )}

      {passo === 3 && (
        <form onSubmit={conferma} noValidate>
          <h3 ref={titolo} tabIndex={-1} className="mb-1 font-display text-2xl font-bold outline-none">Con chi parlo?</h3>
          <p className="mb-5 text-slate-500">{perChi} · <span className="font-bold text-abisso">{quando}</span></p>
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
            <div className="sm:col-span-2">
              <Campo id="call-piano" etichetta="Piano che ti interessa" facoltativo>
                <select {...attributi('piano')}>
                  <option value="">Non lo so ancora</option>
                  {PIANI.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </select>
              </Campo>
            </div>
          </div>
          <p className="mt-4 text-sm text-slate-500">Questi dati servono solo per organizzare la call e risponderti.</p>
          {errore && <p role="alert" className="mt-3 text-stato-errore">{errore}</p>}
          <div className="mt-5 flex items-center justify-between">
            <button type="button" onClick={() => setPasso(2)} className={SECONDARIO}>Indietro</button>
            <button type="submit" disabled={invio} className={PRIMARIO}>{invio ? 'Prenoto…' : 'Prenota la call'}</button>
          </div>
        </form>
      )}

      {passo === 4 && (
        <div role="status">
          <h3 ref={titolo} tabIndex={-1} className="mb-2 font-display text-3xl font-bold outline-none">
            {onConferma ? 'Call prenotata' : 'Ecco cosa vedrà il coach'}
          </h3>
          <p className="text-lg">Ci sentiamo <b>{quando}</b>.</p>
          <p className="mt-3 text-slate-500">
            {onConferma
              ? 'Ti arriva un\'email con il link per collegarti.'
              : 'Questa è una prova: nessuna call è stata prenotata e i dati non sono stati inviati.'}
          </p>
          <button type="button" onClick={daCapo} className={`${PRIMARIO} mt-6`}>{onConferma ? 'Prenota un\'altra call' : 'Riprova da capo'}</button>
        </div>
      )}
    </div>
  )
}
