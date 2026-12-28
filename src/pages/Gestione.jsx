import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useRegole } from '../lib/regole'
import { dataLocale } from '../lib/lavori'
import { stagione } from '../lib/previsioni'
import { cosaDaFare } from '../lib/segreteria'
import Convocazioni from '../components/iscrizioni/Convocazioni'
import ImportaAtleti from '../components/iscrizioni/ImportaAtleti'
import { Marchio, Scritta } from '../components/Logo'
import { BOTTONE_PIENO, Indietro, plurale, Scheletro } from '../components/admin/ui'
import Atleti from '../components/gestione/Atleti'
import Certificati from '../components/gestione/Certificati'
import ConfrontoAtleti from '../components/gestione/ConfrontoAtleti'
import DaFare from '../components/gestione/DaFare'
import Messaggi from '../components/gestione/Messaggi'
import Persone from '../components/gestione/Persone'
import PianoStagione from '../components/gestione/PianoStagione'
import PresenzeMese from '../components/gestione/PresenzeMese'
import Settimana from '../components/gestione/Settimana'
import Societa, { SCHEDE_SOCIETA } from '../components/gestione/Societa'
import TabelloneGare from '../components/gestione/TabelloneGare'

// Campo: solo per chi allena la squadra, con gli stessi interruttori dell'app
const CAMPO = [['settimana', 'Allenamenti', 'calendario'], ['stagione', 'Stagione', 'calendario'], ['gare', 'Gare', 'pagina_gare'], ['confronto', 'Confronto', 'progressi']]
const SCHEDE = [['atleti', 'Atleti'], ['certificati', 'Certificati'], ['presenze', 'Presenze'], ['messaggi', 'Messaggi'], ['convocazioni', 'Convocazioni'], ['importa', 'Importa atleti'], ['persone', 'Persone e codice']]

// Gestionale da computer (migrazioni 92, 93 e 94; il gruppo Campo usa i dati che ci sono già): il coach gestisce le sue squadre, il capo quelle della società.
// Senza squadra nell'indirizzo si apre "Da fare".
export default function Gestione() {
  const { user, profile, squadraGestita } = useAuth()
  const { puo } = useRegole()
  const [squadre, setSquadre] = useState(null)
  const [dati, setDati] = useState(null) // { idSquadra: atleti, permessi, giorni scoperti }
  const [massimo, setMassimo] = useState(0)
  const [errore, setErrore] = useState('')
  const [erroreDati, setErroreDati] = useState(false)
  const [nuova, setNuova] = useState('')
  const [parametri, setParametri] = useSearchParams()

  const caricaDati = useCallback(async () => {
    const { data, error } = await supabase.rpc('gestione_segreteria', { p_dal: stagione(dataLocale()).inizio })
    setErroreDati(!!error)
    if (!error) setDati(Object.fromEntries((data || []).map((d) => [d.id, d])))
  }, [])
  const carica = useCallback(async () => {
    const [{ data, error }, soc] = await Promise.all([supabase.rpc('gestione_dati'), supabase.rpc('mia_societa')])
    if (error) setErrore('Non riesco a caricare le squadre: riprova tra poco.')
    setSquadre(data || [])
    setMassimo(soc.data?.massimo || 0)
  }, [])
  useEffect(() => { carica() }, [carica])

  async function fai(rpc, args, domanda) {
    if (domanda && !window.confirm(domanda)) return false
    setErrore('')
    const { error } = await supabase.rpc(rpc, args)
    if (error) setErrore(error.message)
    await Promise.all([carica(), caricaDati()])
    return !error
  }

  const squadra = squadre?.find((s) => s.id === parametri.get('squadra'))
  const miei = squadra && dati?.[squadra.id]
  const allena = (s) => !!s && s.coach.some((c) => c.id === user.id && c.stato !== 'in_attesa')
  // l'editor e gli interruttori valgono per la squadra in cui si sta: per questo il Campo compare solo lì
  const inCampo = allena(squadra) && squadra.id === (squadraGestita?.id || profile?.squadra_id)
  const visibili = [
    ...(inCampo ? CAMPO.filter(([, , regola]) => puo('c_' + regola)) : []),
    ...SCHEDE.filter(([k]) => k !== 'certificati' || puo('p_certificati')).filter(([k]) => ['persone', 'messaggi', 'convocazioni', 'importa'].includes(k) || !miei || (k === 'presenze' ? miei.atleti.length > 0 || miei.presenze : miei.vede)),
  ]
  const scheda = visibili.some(([k]) => k === parametri.get('scheda')) ? parametri.get('scheda') : visibili[0][0]
  const mese = /^\d{4}-(0[1-9]|1[0-2])$/.test(parametri.get('mese') || '') ? parametri.get('mese') : dataLocale().slice(0, 7)
  const giorno = /^\d{4}-\d{2}-\d{2}$/.test(parametri.get('giorno') || '') ? parametri.get('giorno') : dataLocale()
  const apriGiorno = (g, scrivi) => setParametri({ squadra: squadra.id, scheda: 'settimana', giorno: g, ...(scrivi && { scrivi: '1' }) })
  // la società si apre solo al suo capo
  const sua = squadre?.filter((s) => s.capo && s.societa_id && s.societa_id === parametri.get('societa')) || []
  const societa = !squadra && sua.length ? { id: sua[0].societa_id, nome: sua[0].societa } : null
  const schedaSocieta = SCHEDE_SOCIETA.some(([k]) => k === parametri.get('scheda')) ? parametri.get('scheda') : 'quadro'
  const apriSocieta = (id, quale = 'quadro') => { setErrore(''); setParametri({ societa: id, scheda: quale }) }
  const nomi = Object.fromEntries((squadre || []).map((s) => [s.id, s.nome]))
  // si rilegge a ogni cambio di pagina: le presenze appena segnate cambiano percentuali e cose da fare
  const pagina = squadra ? `${squadra.id}|${scheda}` : societa ? `${societa.id}|${schedaSocieta}` : ''
  useEffect(() => { caricaDati() }, [caricaDati, pagina])

  const apri = (id, quale = scheda, m) => { setErrore(''); setParametri({ ...(id && { squadra: id, scheda: quale }), ...(m && { mese: m }) }) }
  const sorelle = squadra ? squadre.filter((s) => s.id !== squadra.id && s.societa_id && s.societa_id === squadra.societa_id) : []
  const gruppi = [...new Map((squadre || []).map((s) => [s.societa_id || '', s.societa || 'Le mie squadre'])).entries()]
  const capo = squadre?.some((s) => s.capo)
  const atleti = squadra?.persone.filter((p) => p.ruolo !== 'genitore').length || 0
  const daFare = (s) => cosaDaFare(s, dati?.[s.id], undefined, puo('p_certificati')).length
  const VOCE = 'w-full flex items-center gap-2 min-h-[52px] px-4 text-left font-semibold'
  const pallino = (n) => n > 0 && <span className="min-w-[24px] h-6 px-1.5 rounded-full bg-blue-600 text-white text-xs font-extrabold flex items-center justify-center" aria-label={`${n} da fare`}>{n}</span>

  return (
    <div className="min-h-screen bg-bordo print:bg-white text-abisso">
      <header className="print:hidden bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between gap-3">
        <span className="flex items-center gap-3 font-display text-[22px] font-extrabold">
          <Marchio className="w-11 h-11" /><Scritta className="h-6 hidden sm:block" /><span>Gestionale</span>
        </span>
        <Link to="/dashboard" className="min-h-[44px] rounded-xl px-4 bg-schiuma text-blue-600 font-extrabold text-sm flex items-center whitespace-nowrap">Torna all'app</Link>
      </header>

      {!squadre ? <div className="p-6"><Scheletro righe={6} /></div> : !squadre.length ? (
        <p className="p-10 text-center text-slate-600">{errore || 'Non gestisci ancora nessuna squadra.'}</p>
      ) : (
        <div className="flex flex-col lg:flex-row gap-6 p-6 print:p-0 max-w-[1600px] mx-auto">
          <nav aria-label="Le squadre" className="print:hidden lg:w-[270px] shrink-0 self-start w-full bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <button type="button" onClick={() => apri(null)} aria-current={!squadra && !societa ? 'page' : undefined} className={`${VOCE} ${!squadra && !societa ? 'bg-schiuma text-blue-600' : 'hover:bg-slate-50'}`}>
              <span className="mr-auto">Da fare</span>{pallino(squadre.reduce((n, s) => n + daFare(s), 0))}
            </button>
            {gruppi.map(([id, nome]) => (
              <div key={id}>
                <p className="px-4 pt-4 pb-2 text-xs font-extrabold uppercase tracking-wide text-slate-500">{nome}</p>
                {squadre.some((s) => s.capo && s.societa_id === id) && (
                  <button type="button" onClick={() => apriSocieta(id)} aria-current={societa?.id === id ? 'page' : undefined}
                    className={`${VOCE} border-t border-slate-100 ${societa?.id === id ? 'bg-schiuma text-blue-600' : 'hover:bg-slate-50'}`}>Quadro e messaggi</button>
                )}
                {squadre.filter((s) => (s.societa_id || '') === id).map((s) => (
                  <button key={s.id} type="button" onClick={() => apri(s.id)} aria-current={s.id === squadra?.id ? 'page' : undefined}
                    className={`${VOCE} border-t border-slate-100 ${s.id === squadra?.id ? 'bg-schiuma text-blue-600' : 'hover:bg-slate-50'}`}>
                    <span className="mr-auto">{s.nome}</span>{pallino(daFare(s))}
                  </button>
                ))}
              </div>
            ))}
            {capo && massimo > 0 && (
              <form className="p-3 border-t border-slate-100" onSubmit={async (e) => { e.preventDefault(); if (await fai('capo_crea_squadra', { p_nome: nuova })) setNuova('') }}>
                <input value={nuova} onChange={(e) => setNuova(e.target.value)} maxLength={60} aria-label="Nome della nuova squadra" placeholder="Nuova squadra"
                  className="w-full min-h-[44px] border border-slate-200 bg-bordo rounded-xl px-3 text-sm font-semibold mb-2" />
                <button type="submit" disabled={nuova.trim().length < 2} className={BOTTONE_PIENO + ' w-full disabled:opacity-50'}>+ Aggiungi squadra</button>
              </form>
            )}
          </nav>

          <main className="flex-1 min-w-0 flex flex-col gap-5">
            {(squadra || societa) && <Indietro onClick={() => apri(null)} />}
            {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2">{errore}</p>}
            {erroreDati && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2">Non riesco a leggere atleti e presenze: ricarica la pagina.</p>}
            {societa ? <Societa key={societa.id} societa={societa} squadre={sua} nomi={nomi} dati={dati} scheda={schedaSocieta} onApri={(k) => apriSocieta(societa.id, k)} onSquadra={(id) => apri(id, 'atleti')} />
              : !squadra ? (dati ? <DaFare squadre={squadre} dati={dati} onApri={apri} /> : !erroreDati && <Scheletro righe={4} />) : (
              <>
                <div className="print:hidden">
                  <h1 className="font-display text-[34px] font-extrabold leading-tight">{squadra.nome}</h1>
                  <p className="text-slate-600">{plurale(atleti, 'atleta', 'atleti')} · {plurale(squadra.persone.length - atleti, 'genitore', 'genitori')} · {squadra.capo ? 'sei il capo della società' : 'sei il coach'}</p>
                </div>
                <div role="tablist" aria-label="Sezioni della squadra" className="print:hidden flex flex-wrap gap-1 border-b border-slate-300">
                  {visibili.map(([k, nome]) => (
                    <button key={k} type="button" role="tab" aria-selected={scheda === k} onClick={() => apri(squadra.id, k)}
                      className={`min-h-[48px] px-4 font-bold border-b-[3px] -mb-px ${scheda === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-600'}`}>{nome}</button>
                  ))}
                </div>
                {scheda === 'settimana' ? <Settimana key={squadra.id} squadra={squadra} altre={squadre.filter((x) => x.id !== squadra.id && allena(x))} giorno={giorno} scrivi={parametri.get('scrivi') === '1'} onApri={apriGiorno} />
                  : scheda === 'stagione' ? <PianoStagione key={squadra.id} squadra={squadra} onSettimana={(g) => apriGiorno(g)} />
                    : scheda === 'gare' ? <TabelloneGare key={squadra.id} squadra={squadra} />
                      : scheda === 'confronto' ? <ConfrontoAtleti key={squadra.id} squadra={squadra} />
                        : scheda === 'messaggi' ? <Messaggi key={squadra.id} squadre={[squadra]} nomi={nomi} />
                        : scheda === 'convocazioni' ? <Convocazioni key={squadra.id} squadraId={squadra.id} atleti={squadra.persone.filter((p) => p.ruolo !== 'genitore')} />
                        : scheda === 'importa' ? <ImportaAtleti key={squadra.id} squadre={[squadra]} />
                        : scheda === 'persone' ? <Persone key={squadra.id} squadra={squadra} sorelle={sorelle} massimo={massimo} fai={fai} />
                  : !miei ? !erroreDati && <Scheletro righe={6} />
                    : scheda === 'atleti' ? <Atleti key={squadra.id} squadra={squadra} dati={miei} onCambiato={caricaDati} />
                      : scheda === 'certificati' ? <Certificati key={squadra.id} squadra={squadra} dati={miei} onCambiato={caricaDati} />
                        : <PresenzeMese key={squadra.id} squadra={squadra} dati={miei} mese={mese} onMese={(m) => apri(squadra.id, 'presenze', m)} />}
              </>
            )}
          </main>
        </div>
      )}
    </div>
  )
}
