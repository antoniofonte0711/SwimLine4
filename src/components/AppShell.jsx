import { useCallback, useState } from 'react'
import { useCarosello, STILE_PISTA } from '../lib/useCarosello'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarioFoglio } from './SelettoreData'
import Quadratini, { useEtichette } from './Quadratini'
import Icona from './Icona'
import GuidaPagina from './GuidaPagina'
import Calcolatrice, { IconaCalcolatrice } from './Calcolatrice'
import OrologioVasca, { IconaOrologio } from './OrologioVasca'
import { useNonLette } from '../lib/notificheApp'
import { useAuth } from '../context/AuthContext'
import { dataLocale } from '../lib/lavori'
import { nomeRuolo } from '../lib/permessi'
import { percorsoAttivo, useRegole } from '../lib/regole'
import { useTipiLavoro } from '../lib/useTipiLavoro'
import { useInvioAutomatico } from '../lib/codaOffline'
import { supabase } from '../lib/supabaseClient'
import { Marchio, Scritta } from './Logo'
import AddobbiNatale, { useNatale } from './AddobbiNatale'

const VOCI = [
  ['home', '/dashboard', 'onde', 'Oggi'],
  ['riepilogo', '/riepilogo', 'grafico', 'Riepilogo'],
  ['funzioni', '/funzioni', 'griglia', 'Funzioni'],
  ['profilo', '/profilo', 'persona', 'Profilo'],
]
// Il coach ha in basso le tre cose di ogni giorno; il resto sta in Altro
const VOCI_COACH = [
  ['calendario', '/calendario', 'calendario', 'Calendario'],
  ['home', '/dashboard', 'onde', 'Oggi'],
  ['presenze', '/presenze', 'spunta', 'Presenze'],
  ['atleti', '/squadra', 'gruppo', 'Atleti'],
  ['funzioni', '/funzioni', 'griglia', 'Altro'],
  ['profilo', '/profilo', 'persona', 'Profilo'],
]
// L'atleta: oggi, come sta andando, le gare; il resto in Altro
const VOCI_ATLETA = [
  ['home', '/dashboard', 'onde', 'Oggi'],
  ['tempi', '/progressi', 'grafico', 'I miei tempi'],
  ['gare', '/gare', 'coppa', 'Gare'],
  ['funzioni', '/funzioni', 'griglia', 'Altro'],
  ['profilo', '/profilo', 'persona', 'Profilo'],
]
// Il genitore: la giornata e la settimana del figlio, le gare; il resto in Altro
const VOCI_GENITORE = [
  ['home', '/dashboard', 'onde', 'Oggi'],
  ['riepilogo', '/riepilogo', 'grafico', 'Presenze'],
  ['gare', '/gare', 'coppa', 'Gare'],
  ['funzioni', '/funzioni', 'griglia', 'Altro'],
  ['profilo', '/profilo', 'persona', 'Profilo'],
]
const SIGLE = ['DOM', 'LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB']

// Struttura comune di tutte le schermate (layout Limpida): testata chiara, striscia dei giorni e menu in basso.
// attiva: 'home' | 'calendario' (coach) | 'riepilogo' | 'funzioni' | 'profilo' (coach anche 'presenze' | 'atleti'; atleta 'tempi' | 'gare')
// indietro: percorso di riserva del tasto "Indietro" (facoltativo)
// giorno + onGiorno: se presenti, mostrano la striscia dei giorni
// squadraEtichette: id squadra (solo coach): nella striscia e nel mese compaiono categoria e "Gara"
// voti: { '2026-10-08': 5.8 } difficoltà dei giorni, disegnata come barretta sotto ogni giorno (facoltativo)
export default function AppShell({ titolo, attiva, indietro, giorno, onGiorno, voti = {}, squadraEtichette, children }) {
  const { profile, ruolo, staVedendoCome, cambiaVista, squadraGestita } = useAuth()
  useTipiLavoro() // carica subito i lavori della squadra (colori e difficoltà in tutta l'app)
  // non quando l'admin guarda l'app come un altro: la coda sul telefono è di chi l'ha scritta
  useInvioAutomatico(supabase, staVedendoCome ? null : profile?.id)
  const coach = ruolo === 'coach'
  const atleta = ruolo === 'atleta'
  const genitore = ruolo === 'genitore'
  const { puo, vede } = useRegole()
  const voci = (coach ? VOCI_COACH : atleta ? VOCI_ATLETA : genitore ? VOCI_GENITORE : VOCI)
    .filter(([, percorso]) => percorsoAttivo(percorso, ruolo, puo))
  const iniziale = (profile?.nome || 'A').charAt(0).toUpperCase()
  const [calAperto, setCalAperto] = useState(false)
  const [guidaAperta, setGuidaAperta] = useState(false)
  const chiudiGuida = useCallback(() => setGuidaAperta(false), [])
  const [calcAperta, setCalcAperta] = useState(false)
  const chiudiCalc = useCallback(() => setCalcAperta(false), [])
  const [orologioAperto, setOrologioAperto] = useState(false)
  const chiudiOrologio = useCallback(() => setOrologioAperto(false), [])
  const nonLette = useNonLette()
  const natale = useNatale()
  const navigate = useNavigate()
  // "Indietro" torna alla pagina precedente dell'app; se si è entrati da un link diretto
  // (nessuna pagina precedente) va al percorso indicato
  const tornaIndietro = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(indietro))
  // La striscia mostra la settimana (lunedì-domenica) del giorno scelto: con le frecce si passa alla settimana
  // precedente/successiva, col calendario si va ovunque
  const oggi = dataLocale()
  const centro = new Date((giorno || oggi) + 'T12:00:00')
  const lunedi = new Date(centro)
  lunedi.setDate(lunedi.getDate() - ((centro.getDay() + 6) % 7))
  // Tre settimane affiancate (prima, questa, dopo): la striscia scorre in modo continuo col dito
  const settimane = [-1, 0, 1].map((w) => {
    const lun = new Date(lunedi)
    lun.setDate(lun.getDate() + 7 * w)
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(lun)
      d.setDate(d.getDate() + i)
      return d
    })
  })
  const etichette = useEtichette(onGiorno ? squadraEtichette : null, dataLocale(settimane[0][0]), dataLocale(settimane[2][6]))
  const sposta = (n) => {
    const d = new Date(centro)
    d.setDate(d.getDate() + n)
    onGiorno(dataLocale(d))
  }
  const { pista, gestori, vai } = useCarosello((dir) => sposta(7 * dir))
  const dataTesto = centro.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    // isolate: gli addobbi (z-index -1) stanno sopra il fondo pagina ma sotto tutti i contenuti
    <div className="min-h-screen bg-bordo lg:pl-[232px] isolate">
      <AddobbiNatale barra />
      {staVedendoCome && (
        <div className="sticky top-0 z-50 bg-amber-400 text-black text-sm px-4 py-2 flex items-center justify-between gap-3 pt-[max(env(safe-area-inset-top),0.5rem)]">
          <span className="flex items-center gap-1.5">
            <Icona nome="occhio" className="w-4 h-4 shrink-0" />
            <span>Stai vedendo l'app come: <b>{nomeRuolo(ruolo)}</b>
              {squadraGestita && <> · squadra <b>{squadraGestita.nome}</b></>}</span>
          </span>
          <button onClick={() => cambiaVista('admin')} className="font-bold bg-black text-white rounded-full px-3 min-h-[44px]">{profile?.role === 'coach' ? 'Torna coach' : 'Torna admin'}</button>
        </div>
      )}
      {/* Intestazione uguale su tutte le pagine: logo, titolo, (data), campanella e avatar */}
      {/* a Natale un po' più di spazio in alto: il festone non va sopra titolo e pulsanti */}
      <header className={`px-4 lg:px-10 pb-2 ${natale ? 'pt-[calc(env(safe-area-inset-top)+50px)] lg:pt-[72px]' : 'pt-[max(env(safe-area-inset-top),1rem)] lg:pt-8'}`}>
        {/* sul telefono: logo e pulsanti in alto, il titolo sotto a tutta larghezza (così non si taglia) */}
        <div className="max-w-md sm:max-w-2xl lg:max-w-[1120px] mx-auto grid grid-cols-[minmax(0,1fr)_auto] items-center lg:items-start gap-x-3">
          {/* il nome dell'app riporta sempre alla pagina principale, come nelle altre app */}
          <Link to="/dashboard" aria-label="SwimLine4, pagina principale"
            className="col-start-1 row-start-1 justify-self-start max-w-full inline-flex items-center gap-1.5 lg:hidden py-1"><Marchio className="w-6 h-6" />{/* sui telefoni stretti si rimpicciolisce, non va sotto i pulsanti */}<Scritta className="h-[20px] !shrink min-w-0 object-contain object-left" /></Link>
          <div className="min-w-0 col-span-2 row-start-2 lg:col-span-1 lg:row-start-1">
            <h1 className="font-display text-[28px] lg:text-[40px] font-extrabold leading-tight text-abisso truncate">{titolo}</h1>
            {onGiorno && <p className="text-sm lg:text-[15px] text-slate-500 first-letter:uppercase">{dataTesto}</p>}
          </div>
          <div className="col-start-2 row-start-1 flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* orologio da vasca: stessa spunta della calcolatrice nelle regole della squadra */}
            {vede('calcolatrice') && <button type="button" onClick={() => setOrologioAperto(true)} aria-label="Orologio da vasca"
              className="cliccabile w-11 h-11 rounded-full bg-white border border-linea text-blue-600 flex items-center justify-center shadow-card">
              <IconaOrologio />
            </button>}
            {/* calcolatrice dei tempi, sempre a portata di mano */}
            {vede('calcolatrice') && <button type="button" onClick={() => setCalcAperta(true)} aria-label="Calcolatrice dei tempi"
              className="cliccabile w-11 h-11 rounded-full bg-white border border-linea text-blue-600 flex items-center justify-center shadow-card">
              <IconaCalcolatrice />
            </button>}
            {/* "?": la guida dei tasti di questa pagina */}
            <button type="button" onClick={() => setGuidaAperta(true)} aria-label="Come si usa questa pagina"
              className="cliccabile w-11 h-11 rounded-full bg-white border border-linea text-blue-600 font-display text-xl font-extrabold flex items-center justify-center shadow-card">
              ?
            </button>
            <Link to="/notifiche" aria-label={nonLette ? `Notifiche, ${nonLette} nuove` : 'Notifiche'}
              className="cliccabile relative w-11 h-11 rounded-full bg-white border border-linea text-abisso flex items-center justify-center shadow-card">
              <Icona nome="campanella" />
              {natale && (
                <svg width="22" height="18" viewBox="0 0 22 18" aria-hidden="true" className="absolute -top-3 -left-2 -rotate-12">
                  <path d="M2 15 L13 1 L20 13 Z" fill="#c8102e" />
                  <rect x="0" y="13" width="21" height="5" rx="2.5" fill="#fff" stroke="#dde5ec" strokeWidth="0.5" />
                  <circle cx="13" cy="2" r="2.5" fill="#fff" />
                </svg>
              )}
              {nonLette > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[20px] h-5 px-1 rounded-full bg-corsia text-white text-[11px] font-extrabold flex items-center justify-center">
                  {nonLette > 9 ? '9+' : nonLette}
                </span>
              )}
            </Link>
            {/* solo l'admin ha ancora l'iniziale: gli altri hanno Profilo nella barra in basso */}
            {!coach && !atleta && !genitore && <Link to="/profilo" aria-label="Profilo"
              className="cliccabile w-11 h-11 rounded-full bg-abisso text-white font-display font-bold flex items-center justify-center">
              {iniziale}
            </Link>}
          </div>
        </div>
      </header>

      {calAperto && <CalendarioFoglio valore={giorno} squadraEtichette={squadraEtichette} onScegli={onGiorno} onChiudi={() => setCalAperto(false)} />}
      {guidaAperta && <GuidaPagina onChiudi={chiudiGuida} />}
      {orologioAperto && <OrologioVasca onChiudi={chiudiOrologio} />}
      {calcAperta && <Calcolatrice onChiudi={chiudiCalc} />}

      {/* in fondo spazio per la barra flottante (altezza + margine + zona sicura), che così non copre nulla */}
      {/* a Natale in fondo serve più spazio: arrivati giù si vede il villaggio sopra la barra */}
      <main className={`px-4 lg:px-10 pt-2 ${natale ? 'pb-[calc(11rem+env(safe-area-inset-bottom))] lg:pb-44' : 'pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12'}`}>
        <div className="max-w-md sm:max-w-2xl lg:max-w-[1120px] mx-auto">
          {indietro && (
            <button type="button" onClick={tornaIndietro}
              className="cliccabile inline-flex items-center min-h-[44px] mb-4 text-sm font-semibold text-blue-600 bg-schiuma rounded-full px-4">
              ← Indietro
            </button>
          )}

          {onGiorno && (
            <nav aria-label="Settimana" className="bg-white rounded-3xl px-1 pt-1 pb-1.5 mb-3 lg:pt-2 lg:pb-3 lg:mb-4 shadow-card">
              <div className="flex items-center justify-between px-1 lg:mb-1">
                <button onClick={() => vai(-1)} aria-label="Settimana precedente" className="cliccabile w-11 h-11 rounded-full text-slate-500 text-lg font-bold hover:bg-bordo">‹</button>
                <button onClick={() => setCalAperto(true)} className="cliccabile min-h-[44px] text-xs font-bold text-slate-500 capitalize px-3 rounded-full hover:bg-bordo">
                  {centro.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })} ▾
                </button>
                <button onClick={() => vai(1)} aria-label="Settimana successiva" className="cliccabile w-11 h-11 rounded-full text-slate-500 text-lg font-bold hover:bg-bordo">›</button>
              </div>
              <div className="overflow-hidden">
                <div ref={pista} style={STILE_PISTA} {...gestori}>
                  {settimane.map((giorniSett, w) => {
                    // in ogni pannello il cerchio sta sullo stesso giorno della settimana del giorno scelto
                    const scelta = new Date(centro)
                    scelta.setDate(scelta.getDate() + 7 * (w - 1))
                    const sceltoIso = dataLocale(scelta)
                    return (
                      <div key={w} className="grid grid-cols-7 shrink-0 basis-full w-full [--passo-voto:1.6px] lg:[--passo-voto:3.2px]" aria-hidden={w !== 1 || undefined}>
                        {giorniSett.map((d) => {
                          const valore = dataLocale(d)
                          const scelto = valore === sceltoIso
                          const eOggi = valore === oggi
                          const voto = voti[valore]
                          const quadratini = etichette[valore] || []
                          return (
                            <button key={valore} onClick={() => onGiorno(valore)} aria-current={eOggi ? 'date' : undefined} aria-pressed={scelto}
                              tabIndex={w === 1 ? undefined : -1}
                              aria-label={[d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric' }), ...quadratini.map((x) => x.testo), voto && `difficoltà ${String(voto).replace('.', ',')}`].filter(Boolean).join(', ')}
                              className={`min-w-0 px-px py-1 lg:py-1.5 rounded-2xl text-[11px] font-semibold flex flex-col items-center gap-0.5 lg:gap-1 ${scelto ? 'text-blue-600' : 'text-slate-500'}`}>
                              {SIGLE[d.getDay()]}
                              <span className={`w-9 h-9 rounded-full flex items-center justify-center text-base font-bold transition-colors duration-200 ${scelto ? 'bg-blue-600 text-white' : 'text-abisso'} ${eOggi && !scelto ? 'ring-2 ring-inset ring-blue-600' : ''}`}>{d.getDate()}</span>
                              <Quadratini lista={quadratini} />
                              <span className="h-4 lg:h-8 mt-auto flex items-end" aria-hidden="true">
                                <span className={`w-1.5 rounded-full ${scelto ? 'bg-blue-600' : voto ? 'bg-[#9cc0ff]' : 'bg-slate-200'}`}
                                  style={{ height: voto ? `calc(${voto} * var(--passo-voto))` : 4 }} />
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    )
                  })}
                </div>
              </div>
            </nav>
          )}
          {children}
        </div>
      </main>

      {/* Telefono e tablet: barra flottante in basso */}
      <nav aria-label="Navigazione" className="lg:hidden fixed left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-md sm:max-w-xl h-[68px] bg-white/95 backdrop-blur rounded-barra shadow-flottante grid grid-flow-col auto-cols-fr items-center px-1.5 z-40"
        style={{ bottom: 'calc(12px + env(safe-area-inset-bottom))' }}>
        {voci.map(([chiave, percorso, icona, nome]) => (
          <Link key={chiave} to={percorso} aria-current={attiva === chiave ? 'page' : undefined}
            className={`cliccabile h-[60px] flex flex-col items-center justify-center gap-0.5 text-[11px] rounded-2xl ${
              attiva === chiave ? 'text-blue-600 font-extrabold' : 'text-slate-500 font-semibold'
            }`}>
            <Icona nome={icona} spessore={attiva === chiave ? 2.2 : 1.9} />
            {nome}
          </Link>
        ))}
      </nav>

      {/* Computer: barra laterale fissa, non copre mai i contenuti */}
      <nav aria-label="Navigazione" className="hidden lg:flex fixed inset-y-0 left-0 w-[232px] flex-col gap-1 px-4 py-8 bg-white border-r border-linea z-40">
        <Link to="/dashboard" aria-label="SwimLine4, pagina principale"
          className="cliccabile px-3 mb-6 rounded-campo flex items-center gap-2.5"><Marchio className="w-10 h-10" /><Scritta className="h-8" /></Link>
        {voci.map(([chiave, percorso, icona, nome]) => (
          <Link key={chiave} to={percorso} aria-current={attiva === chiave ? 'page' : undefined}
            className={`cliccabile min-h-[48px] px-3 rounded-campo flex items-center gap-3 text-[15px] ${
              attiva === chiave ? 'bg-schiuma text-blue-600 font-bold' : 'text-slate-500 font-semibold hover:bg-bordo'
            }`}>
            <Icona nome={icona} spessore={attiva === chiave ? 2.2 : 1.9} />
            {nome}
          </Link>
        ))}
      </nav>
    </div>
  )
}
