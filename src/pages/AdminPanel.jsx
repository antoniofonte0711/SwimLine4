import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import AddobbiNatale, { useNatale } from '../components/AddobbiNatale'
import { useAuth } from '../context/AuthContext'
import { codiciAttivi } from '../lib/dueFattori'
import Icona from '../components/Icona'
import GuidaPagina from '../components/GuidaPagina'
import Assistenza from '../components/admin/Assistenza'
import Convocazioni from '../components/iscrizioni/Convocazioni'
import Iscrizioni from '../components/iscrizioni/Iscrizioni'
import FunzioniSocieta from '../components/admin/FunzioniSocieta'
import ModelliEmail from '../components/admin/ModelliEmail'
import CalendarioSocieta from '../components/admin/CalendarioSocieta'
import { contaAllenamenti, DettaglioSquadra, ElencoSquadre, useDatiSquadre } from '../components/admin/AdminSquadre'
import { AttivitaUtenti, CoachDaApprovare, RegistroAccessi, TuttiUtenti } from '../components/admin/AdminUtenti'
import { FunzioniApp, NotificheApp, Sicurezza } from '../components/admin/AdminImpostazioni'
import { Indietro, plurale, Scheletro } from '../components/admin/ui'
import { Marchio, Scritta } from '../components/Logo'

const MENU = [
  ['squadre', 'Società e gruppi', 'onde'],
  ['dashboard', 'Dashboard', 'grafico'],
  ['segnalazioni', 'Assistenza', 'campanella'],
  ['email', 'Modelli email', 'busta'],
  ['Amministrazione', 'gruppo', [['approvazioni', 'Coach da approvare'], ['attivita', 'Attività degli utenti']]],
  ['Impostazioni', 'regolazioni', [['funzioni', 'Funzioni dell\'app'], ['notifiche', 'Notifiche e avvisi'], ['sicurezza', 'Sicurezza e backup']]],
]

// il menu che si vede dentro una società
const MENU_SOCIETA = [['gruppi', 'Gruppi e piano', 'onde'], ['utenti', 'Utenti', 'gruppo'], ['calendario', 'Calendario', 'calendario'], ['convocazioni', 'Convocazioni', 'coppa'], ['iscrizioni', 'Iscrizioni', 'persona'], ['messaggi', 'Messaggi', 'busta'], ['assistenza', 'Assistenza', 'campanella'], ['funzioni', 'Funzioni', 'regolazioni']]

const VETRO = 'rounded-2xl bg-white/10 px-5 py-4 text-left hover:bg-white/20 transition-colors'

function Dashboard({ dati, vai }) {
  const [stat, setStat] = useState(null)
  useEffect(() => { supabase.rpc('admin_statistiche').then(({ data }) => setStat(data || {})) }, [])
  const [codice, setCodice] = useState(true)
  useEffect(() => { codiciAttivi().then((c) => setCodice(!c || c.length > 0)) }, [])
  if (!dati) return <Scheletro schede={4} righe={3} />
  const genitoriSoli = dati.persone.filter((p) => p.role === 'genitore' && !dati.collegamenti.some((c) => c.genitore_id === p.id && c.stato === 'approvato'))
  const controlli = [
    [!stat?.coach_in_attesa, 'Coach da approvare', stat?.coach_in_attesa ? `${stat.coach_in_attesa} in attesa` : 'Nessuno in attesa', 'approvazioni', 'persona'],
    [!stat?.segnalazioni, 'Assistenza', stat?.segnalazioni ? `${stat.segnalazioni} da risolvere` : 'Nessun problema aperto', 'segnalazioni', 'busta'],
    [genitoriSoli.length === 0, 'Genitori collegati ai figli', genitoriSoli.length ? `${plurale(genitoriSoli.length, 'genitore', 'genitori')} senza figli collegati` : 'Tutti collegati', 'squadre', 'gruppo'],
    [codice, 'Codice dal telefono', codice ? 'Attivo: la sola password non apre il Pannello' : 'Spento: chi scopre la password entra nel Pannello', 'sicurezza', 'persona'],
    // il controllo lo fa l'app con lib/passwordRubata.js (gratis), non il piano Pro di Supabase
    [true, 'Protezione password rubate', 'Attiva: le password già finite online vengono rifiutate', 'sicurezza', 'spunta'],
  ]
  const piani = contaAllenamenti(dati)
  const aPosto = controlli.filter((c) => c[0]).length
  const numeri = [
    [dati.persone.length, "Persone nell'app", 'Account attivi, di tutti i ruoli', 'attivita', 'persona'],
    [dati.societa.length, 'Società', plurale(dati.squadre.length, 'gruppo', 'gruppi') + ' in tutto', 'squadre', 'onde'],
    [piani.pubblicati, 'Allenamenti pubblicati', `${piani.inProgramma} da oggi in poi`, 'squadre', 'calendario'],
    [stat?.accessi_7gg, 'Accessi (7 giorni)', 'Persone entrate questa settimana', 'attivita', 'grafico'],
  ]
  return (
    <>
      <section className="rounded-3xl p-6 text-white bg-gradient-to-br from-abisso via-[#0d2a5c] to-blue-700 shadow-lg">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-300">{new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1 className="font-display text-[34px] font-extrabold leading-tight mb-5">Dashboard</h1>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          {numeri.map(([valore, nome, spiega, dove, icona]) => (
            <button key={nome} type="button" onClick={() => vai(dove)} className={VETRO}>
              <span className="flex items-center justify-between gap-2 text-sm font-semibold text-white/75">{nome}<Icona nome={icona} className="w-5 h-5 text-sky-300" /></span>
              <b className="block font-display text-[44px] leading-none mt-2">{valore ?? '–'}</b>
              <span className="block text-xs text-white/60 mt-2">{spiega}</span>
            </button>
          ))}
        </div>
      </section>
      <div className="flex items-center gap-4 flex-wrap">
        <h2 className="font-display text-[24px] font-extrabold">Da controllare</h2>
        <div className="flex-1 min-w-[120px] h-2 rounded-full bg-slate-200 overflow-hidden" aria-hidden="true">
          <div className="h-full rounded-full bg-emerald-600" style={{ width: `${(aPosto / controlli.length) * 100}%` }} />
        </div>
        <span className="text-sm font-bold text-slate-600">{aPosto} di {controlli.length} a posto</span>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {controlli.map(([ok, titolo, dettaglio, dove, icona]) => (
          <button key={titolo} type="button" onClick={() => vai(dove)}
            className={`flex items-center gap-4 rounded-2xl border p-5 text-left bg-white hover:shadow-lg transition ${ok ? 'border-slate-200' : 'border-amber-300 ring-2 ring-amber-100'}`}>
            <span className={`w-12 h-12 shrink-0 rounded-xl flex items-center justify-center ${ok ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}><Icona nome={icona} className="w-6 h-6" /></span>
            <span className="flex-1 min-w-0"><b className="block">{titolo}</b><span className="text-[13px] text-slate-500">{dettaglio}</span></span>
            <span className={`text-xs font-extrabold rounded-full px-2.5 py-1 whitespace-nowrap ${ok ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{ok ? '✓ A posto' : 'Da fare'}</span>
          </button>
        ))}
      </div>
    </>
  )
}

// le convocazioni di una società, un gruppo alla volta
function ConvocazioniSocieta({ dati, societaId }) {
  const gruppi = dati.squadre.filter((s) => s.societa_id === societaId)
  const [scelto, setScelto] = useState(gruppi[0]?.id)
  if (!gruppi.length) return <p className="text-sm text-slate-500">Prima crea un gruppo.</p>
  const atleti = dati.persone.filter((p) => p.squadra_id === scelto && ['atleta', 'admin'].includes(p.role))
    .map((p) => ({ id: p.id, nome: `${p.nome || ''} ${p.cognome || ''}`.trim() }))
  return (
    <>
      <label className="text-sm font-bold text-slate-600 max-w-sm">Gruppo
        <select value={scelto} onChange={(e) => setScelto(e.target.value)} className="mt-1 w-full min-h-[46px] border border-slate-300 rounded-xl px-3 bg-white">
          {gruppi.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
      </label>
      <Convocazioni key={scelto} squadraId={scelto} atleti={atleti} />
    </>
  )
}

// Pannello di controllo (solo admin): squadre, persone, permessi, funzioni, notifiche, sicurezza
export default function AdminPanel() {
  const { profile, user } = useAuth()
  const natale = useNatale()
  const [parametri, setParametri] = useSearchParams()
  const sezione = parametri.get('sezione') || 'squadre'
  const squadraId = parametri.get('squadra')
  const [dati, ricarica] = useDatiSquadre()
  const [aperti, setAperti] = useState({ Amministrazione: true, Impostazioni: true })
  const [guidaAperta, setGuidaAperta] = useState(false)
  const chiudiGuida = useCallback(() => setGuidaAperta(false), [])

  // sul telefono il menu sta chiuso sotto un pulsante, così il contenuto si vede subito
  const [menuAperto, setMenuAperto] = useState(false)
  const societaUtenti = parametri.get('societa')
  const so = sezione === 'societa' ? dati?.societa.find((x) => x.id === societaUtenti) : null
  const scheda = parametri.get('scheda') || 'gruppi'
  const vaiSocieta = (id, s = 'gruppi') => { setParametri({ sezione: 'societa', societa: id, scheda: s }); setMenuAperto(false); window.scrollTo(0, 0) }
  // uscendo da un gruppo si torna alla sua società
  const fuoriDalGruppo = () => {
    const id = dati?.squadre.find((x) => x.id === squadraId)?.societa_id
    return id ? vaiSocieta(id) : vai('squadre')
  }
  const vai = (s, sq, societa) => {
    const p = { sezione: s }
    if (sq) p.squadra = sq
    if (societa) p.societa = societa
    setParametri(p)
    setMenuAperto(false)
    window.scrollTo(0, 0)
  }
  const nomeSezione = MENU.flatMap((m) => (Array.isArray(m[2]) ? m[2] : [[m[0], m[1]]])).find(([id]) => id === sezione)?.[1] || (sezione === 'utenti' ? 'Utenti' : so?.nome || 'Menu')

  const voce = (attiva) => `w-full flex items-center gap-3 min-h-[54px] px-4 border-b border-slate-100 text-left text-[15px] font-semibold ${attiva ? 'bg-schiuma text-blue-600' : 'text-abisso hover:bg-slate-50'}`
  const sottoVoce = (attiva) => `w-full min-h-[46px] pl-12 pr-4 border-b border-slate-100 text-left text-[15px] font-semibold ${attiva ? 'bg-schiuma text-blue-600' : 'bg-slate-50/60 text-slate-600'}`

  return (
    <div className="min-h-screen bg-bordo text-abisso isolate">
      <AddobbiNatale />
      {/* a Natale sopra la testata resta una striscia libera per il festone */}
      {natale && <div aria-hidden="true" className="h-[calc(env(safe-area-inset-top)+50px)] lg:h-[62px]" />}
      <header className={`bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 flex-wrap ${natale ? '' : 'pt-[max(env(safe-area-inset-top),0.75rem)]'}`}>
        {/* il nome riporta alla pagina iniziale del Pannello */}
        <button type="button" onClick={() => vai('squadre')} aria-label="SwimLine4 Pannello, pagina iniziale"
          className="flex items-center gap-3 font-display text-[22px] font-extrabold text-left">
          <Marchio className="w-11 h-11" />
          <Scritta className="h-6" /><span>Pannello</span>
        </button>
        <div className="flex items-center gap-2">
          <span className="hidden sm:inline text-[15px] font-semibold text-slate-600 mr-1">{profile?.nome} {profile?.cognome} · {user?.email}</span>
          <button type="button" onClick={() => setGuidaAperta(true)} aria-label="Come si usa il Pannello"
            className="w-11 h-11 rounded-xl bg-schiuma text-blue-600 font-display text-xl font-extrabold flex items-center justify-center">?</button>
          <Link to="/dashboard" className="min-h-[44px] rounded-xl px-4 bg-schiuma text-blue-600 font-extrabold text-sm flex items-center">Torna all'app</Link>
        </div>
      </header>
      {guidaAperta && <GuidaPagina onChiudi={chiudiGuida} />}

      <div className="flex flex-wrap gap-6 p-4 sm:p-6">
        <button type="button" onClick={() => setMenuAperto(!menuAperto)} aria-expanded={menuAperto} aria-controls="menu-pannello" hidden={sezione === 'segnalazioni'}
          className="lg:hidden w-full min-h-[48px] flex items-center gap-3 bg-white border border-slate-200 rounded-2xl px-4 font-bold text-left">
          <span aria-hidden="true" className="text-xl leading-none">☰</span> {nomeSezione}
          <span aria-hidden="true" className={`ml-auto text-slate-500 transition-transform ${menuAperto ? 'rotate-90' : ''}`}>›</span>
        </button>
        <nav id="menu-pannello" aria-label="Menu del pannello"
          hidden={sezione === 'segnalazioni'} className={sezione === 'segnalazioni' ? 'hidden' : `${menuAperto ? '' : 'hidden'} lg:block flex-1 basis-[240px] max-w-full lg:max-w-[290px] self-start bg-white border border-slate-200 rounded-2xl overflow-hidden`}>
          {sezione === 'societa' ? (
            <>
              <button type="button" onClick={() => vai('squadre')} className="w-full min-h-[46px] px-4 border-b border-slate-100 text-left text-sm font-extrabold text-blue-600">‹ Tutte le società</button>
              <p className="px-4 py-3 border-b border-slate-100 font-display text-[22px] font-extrabold leading-tight">{so?.nome}</p>
              {MENU_SOCIETA.map(([id, nome, icona]) => (
                <button key={id} type="button" onClick={() => vaiSocieta(societaUtenti, id)} aria-current={scheda === id ? 'page' : undefined} className={voce(scheda === id)}>
                  <Icona nome={icona} className="w-5 h-5" /> {nome}
                </button>
              ))}
            </>
          ) : MENU.map((m) => {
            if (!Array.isArray(m[2])) {
              const [id, nome, icona] = m
              return (
                <button key={id} type="button" onClick={() => vai(id)} aria-current={sezione === id ? 'page' : undefined} className={voce(sezione === id)}>
                  <Icona nome={icona} className="w-5 h-5" /> {nome}
                </button>
              )
            }
            const [nome, icona, figli] = m
            return (
              <div key={nome}>
                <button type="button" onClick={() => setAperti({ ...aperti, [nome]: !aperti[nome] })} aria-expanded={!!aperti[nome]} className={voce(false)}>
                  <Icona nome={icona} className="w-5 h-5" /> {nome}
                  <span aria-hidden="true" className={`ml-auto text-slate-500 transition-transform ${aperti[nome] ? 'rotate-90' : ''}`}>›</span>
                </button>
                {aperti[nome] && figli.map(([id, n]) => (
                  <button key={id} type="button" onClick={() => vai(id)} aria-current={sezione === id ? 'page' : undefined} className={sottoVoce(sezione === id)}>{n}</button>
                ))}
              </div>
            )
          })}
        </nav>

        <main className="flex-[999_1_600px] min-w-0 flex flex-col gap-5">
          {((!['squadre', 'segnalazioni', 'societa'].includes(sezione)) || squadraId) && <Indietro onClick={squadraId ? fuoriDalGruppo : () => vai('squadre')} />}
          {sezione === 'squadre' && !squadraId && <ElencoSquadre dati={dati} ricarica={ricarica} onApri={(id) => vai('squadre', id)} onSocieta={vaiSocieta} onUtenti={() => vai('utenti', null, 'senza')} />}
          {sezione === 'squadre' && squadraId && dati && (
            <DettaglioSquadra key={squadraId} dati={dati} ricarica={ricarica} squadraId={squadraId} onIndietro={fuoriDalGruppo} />
          )}
          {sezione === 'dashboard' && <Dashboard dati={dati} vai={vai} />}
          {!dati && sezione === 'squadre' && squadraId && <Scheletro />}
          {!dati && sezione === 'utenti' && <Scheletro righe={6} />}
          {sezione === 'utenti' && dati && <TuttiUtenti key={societaUtenti} dati={dati} ricarica={ricarica} io={user?.id} societaId={societaUtenti === 'senza' ? null : societaUtenti} />}
          {sezione === 'approvazioni' && <CoachDaApprovare ricarica={ricarica} />}
          {sezione === 'email' && <ModelliEmail societa={dati?.societa || []} />}
          {sezione === 'societa' && !dati && <Scheletro righe={6} />}
          {so && scheda === 'gruppi' && <ElencoSquadre key={so.id} dati={dati} ricarica={ricarica} solo={so.id} onApri={(id) => vai('squadre', id)} />}
          {so && scheda === 'utenti' && <TuttiUtenti key={so.id} dati={dati} ricarica={ricarica} io={user?.id} societaId={so.id} />}
          {so && scheda === 'calendario' && <CalendarioSocieta key={so.id} dati={dati} societaId={so.id} />}
          {so && scheda === 'messaggi' && <ModelliEmail key={so.id} societa={dati.societa} societaFissa={so.id} />}
          {so && scheda === 'convocazioni' && <ConvocazioniSocieta key={so.id} dati={dati} societaId={so.id} />}
          {so && scheda === 'iscrizioni' && <Iscrizioni key={so.id} societaId={so.id} squadre={dati.squadre.filter((s) => s.societa_id === so.id)} />}
          {so && scheda === 'funzioni' && <FunzioniSocieta key={so.id} squadre={dati.squadre.filter((s) => s.societa_id === so.id)} />}
          {so && scheda === 'assistenza' && <Assistenza key={so.id} societaFissa={so.id} />}
          {sezione === 'segnalazioni' && <Assistenza onIndietro={() => vai('squadre')} />}
          {sezione === 'attivita' && dati && <AttivitaUtenti dati={dati} />}
          {!dati && sezione === 'attivita' && <Scheletro righe={6} />}
          {sezione === 'funzioni' && <FunzioniApp />}
          {sezione === 'notifiche' && <NotificheApp dati={dati} />}
          {sezione === 'sicurezza' && <Sicurezza />}
          {sezione === 'sicurezza' && dati && (
            <details className="bg-white border border-slate-200 rounded-2xl p-4">
              <summary className="font-bold cursor-pointer">Registro accessi: chi è entrato nell’app e quando</summary>
              <div className="mt-3 flex flex-col gap-3"><RegistroAccessi dati={dati} /></div>
            </details>
          )}
        </main>
      </div>
    </div>
  )
}
