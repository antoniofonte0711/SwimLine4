import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import AppShell from './AppShell'
import { SenzaSquadra } from './PianoCard'
import { formattaGiorno } from '../lib/lavori'
import { lunediDi } from '../lib/presenze'
import { addGiorni, metriPiano, useMiaSquadra } from '../lib/pianoSquadra'
import { ordinaPersone } from '../lib/persone'
import { SETTIMANA, useGiorniSquadra } from '../lib/giorni'
import { statoPiano } from '../lib/programmazione'
import { km } from '../lib/riepilogo'
import { useRiassuntoSquadra } from '../lib/riepilogoSquadra'
import { storicoDal, useRegole } from '../lib/regole'
import { FinoAQui } from './DalPiano'
import Schede from './Schede'
import NavSettimana, { VISTE_RIEPILOGO, useSettimanaScelta } from './NavSettimana'
import { CardSquadra, GareDellaSettimana, RecordSquadra, TabellaAtleti } from './RiassuntoSquadra'
import { StagioneSquadra } from './Stagione'

const SCELTE = [['presente', 'Presente'], ['assente', 'Assente'], ['non_penale', 'Giustificato']]
const SIGLA = { presente: 'P', assente: 'A', non_penale: 'G' }
const COLORE = {
  presente: 'bg-green-600 text-white', assente: 'bg-red-600 text-white',
  non_penale: 'bg-amber-500 text-white', vuoto: 'bg-gray-100 text-slate-500',
}

// Tabella delle presenze della settimana (solo i giorni di allenamento scelti dal coach, anche quelli "a volte"): toccando una casella sotto compaiono
// i tre pulsanti scritti per esteso (niente tocchi ripetuti da indovinare)
// lunedi/onLunedi: la settimana la decide la pagina; senza, il bollettino ha le sue frecce. onSalvato: dopo ogni modifica
export function Bollettino({ squadra, lunedi: fissato, onSalvato }) {
  const { user } = useAuth()
  const { puo } = useRegole()
  const dal = storicoDal(puo)
  const [atleti, setAtleti] = useState([])
  const [stati, setStati] = useState({})
  const [errore, setErrore] = useState('')
  const [casella, setCasella] = useState(null) // { atleta, data } la casella toccata
  const questoLunedi = lunediDi()
  const [sfogliato, setLunedi] = useState(questoLunedi)
  const lunedi = fissato || sfogliato // settimana mostrata: con le frecce si va indietro (e avanti fino a questa)
  const scelti = useGiorniSquadra(squadra.id)
  // colonne: { data, sigla, aVolte }
  const colonne = SETTIMANA.map(([n, sigla], i) => ({ n, sigla, data: addGiorni(lunedi, i), aVolte: scelti[n] === 'avolte' }))
    .filter((c) => scelti[c.n] && !(dal && c.data < dal))
  const giorni = colonne.map((c) => c.data)

  const carica = useCallback(async () => {
    const { data: a } = await supabase.from('profiles').select('id, nome, cognome').in('role', ['atleta', 'admin'])
      .eq('squadra_id', squadra.id).is('eliminato_il', null).order('cognome')
    setAtleti(ordinaPersone(a))
    const ids = (a || []).map((x) => x.id)
    if (ids.length) {
      const { data: pr } = await supabase.from('presenze').select('atleta_id, data, stato')
        .in('atleta_id', ids).gte('data', lunedi).lte('data', addGiorni(lunedi, 6))
      setStati(Object.fromEntries((pr || []).map((r) => [r.atleta_id + r.data, r.stato])))
    }
  }, [squadra.id, lunedi])

  useEffect(() => { carica() }, [carica])
  function cambiaSettimana(passo) {
    setCasella(null)
    setStati({})
    setLunedi(addGiorni(lunedi, 7 * passo))
  }
  const mese = (d) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })
  const titolo = lunedi === questoLunedi ? 'Questa settimana'
    : lunedi === addGiorni(questoLunedi, -7) ? 'Settimana scorsa'
      : `${mese(lunedi)} – ${mese(addGiorni(lunedi, 6))}`

  // stato null = togli (giorno non segnato)
  async function segna(atletaId, data, prossimo) {
    setErrore('')
    const k = atletaId + data
    const { error } = prossimo
      ? await supabase.from('presenze').upsert({ atleta_id: atletaId, data, stato: prossimo, segnato_da: user.id }, { onConflict: 'atleta_id,data' })
      : await supabase.from('presenze').delete().eq('atleta_id', atletaId).eq('data', data)
    if (error) return setErrore('Non sono riuscito a salvare: ' + error.message)
    setStati({ ...stati, [k]: prossimo || undefined })
    setCasella(null)
    onSalvato?.()
  }
  const nomeGiorno = (d) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric' })

  return (
    <div className="bg-white rounded-3xl p-5 mb-3 shadow-card">
      {fissato ? <p className="font-bold mb-1">Presenze</p> : <div className="flex items-center justify-between -mx-2 mb-1">
        <button onClick={() => cambiaSettimana(-1)} aria-label="Settimana prima" className="cliccabile w-11 h-11 rounded-full text-slate-500 text-xl font-bold">‹</button>
        <p className="font-bold">{titolo}</p>
        <button onClick={() => cambiaSettimana(1)} disabled={lunedi >= questoLunedi} aria-label="Settimana dopo"
          className="cliccabile w-11 h-11 rounded-full text-slate-500 text-xl font-bold disabled:opacity-25">›</button>
      </div>}
      {!fissato && lunedi !== questoLunedi && (
        <button onClick={() => { setCasella(null); setStati({}); setLunedi(questoLunedi) }} className="block mx-auto -mt-1 mb-2 text-xs font-bold text-blue-600 min-h-[32px]">Torna a questa settimana</button>
      )}
      {dal && lunedi < dal && <FinoAQui dal={dal} />}
      <p className="text-xs text-slate-500 mb-3">P presente · A assente · G giustificato{colonne.some((c) => c.aVolte) ? ' · * giorno a volte' : ''}. Tocca una casella per cambiarla.</p>
      {errore && <p className="text-sm text-white bg-red-600 rounded-lg px-3 py-2 mb-3">{errore}</p>}
      {atleti.length === 0 ? (
        <p className="text-sm text-slate-500">Nessun atleta nella squadra: compaiono quando la scelgono in registrazione.</p>
      ) : (
        <table className="w-full text-xs">
          <thead><tr><th />{colonne.map((c) => (
            <th key={c.data} className={`pb-2 font-semibold ${c.aVolte ? 'text-sky-500' : 'text-slate-500'}`}>{c.sigla}{c.aVolte ? '*' : ''}<br />{Number(c.data.slice(8))}</th>
          ))}</tr></thead>
          <tbody>
            {atleti.map((a) => (
              <tr key={a.id}>
                <td className="py-1 pr-2 font-medium">{a.nome} {a.cognome?.charAt(0)}.</td>
                {giorni.map((d) => {
                  const s = stati[a.id + d]
                  return (
                    <td key={d} className="text-center py-1">
                      <button onClick={() => setCasella({ atleta: a, data: d })} aria-label={`${a.nome}, ${nomeGiorno(d)}`}
                        aria-pressed={casella?.atleta.id === a.id && casella?.data === d}
                        className={`${colonne.length > 5 ? 'w-8 h-8' : 'w-9 h-9'} rounded-lg font-bold ${COLORE[s || 'vuoto']} ${casella?.atleta.id === a.id && casella?.data === d ? 'ring-2 ring-offset-2 ring-blue-500' : ''}`}>{s ? SIGLA[s] : '·'}</button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {casella && (
        // fisso sopra la barra in basso: si vede subito, senza scorrere
        <div role="group" aria-label="Cambia presenza"
          className="fixed inset-x-4 mx-auto max-w-sm bottom-[calc(92px+env(safe-area-inset-bottom))] lg:bottom-8 z-40 bg-white rounded-2xl p-3 shadow-flottante border border-linea">
          <p className="text-sm font-bold text-abisso mb-2 first-letter:uppercase">{casella.atleta.nome} {casella.atleta.cognome} · {nomeGiorno(casella.data)}</p>
          <div className="grid grid-cols-3 gap-2">
            {SCELTE.map(([k, nome]) => (
              <button key={k} onClick={() => segna(casella.atleta.id, casella.data, k)}
                className={`min-h-[44px] rounded-xl text-sm font-bold ${stati[casella.atleta.id + casella.data] === k ? COLORE[k] : 'bg-bordo text-slate-600'}`}>
                {nome}
              </button>
            ))}
          </div>
          <div className="flex justify-between mt-1">
            <button onClick={() => segna(casella.atleta.id, casella.data, null)} className="min-h-[40px] px-2 text-sm font-semibold text-red-600">Togli</button>
            <button onClick={() => setCasella(null)} className="min-h-[40px] px-2 text-sm font-semibold text-slate-500">Chiudi</button>
          </div>
        </div>
      )}
    </div>
  )
}

// La settimana del coach: il riassunto della squadra, le presenze da correggere, come sta ogni atleta, i lavori.
// Con le frecce si sfogliano le settimane passate; "Stagione" è il riepilogo da settembre in un tocco.
export default function RiepilogoCoach() {
  const { squadra, pronto } = useMiaSquadra()
  const [vista, setVista] = useState(VISTE_RIEPILOGO[0])
  const [lunedi, setLunedi] = useSettimanaScelta()
  const [versione, setVersione] = useState(0) // cresce quando si corregge una presenza: il riassunto si ricalcola
  const { dati: r, errore } = useRiassuntoSquadra(squadra?.id, lunedi, versione)

  return (
    <AppShell titolo={vista === 'Stagione' ? 'La stagione' : 'La settimana'} attiva="funzioni" indietro="/funzioni">
      {!pronto ? <p className="text-center text-slate-500 py-8">Carico…</p> : !squadra ? <SenzaSquadra /> : (
        <>
          <Schede valore={vista} opzioni={VISTE_RIEPILOGO} onCambia={setVista} etichetta="Periodo" />
          {vista === 'Stagione' ? <StagioneSquadra squadra={squadra} /> : (
            <>
              <NavSettimana lunedi={lunedi} onCambia={setLunedi} />
              {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-2xl px-4 py-3 mb-3">Non sono riuscito a leggere i dati della settimana. Controlla la rete e riprova.</p>}
              {!r && !errore && <p className="text-center text-slate-500 py-8">Preparo il riassunto…</p>}
              <div className="lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-6 lg:items-start">
                <div>
                  {r && <CardSquadra r={r} squadra={squadra} />}
                  <Bollettino key={lunedi} squadra={squadra} lunedi={lunedi} onSalvato={() => setVersione((v) => v + 1)} />
                </div>
                {r && (
                  <div>
                    <RecordSquadra record={r.record} />
                    <GareDellaSettimana gare={r.risultatiGare} />
                    <TabellaAtleti atleti={r.atleti} />
                    <LavoriSettimana piani={r.tuttiIPiani} />
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
    </AppShell>
  )
}

function LavoriSettimana({ piani }) {
  return (
    <section aria-label="Allenamenti della settimana" className="bg-white rounded-3xl p-5 mb-3 shadow-card">
      <p className="font-bold mb-2">Allenamenti della settimana</p>
      {piani.length === 0 && <p className="text-sm text-slate-500">Nessun allenamento scritto nell'app in questa settimana.</p>}
      {piani.map((p, i) => (
        <div key={p.id} className={`flex items-center justify-between py-3 ${i ? 'border-t border-gray-100' : ''}`}>
          <div>
            <p className="text-sm font-semibold capitalize">{formattaGiorno(p.data)}</p>
            <p className="text-xs text-slate-500">{p.titolo || 'Allenamento'} · {km(metriPiano(p.righe))} km</p>
          </div>
          <Link to={`/allenamenti?data=${p.data}`}
            className="cliccabile inline-flex items-center min-h-[44px] text-xs font-bold px-4 rounded-full bg-blue-50 text-blue-600">
            {statoPiano(p)} ›
          </Link>
        </div>
      ))}
    </section>
  )
}
