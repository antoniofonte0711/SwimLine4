import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import AppShell from '../components/AppShell'
import ConEmoji from '../components/ConEmoji'
import ImpostaCorsie from '../components/cronometro/ImpostaCorsie'
import InVasca from '../components/cronometro/InVasca'
import OrdinePartenza from '../components/cronometro/OrdinePartenza'
import { SenzaSquadra } from '../components/PianoCard'
import SelettoreData from '../components/SelettoreData'
import {
  aggiornaOrdine, annulla, blocchiDa, corsiaLibera, toccaLibero, conRipartenza, corsiaFinita, esce, ferma, iniziata, inSospeso, inviaTempi, leggiCorsie, leggiSessione,
  nuovaCorsia, passiDiBlocco, pulisciSessioni, quantiInSospeso, rientra, ritarda, salta, scriviCorsie, scriviSessione, scriviTempo,
  segnaSalvati, sessioneIniziata, titoloBlocco, tocca, via,
} from '../lib/cronometro'
import { erroreDiRete, useOnline } from '../lib/codaOffline'
import { dataLocale } from '../lib/lavori'
import { aScelta, ripartenzeDiRiga, useMiaSquadra } from '../lib/pianoSquadra'
import { nomeCorto, ordinaPersone } from '../lib/persone'
import { normalizzaRipartenza, ripartenzaValida, ripartenzeInBreve } from '../lib/tempo'

const CAMPO = 'w-full min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white'
const OGNI = 7000 // ogni quanto si guarda se c'è qualcosa da mandare
const CORSIE_VUOTE = { distacco: 10, corsie: [[], []] }
const ripDi = (b) => ripartenzeInBreve((b.serie ? b.righe.map((x) => x.riga) : [b.riga]).flatMap(ripartenzeDiRiga))

// Coach: il cronometro. Sceglie il lavoro del giorno e poi:
// libero = mette in ordine gli atleti, un tocco li fa partire e uno li ferma; ripartenze = corsie, VIA e un tocco all'arrivo.
export default function Cronometro() {
  const [params] = useSearchParams()
  const [giorno, setGiorno] = useState(params.get('data') || dataLocale())
  const { squadra, pronto } = useMiaSquadra()
  return (
    <AppShell titolo="Cronometro" attiva="funzioni" indietro="/dashboard">
      {!pronto ? <p className="text-center text-slate-500 py-8">Carico…</p>
        : !squadra ? <SenzaSquadra />
        : <Giornata key={squadra.id + giorno} squadraId={squadra.id} giorno={giorno} onGiorno={setGiorno} />}
    </AppShell>
  )
}

function Giornata({ squadraId, giorno, onGiorno }) {
  const [sess, setSess] = useState(null)
  const attuale = useRef(null) // l'ultima versione, anche per chi parte da un timer
  const [caricato, setCaricato] = useState(false)
  const [errore, setErrore] = useState('')
  const [pianoNuovo, setPianoNuovo] = useState(null) // il coach ha cambiato l'allenamento a cronometro già partito
  const [corsie, setCorsie] = useState(() => leggiCorsie(squadraId) || CORSIE_VUOTE)
  const [blocco, setBlocco] = useState(0)
  const [aperto, setAperto] = useState(false)
  const [storia, setStoria] = useState([]) // corsie com'erano prima di ogni tocco, per "Annulla"
  const [invio, setInvio] = useState({ inCorso: false, errore: '', rete: false })
  const [copiaOk, setCopiaOk] = useState(true)
  const inviando = useRef(false)
  const online = useOnline()

  const aggiorna = useCallback((f) => {
    const n = f(attuale.current)
    if (!n || n === attuale.current) return
    attuale.current = n
    setSess(n)
    if (sessioneIniziata(n)) setCopiaOk(scriviSessione(n))
  }, [])

  useEffect(() => {
    let attivo = true
    async function carica() {
      const salvata = leggiSessione(squadraId, giorno)
      const [p, a, pr] = await Promise.all([
        supabase.from('allenamenti_squadra').select('*').eq('squadra_id', squadraId).eq('data', giorno).maybeSingle(),
        supabase.from('profiles').select('id, nome, cognome, proprio_stile').in('role', ['atleta', 'admin']).eq('squadra_id', squadraId).is('eliminato_il', null),
        supabase.from('presenze').select('atleta_id, stato').eq('data', giorno),
      ])
      if (!attivo) return
      setCaricato(true)
      pulisciSessioni({ tranne: giorno })
      if (p.error || a.error) {
        // senza rete si continua con quello che c'è sul telefono
        if (salvata) aggiorna(() => salvata)
        else setErrore('Non riesco a caricare l\'allenamento: controlla la connessione e riapri la pagina.')
        return
      }
      const piano = p.data ? { id: p.data.id, titolo: p.data.titolo, righe: p.data.righe || [] } : null
      const stato = Object.fromEntries((pr.data || []).map((x) => [x.atleta_id, x.stato]))
      const tutti = ordinaPersone(a.data)
      // con le presenze segnate si vedono solo i presenti, come nella pagina Risultati
      const segnate = tutti.some((x) => stato[x.id])
      const atleti = tutti.map((x) => ({ ...x, presente: !segnate || stato[x.id] === 'presente' }))
      if (sessioneIniziata(salvata)) {
        const cambiato = piano?.righe.length && JSON.stringify(piano.righe) !== JSON.stringify(salvata.piano.righe)
        if (cambiato) setPianoNuovo(piano)
        aggiorna(() => ({ ...salvata, atleti }))
      } else aggiorna(() => ({ squadraId, giorno, piano, atleti, blocchi: {} }))
    }
    carica()
    return () => { attivo = false }
  }, [squadraId, giorno, aggiorna])

  // ---------- salvataggio ----------
  const salva = useCallback(async (soloFiniti) => {
    if (inviando.current || !Object.keys(inSospeso(attuale.current, soloFiniti)).length) return true
    inviando.current = true
    setInvio((i) => ({ ...i, inCorso: true }))
    let e
    try {
      e = await inviaTempi(supabase, attuale.current, (id, nuovi) => aggiorna((s) => segnaSalvati(s, id, nuovi)), soloFiniti)
    } catch (err) { e = err }
    inviando.current = false
    setInvio({ inCorso: false, errore: e ? e.message || 'errore' : '', rete: !!e && erroreDiRete(e) })
    return !e
  }, [aggiorna])
  // da solo: chi ha finito il lavoro viene salvato entro pochi secondi; se manca la rete si riprova finché torna
  useEffect(() => {
    const t = setInterval(() => { if (navigator.onLine) salva(true) }, OGNI)
    return () => clearInterval(t)
  }, [salva])
  // tempi rimasti da una volta prima (app chiusa, rete caduta): partono appena c'è rete
  useEffect(() => { if (online && caricato) salva(!!aperto) }, [online, caricato]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- corsie del lavoro scelto ----------
  const blocchi = useMemo(() => blocchiDa(sess?.piano), [sess?.piano])
  const b = blocchi[blocco]
  const datiBlocco = sess?.blocchi[blocco] || {}
  const cambiaBlocco = (f) => aggiorna((s) => ({ ...s, blocchi: { ...s.blocchi, [blocco]: f(s.blocchi[blocco] || { corsie: {} }) } }))
  const presenti = useMemo(() => (sess?.atleti || []).filter((a) => a.presente), [sess?.atleti])
  const nomi = useMemo(() => Object.fromEntries((sess?.atleti || []).map((a) => [a.id, nomeCorto(a, sess.atleti)])), [sess?.atleti])
  const idPresenti = new Set(presenti.map((a) => a.id))
  const ordini = Object.fromEntries(corsie.corsie.map((c, i) => [i + 1, c.filter((id) => idPresenti.has(id))]).filter(([, c]) => c.length))
  const rip = datiBlocco.rip || {}
  // le corsie già partite vengono dalla sessione, le altre si preparano da come sono messi gli atleti adesso
  const libero = corsie.modo !== 'ripartenze'
  // libero: tutti i presenti, nell'ordine scelto l'ultima volta (i nuovi in fondo), meno quelli tolti
  const tolti = (corsie.fuori || []).filter((id) => idPresenti.has(id))
  const inFila = [...new Set([...(corsie.ordine || []), ...presenti.map((a) => a.id)])].filter((id) => idPresenti.has(id) && !tolti.includes(id))
  const inAcqua = {}
  if (libero) {
    if (b && inFila.length) inAcqua.libero = corsiaLibera(passiDiBlocco(b), inFila, datiBlocco.corsie?.libero)
  } else {
    Object.entries(datiBlocco.corsie || {}).forEach(([n, c]) => { if (!c.libero && iniziata(c)) inAcqua[n] = c })
    if (b) Object.entries(ordini).forEach(([n, ordine]) => { inAcqua[n] ||= nuovaCorsia(conRipartenza(passiDiBlocco(b), rip[n]), ordine, corsie.distacco) })
  }

  function cambiaCorsie(dati) {
    setCorsie(dati)
    scriviCorsie(squadraId, dati)
    const ora = Date.now()
    // a lavoro iniziato: chi arriva si aggiunge in fondo, chi va via tiene i suoi tempi
    aggiorna((s) => {
      const d = s.blocchi[blocco]
      if (!d) return s
      const nuove = Object.fromEntries(Object.entries(d.corsie).map(([n, c]) => [n, !c.libero && iniziata(c) && !corsiaFinita(c)
        ? aggiornaOrdine(c, (dati.corsie[n - 1] || []).filter((id) => idPresenti.has(id)), ora) : c]))
      return { ...s, blocchi: { ...s.blocchi, [blocco]: { ...d, corsie: nuove } } }
    })
    setStoria([]) // un "Annulla" rimetterebbe le corsie di prima
  }

  // cambia una o più corsie, ricordando com'erano
  const conCorsie = (numeri, f, ricorda = true) => {
    const s = attuale.current
    const prima = {}
    const dopo = {}
    numeri.forEach((n) => {
      const c = s.blocchi[blocco]?.corsie?.[n]
      const partenza = c && iniziata(c) ? (c.libero ? inAcqua[n] : c) : inAcqua[n]
      const nuova = f(partenza)
      if (nuova !== partenza) { prima[n] = c || null; dopo[n] = nuova }
    })
    if (!Object.keys(dopo).length) return
    if (ricorda) setStoria((l) => [...l.slice(-19), { blocco, prima }])
    cambiaBlocco((d) => ({ ...d, corsie: { ...d.corsie, ...dopo } }))
  }
  function annullaUltimo() {
    const u = storia[storia.length - 1]
    if (!u) return
    setStoria(storia.slice(0, -1))
    setBlocco(u.blocco)
    aggiorna((s) => {
      const d = s.blocchi[u.blocco]
      const nuove = { ...d.corsie }
      Object.entries(u.prima).forEach(([n, c]) => { if (c) nuove[n] = annulla(c, d.corsie[n]); else delete nuove[n] })
      return { ...s, blocchi: { ...s.blocchi, [u.blocco]: { ...d, corsie: nuove } } }
    })
  }
  const AZIONI = {
    tempo: (c, id, k, t) => scriviTempo(c, id, k, t),
    salta: (c, id) => salta(c, id), esce: (c, id) => esce(c, id), rientra: (c, id) => rientra(c, id, Date.now()),
  }

  async function usaPianoNuovo() {
    // i tempi già presi si mandano prima: con l'allenamento nuovo non si saprebbe più di che lavoro sono
    if (!(await salva(false))) return
    aggiorna((s) => ({ ...s, piano: pianoNuovo, blocchi: {} }))
    pulisciSessioni({})
    setPianoNuovo(null)
    setStoria([])
    setBlocco(0)
  }

  const quanti = quantiInSospeso(sess)
  const qualcunoSalvato = Object.values(sess?.blocchi || {}).some((x) => Object.values(x.corsie || {}).some((c) => Object.values(c.atleti).some((a) => Object.values(a.salvati).some(Boolean))))
  const testoInvio = invio.inCorso ? 'Salvo i tempi…'
    : !copiaOk ? 'Il telefono non riesce a tenere una copia dei tempi: non chiudere la pagina prima di aver salvato.'
      : invio.errore && quanti ? (invio.rete ? 'Senza rete: i tempi restano sul telefono e partono appena torna.' : `Non sono riuscito a salvare: ${invio.errore}`)
        : quanti ? (libero ? 'I tempi si salvano quando chiudi il cronometro, o quando un atleta finisce.' : 'I tempi si salvano da soli quando un atleta finisce il lavoro.')
          : qualcunoSalvato ? 'Tutti i tempi presi sono salvati.' : corsie.modo === 'ripartenze' ? 'Dai il via, poi tocca ogni atleta quando arriva.' : 'Tocca un atleta per farlo partire, ritoccalo quando arriva.'
  const erroreInvio = !copiaOk || (!!invio.errore && quanti > 0)

  return (
    <>
      <div className="bg-white rounded-3xl p-4 mb-3 shadow-card">
        <SelettoreData etichetta="Data dell'allenamento" valore={giorno} onChange={onGiorno} />
        {blocchi.length > 0 && (
          <>
            <label htmlFor="lavoro" className="block text-xs text-slate-500 mt-3 mb-1"><ConEmoji>Lavoro da cronometrare</ConEmoji></label>
            <select id="lavoro" value={blocco} onChange={(e) => setBlocco(Number(e.target.value))} className={CAMPO}>
              {blocchi.map((x, i) => <option key={i} value={i}>{i + 1}. {titoloBlocco(x)}{ripDi(x) && ` · rip ${ripDi(x)}`}</option>)}
            </select>
          </>
        )}
      </div>

      {!caricato && <p className="text-center text-slate-500 py-8">Carico…</p>}
      {errore && <p role="alert" className="text-sm font-semibold text-red-600 bg-red-50 rounded-2xl px-4 py-3 mb-3">{errore}</p>}
      {caricato && !errore && sess && !blocchi.length && (
        <div className="text-sm text-slate-500 bg-white rounded-3xl p-6 text-center shadow-card">
          <p className="mb-3">Nessun allenamento scritto in questo giorno: il cronometro salva i tempi sotto i lavori dell'allenamento.</p>
          <Link to="/dashboard" className="cliccabile inline-flex items-center min-h-[48px] rounded-2xl px-5 bg-blue-600 text-white font-bold">Scrivi l'allenamento</Link>
        </div>
      )}
      {pianoNuovo && (
        <div className="bg-amber-100 text-amber-700 rounded-2xl px-4 py-3 mb-3 text-sm font-semibold">
          <p>L'allenamento è stato cambiato dopo che il cronometro era partito.</p>
          <button type="button" onClick={usaPianoNuovo} className="cliccabile min-h-[44px] font-bold underline">Salva i tempi presi e usa quello nuovo</button>
        </div>
      )}

      {b && (
        <>
          <div className="grid grid-cols-2 gap-2 mb-3" role="group" aria-label="Tipo di cronometro">
            {[['libero', 'Per atleta', 'Un tocco parte, uno arriva'], ['ripartenze', 'Con ripartenze', 'Corsie, VIA e arrivi']].map(([k, nome, sotto]) => (
              <button key={k} type="button" aria-pressed={libero === (k === 'libero')} onClick={() => cambiaCorsie({ ...corsie, modo: k })}
                className={`cliccabile min-h-[60px] rounded-2xl px-3 py-2 text-left ${libero === (k === 'libero') ? 'bg-blue-600 text-white' : 'bg-white text-abisso shadow-card'}`}>
                <span className="block font-bold text-[15px]">{nome}</span>
                <span className="block text-xs">{sotto}</span>
              </button>
            ))}
          </div>
          {libero
            ? <OrdinePartenza ordine={inFila} fuori={tolti} atleti={presenti} onCambia={(x) => cambiaCorsie({ ...corsie, ...x })} />
            : <ImpostaCorsie dati={corsie} atleti={presenti} onCambia={cambiaCorsie} />}
          {!libero && Object.keys(ordini).length > 0 && (
            <section className="bg-white rounded-3xl p-4 mb-3 shadow-card" aria-label="Ripartenze">
              <h2 className="font-display text-lg font-extrabold">Ripartenze</h2>
              <p className="text-sm text-slate-500 mb-3">
                {ripDi(b) ? `Dal lavoro: ${ripDi(b)}. Scrivi un tempo solo per le corsie che ripartono diversamente.`
                  : 'Il lavoro non ha una ripartenza: scrivila qui, oppure lascia vuoto e dai il via a ogni ripetizione.'}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {Object.keys(ordini).map((n) => (
                  <Ripartenza key={blocco + n} n={n} valore={rip[n] || ''} ferma={iniziata(datiBlocco.corsie?.[n])}
                    onChange={(v) => cambiaBlocco((d) => ({ ...d, rip: { ...d.rip, [n]: v } }))} />
                ))}
              </div>
            </section>
          )}
          <button type="button" onClick={() => setAperto(true)} disabled={!Object.keys(inAcqua).length}
            className="cliccabile w-full min-h-[60px] mb-2 rounded-2xl bg-blue-600 text-white font-display text-xl font-extrabold disabled:opacity-50">
            {Object.values(inAcqua).some((c) => iniziata(c) && !corsiaFinita(c)) ? 'Torna al cronometro' : libero ? 'OK, vai al cronometro' : 'Apri il cronometro'}
          </button>
          {!Object.keys(inAcqua).length && <p className="text-sm text-slate-500 text-center">{libero ? 'Non c\'è nessun atleta da cronometrare.' : 'Prima metti almeno un atleta in una corsia.'}</p>}
          {sessioneIniziata(sess) && <p role="status" className={`text-sm font-semibold text-center py-2 ${erroreInvio ? 'text-red-600' : 'text-slate-600'}`}>{testoInvio}</p>}
          {quanti > 0 && <button type="button" onClick={() => salva(false)} disabled={invio.inCorso} className="cliccabile w-full min-h-[48px] rounded-2xl bg-schiuma text-blue-600 font-bold">Salva adesso</button>}
          {sessioneIniziata(sess) && <Link to={`/risultati?data=${giorno}&squadra=1`} className="cliccabile flex items-center justify-center min-h-[48px] text-sm font-bold text-blue-600">Vedi i tempi della squadra</Link>}
        </>
      )}

      {aperto && b && (
        <InVasca titolo={titoloBlocco(b)} blocchi={blocchi.map(titoloBlocco)} blocco={blocco} onBlocco={setBlocco} corsie={inAcqua} nomi={nomi}
          aScelta={(b.serie ? b.righe.map((x) => x.riga) : [b.riga]).some(aScelta)}
          stile={datiBlocco.stile || 'Stile libero'} onStile={(s) => cambiaBlocco((d) => ({ ...d, stile: s }))}
          stileDi={(n, id) => inAcqua[n]?.atleti[id]?.stile || datiBlocco.stile || 'Stile libero'}
          onStileDi={(n, id, s) => conCorsie([n], (c) => ({ ...c, atleti: { ...c.atleti, [id]: { ...c.atleti[id], stile: s } } }), false)}
          onVia={(numeri) => { const ora = Date.now(); conCorsie(numeri, (c) => via(c, ora)) }}
          onTocca={(n, id, t) => conCorsie([n], (c) => (c.libero ? toccaLibero : tocca)(c, id, t))}
          onRitarda={(n, s) => conCorsie([n], (c) => ritarda(c, s, Date.now()))}
          onFerma={(n) => conCorsie([n], (c) => ferma(c, Date.now()))}
          onAzione={(n, cosa, ...resto) => conCorsie([n], (c) => AZIONI[cosa](c, ...resto), cosa !== 'tempo')}
          onAnnulla={annullaUltimo} annullabile={storia.length > 0}
          salvataggio={{ testo: testoInvio, errore: erroreInvio, quanti, inCorso: invio.inCorso }} onSalva={() => salva(false)}
          // libero: non tutti fanno tutte le ripetizioni, quindi uscendo si mandano i tempi presi
          onChiudi={() => { setAperto(false); if (libero) salva(false) }} />
      )}
    </>
  )
}

function Ripartenza({ n, valore, ferma: bloccata, onChange }) {
  const [testo, setTesto] = useState(valore)
  const n2 = normalizzaRipartenza(testo)
  const giusta = ripartenzaValida(n2)
  return (
    <div>
      <label htmlFor={`rip-${n}`} className="block text-xs text-slate-500 mb-1">Corsia {n}</label>
      <input id={`rip-${n}`} value={testo} disabled={bloccata} inputMode="decimal" autoComplete="off" placeholder={'Es. 1\'30"'}
        onChange={(e) => { setTesto(e.target.value); const v = normalizzaRipartenza(e.target.value); if (ripartenzaValida(v)) onChange(v) }}
        onBlur={() => { if (giusta) setTesto(n2) }} className={`${CAMPO} disabled:opacity-60`} />
      {!giusta && <p className="text-xs text-red-600 mt-1">Scrivi 1'30" oppure 130.</p>}
      {bloccata && <p className="text-xs text-slate-500 mt-1">Già partita</p>}
    </div>
  )
}
