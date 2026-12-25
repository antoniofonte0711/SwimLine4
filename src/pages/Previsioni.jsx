import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { caricaTutto } from '../lib/caricaTutto'
import { useAuth } from '../context/AuthContext'
import AppShell from '../components/AppShell'
import SchedeTempi, { useShellTempi } from '../components/SchedeTempi'
import Schede from '../components/Schede'
import SelettoreData from '../components/SelettoreData'
import SceltaFiglio, { useAtletaVisto } from '../components/SceltaFiglio'
import { SenzaSquadra } from '../components/PianoCard'
import { useMiaSquadra } from '../lib/pianoSquadra'
import { STILI_COACH } from '../lib/pianoSquadra'
import { coloreLavoro, dataLocale } from '../lib/lavori'
import { ordineLavoro } from '../lib/tipiLavoro'
import { secondiInTempo } from '../lib/tempo'
import { prevedi, scorciatoie, serieTempi, stagione } from '../lib/previsioni'
import { ordinaPersone } from '../lib/persone'
import ConEmoji from '../components/ConEmoji'

const CARD = 'bg-white rounded-3xl p-5 mb-3 shadow-card'
const CAMPO = 'w-full min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white'
const FONTI = ['Gare', 'Allenamenti']
const AFFIDABILITA = {
  alta: ['bg-green-500', 'Tanti tempi su un periodo lungo: più dati, ma resta una stima'],
  media: ['bg-amber-400', 'Stima indicativa: pochi tempi o periodo breve'],
  bassa: ['bg-slate-300', 'Pochi dati: si usa un miglioramento tipico'],
}
const dataIt = (s) => new Date(s + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })

// Statistiche future: per ogni stile e distanza (in gara e in allenamento) dove può arrivare l'atleta
// alla data scelta, se continua ad allenarsi con costanza.
export function SchedaPrevisioni({ atletaId }) {
  const oggi = dataLocale()
  const voci = scorciatoie(oggi)
  const [dati, setDati] = useState(null)
  const [fonte, setFonte] = useState(FONTI[0])
  const [dal, setDal] = useState(stagione(oggi).inizio)
  const [al, setAl] = useState(oggi)
  const [fino, setFino] = useState(voci[voci.length - 1][1]) // fine stagione

  useEffect(() => {
    let attivo = true
    setDati(null)
    Promise.all([
      caricaTutto(() => supabase.from('allenamenti').select('tipo_lavoro, distanza, stile, passaggi, tempo_totale, data_allenamento, created_at').eq('atleta_id', atletaId)),
      caricaTutto(() => supabase.from('gare').select('distanza, stile, vasca, tempo, data_gara').eq('atleta_id', atletaId)),
    ]).then(([a, g]) => { if (attivo) setDati(serieTempi(a.data || [], g.data || [])) })
    return () => { attivo = false }
  }, [atletaId])

  // Righe raggruppate per stile, ordinate per distanza (nei lavori anche per tipo di lavoro)
  const perStile = useMemo(() => {
    if (!dati) return []
    const righe = dati
      .filter((s) => s.fonte === (fonte === 'Gare' ? 'gara' : 'allenamento'))
      .map((s) => ({ ...s, p: prevedi(s.punti, { oggi, dal, al, fino }) }))
      .filter((s) => s.p)
      .sort((x, y) => x.distanza - y.distanza || (x.vasca || 0) - (y.vasca || 0) || ordineLavoro(x.tipo) - ordineLavoro(y.tipo))
    const stili = [...new Set([...STILI_COACH, ...righe.map((r) => r.stile)])]
    return stili.map((st) => [st, righe.filter((r) => r.stile === st)]).filter(([, r]) => r.length)
  }, [dati, fonte, dal, al, fino, oggi])

  return (
    <>
      <div className={CARD}>
        <p className="text-sm font-bold mb-2">Fino a quando</p>
        <div className="grid grid-flow-col auto-cols-fr gap-2" role="group" aria-label="Data della previsione">
          {voci.map(([nome, data]) => (
            <button key={nome} type="button" onClick={() => setFino(data)} aria-pressed={fino === data}
              className={`min-h-[48px] text-sm font-bold rounded-2xl px-3 ${fino === data ? 'bg-blue-600 text-white' : 'bg-bordo text-slate-600'}`}>
              {nome}
            </button>
          ))}
        </div>
        <p className="text-xs font-semibold text-blue-600 mt-2 px-1">Previsione al {dataIt(fino)}</p>
        <p className="text-sm font-bold mt-4">Tempi da usare</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
          <div className="min-w-0"><SelettoreData etichetta="Dal" valore={dal} onChange={(d) => setDal(d > al ? al : d)} /></div>
          <div className="min-w-0"><SelettoreData etichetta="Al" valore={al} onChange={(d) => setAl(d > oggi ? oggi : d < dal ? dal : d)} /></div>
        </div>
        <p className="text-xs text-slate-500 mt-1.5 px-1">Di solito dall'inizio della stagione a oggi.</p>
      </div>

      <Schede valore={fonte} opzioni={FONTI} onCambia={setFonte} etichetta="Fonte dei tempi" />

      {dati === null && <p className="text-center text-slate-500 py-6">Calcolo le previsioni…</p>}
      {dati && perStile.length === 0 && (
        <p className={`${CARD} text-sm text-slate-500 text-center`}>
          Nessun tempo {fonte === 'Gare' ? 'di gara' : 'di allenamento'} ancora: le previsioni arrivano con i primi tempi.
        </p>
      )}

      {perStile.length > 0 && (
        <div role="note" className="bg-schiuma rounded-3xl p-5 mb-3">
          <p className="font-bold text-abisso">Sono ipotesi, non certezze</p>
          <p className="text-sm text-slate-600 mt-1">
            L'app guarda l'andamento dei tempi durante l'anno e prova a immaginare dove si può arrivare.
            Il tempo vero può essere più veloce o più lento, ed è normale: ognuno migliora con i suoi tempi.
          </p>
        </div>
      )}

      {perStile.map(([st, righe]) => (
        <div key={st} className={CARD}>
          <p className="font-bold mb-1">{st}</p>
          {righe.map((r, i) => (
            <div key={r.chiave} className={`py-3 ${i ? 'border-t border-gray-100' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold flex items-center gap-2 min-w-0">
                  <span className={`w-2 h-2 shrink-0 rounded-full ${AFFIDABILITA[r.p.affidabilita][0]}`} title={AFFIDABILITA[r.p.affidabilita][1]} />
                  {r.distanza} m
                  {r.vasca && <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-slate-600">vasca {r.vasca}</span>}
                  {r.tipo &&<span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${coloreLavoro(r.tipo)}`}>{r.tipo}</span>}
                </p>
                <p className="text-right shrink-0">
                  <span className="text-xs text-slate-500">{secondiInTempo(r.p.attuale)} → </span>
                  <b className="text-lg text-blue-600">{secondiInTempo(r.p.previsto)}</b>
                </p>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 text-right">
                −{secondiInTempo(r.p.attuale - r.p.previsto)} ({r.p.percentuale.toFixed(1).replace('.', ',')}%) · tra {secondiInTempo(r.p.ottimista)} e {secondiInTempo(r.p.prudente)}
                {r.p.tuttoLoStorico && ' · usa anche i tempi prima del periodo scelto'}
              </p>
            </div>
          ))}
        </div>
      ))}

      {dati && perStile.length > 0 && (
        <div className="text-xs text-slate-500 px-1 pb-2 space-y-1.5">
          <p>
            Previsione al <b>{dataIt(fino)}</b>, partendo dal miglior tempo tra il {dataIt(dal)} e il {dataIt(al)}. Si basa sulla tendenza dei tempi
            e vale <b>se l'allenamento resta costante</b>: non tiene conto di infortuni, pause o periodi no.
          </p>
          <p>Il miglioramento rallenta col tempo: più si va avanti, più ogni centesimo costa fatica.</p>
          <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Affidabilità">
            {Object.entries(AFFIDABILITA).map(([k, [colore, testo]]) => (
              <li key={k} className="flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${colore}`} />{testo}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

// Coach: sceglie l'atleta della squadra
function PrevisioniCoach() {
  const { squadra, pronto } = useMiaSquadra()
  const [atleti, setAtleti] = useState([])
  const [scelto, setScelto] = useState('')

  useEffect(() => {
    if (!squadra) return
    supabase.from('profiles').select('id, nome, cognome').in('role', ['atleta', 'admin']).eq('squadra_id', squadra.id).order('cognome')
      .then(({ data }) => {
        const ord = ordinaPersone(data)
        setAtleti(ord)
        setScelto((s) => s || ord[0]?.id || '')
      })
  }, [squadra?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!pronto) return <p className="text-center text-slate-500 py-8">Carico…</p>
  if (!squadra) return <SenzaSquadra />
  return (
    <>
      <div className={CARD}>
        <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Atleta</ConEmoji></label>
        <select value={scelto} onChange={(e) => setScelto(e.target.value)} className={CAMPO}>
          {atleti.length === 0 && <option value="">Nessun atleta nella squadra</option>}
          {atleti.map((a) => <option key={a.id} value={a.id}>{a.nome} {a.cognome}</option>)}
        </select>
      </div>
      {scelto && <SchedaPrevisioni key={scelto} atletaId={scelto} />}
    </>
  )
}

// Atleta: le sue previsioni. Genitore: quelle del figlio scelto.
function PrevisioniAtleta() {
  const visto = useAtletaVisto()
  return (
    <>
      <SceltaFiglio visto={visto} cosa="le sue previsioni" />
      {visto.atletaId && <SchedaPrevisioni key={visto.atletaId} atletaId={visto.atletaId} />}
    </>
  )
}

export default function Previsioni() {
  const { ruolo } = useAuth()
  const shell = useShellTempi('Previsioni')
  return (
    <AppShell {...shell}>
      <SchedeTempi />
      {ruolo === 'coach' ? <PrevisioniCoach /> : <PrevisioniAtleta />}
    </AppShell>
  )
}
