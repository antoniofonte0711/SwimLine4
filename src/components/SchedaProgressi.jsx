import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { supabase } from '../lib/supabaseClient'
import { caricaTutto } from '../lib/caricaTutto'
import InputTempo from './InputTempo'
import SelettoreData from './SelettoreData'
import { STILI, TIPI_LAVORO, VASCHE, dataLocale, testoVasca, vascaDi } from '../lib/lavori'
import { lavoriDaScegliere } from '../lib/tipiLavoro'
import { useTipiLavoro } from '../lib/useTipiLavoro'
import { tempoInSecondi, secondiInTempo, formattaData, normalizzaTempo, tempoValido, tempoPlausibile, erroreTempoImpossibile, ERRORE_TEMPO_BREVE } from '../lib/tempo'
import { STILI_COACH } from '../lib/pianoSquadra'
import { eDoppione, messaggioDoppione } from '../lib/gareDoppie'
import { graficiDal, useRegole } from '../lib/regole'
import { FinoAQui } from './DalPiano'
import ConEmoji from './ConEmoji'
import PassoCss from './PassoCss'

const CAMPO = 'w-full min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white'
// I tempi si confrontano dentro lo stesso lavoro (un 100 in A2 e uno in B1 sono velocità diverse per scelta)
const GARE = 'Gare'
const INSIEME = 'Tutto insieme'
const TUTTI = 'Tutti gli stili'

// Distanza e stile con più tempi (a parità, quella nuotata più di recente): da lì si vede subito il grafico
function piuFrequente(lista) {
  const gruppi = {}
  lista.forEach((p) => {
    const g = (gruppi[`${p.distanza}|${p.stile}`] ||= { distanza: p.distanza, stile: p.stile, n: 0, ultima: '' })
    g.n++
    if (String(p.data) > g.ultima) g.ultima = String(p.data)
  })
  const migliore = Object.values(gruppi).sort((x, y) => y.n - x.n || y.ultima.localeCompare(x.ultima))[0]
  return migliore ? { distanza: String(migliore.distanza), stile: migliore.stile || TUTTI } : { distanza: '', stile: TUTTI }
}

// Scala dell'asse dei tempi: tacche ai decimi quando i tempi sono vicini (si vince e si perde per poco),
// più larghe solo se servono per farci stare tutto (al massimo ~8 tacche)
const PASSI = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300]
function scalaTempi(valori) {
  if (!valori.length) return null
  const min = Math.min(...valori)
  const max = Math.max(...valori)
  const passo = PASSI.find((p) => (max - min) / p <= 6) || PASSI[PASSI.length - 1]
  const tondo = (x) => Math.round(x * 100) / 100
  let lo = Math.floor(tondo(min / passo)) * passo
  let hi = Math.ceil(tondo(max / passo)) * passo
  if (min - lo < passo / 2) lo -= passo // un po' d'aria sotto e sopra la linea
  if (hi - max < passo / 2) hi += passo
  lo = Math.max(0, lo)
  const tacche = []
  for (let t = lo; t <= hi + passo / 1000; t += passo) tacche.push(tondo(t))
  return { domain: [tondo(lo), tondo(hi)], tacche }
}

// Scheda di un atleta: tutti i suoi tempi (gare + lavori), filtrabili a scelta.
// Il coach può anche aggiungere o togliere tempi (coach = true).
// soloGare (genitore): niente tempi di allenamento
// scriveTest: l'atleta può salvare il suo test CSS (il coach sempre)
export default function SchedaProgressi({ atletaId, coach = false, soloGare = false, scriveTest = coach }) {
  const { puo } = useRegole()
  const daQuando = graficiDal(puo)
  const [punti, setPunti] = useState([])
  const [perCss, setPerCss] = useState([]) // tutti: il passo CSS non dipende dai grafici
  const [lavoro, setLavoro] = useState('')
  const [vasca, setVasca] = useState(25)
  const [distanza, setDistanza] = useState('')
  const [stile, setStile] = useState(TUTTI)
  const [dal, setDal] = useState('')
  const [al, setAl] = useState('')
  const [aperto, setAperto] = useState(false)
  // Scelta attuale, letta da carica() per capire se dopo un'eliminazione ha ancora tempi da mostrare
  const scelta = useRef(null)
  useEffect(() => { scelta.current = scelta.current && { distanza, stile } }, [distanza, stile])

  // nuova: { distanza, stile } del tempo appena aggiunto, da mostrare subito
  const carica = useCallback(async (nuova) => {
    const [{ data: a }, { data: g }] = await Promise.all([
      soloGare ? Promise.resolve({ data: [] }) : caricaTutto(() => supabase.from('allenamenti').select('*').eq('atleta_id', atletaId)),
      caricaTutto(() => supabase.from('gare').select('*').eq('atleta_id', atletaId)),
    ])
    const tutti = []
    ;(a || []).forEach((r) => {
      const secondi = [...(r.passaggi || []), r.tempo_totale].map(tempoInSecondi).filter((x) => x !== null)
      if (!secondi.length) return
      tutti.push({
        id: r.id, tabella: 'allenamenti', fonte: 'Allenamento', data: r.data_allenamento || (r.created_at || '').slice(0, 10),
        distanza: r.distanza, stile: r.stile, lavoro: r.tipo_lavoro || 'Altro', sec: Math.min(...secondi),
        nome: `${r.tipo_lavoro}${r.ripetizioni ? ` · ${r.ripetizioni}×${r.distanza} m` : ''}`,
      })
    })
    ;(g || []).forEach((r) => {
      const sec = tempoInSecondi(r.tempo)
      if (sec === null) return
      tutti.push({ id: r.id, tabella: 'gare', fonte: 'Gara', lavoro: GARE, data: r.data_gara, distanza: r.distanza, stile: r.stile, vasca: vascaDi(r), sec, nome: r.nome_gara })
    })
    const lista = tutti.filter((p) => !daQuando || p.data >= daQuando)
    setPerCss(tutti)
    setPunti(lista)
    // se l'atleta ha gare in una sola vasca, si parte da quella
    const vasche = new Set(lista.filter((p) => p.fonte === 'Gara').map((p) => p.vasca))
    if (vasche.size === 1) setVasca([...vasche][0])
    let prossima
    if (nuova) {
      // Il tempo appena aggiunto deve vedersi: niente filtri che lo nascondano
      prossima = { distanza: String(nuova.distanza), stile: nuova.stile }
      setLavoro(nuova.lavoro || GARE)
      setDal('')
      setAl('')
    } else {
      const cur = scelta.current
      const haTempi = cur && lista.some((p) => String(p.distanza) === cur.distanza && (cur.stile === TUTTI || p.stile === cur.stile))
      // Al primo caricamento (o se la scelta è rimasta vuota) si parte dalla distanza e dallo stile con più tempi
      prossima = haTempi ? cur : piuFrequente(lista)
    }
    scelta.current = prossima
    setDistanza(prossima.distanza)
    setStile(prossima.stile)
  }, [atletaId, soloGare, daQuando])

  useEffect(() => { carica() }, [carica])

  const distanze = useMemo(() => [...new Set(punti.map((p) => p.distanza))].sort((x, y) => x - y), [punti])
  // Stili standard + "Proprio stile" + eventuali altri stili presenti nei tempi salvati
  const stili = useMemo(() => [...new Set([...STILI_COACH, ...punti.map((p) => p.stile).filter(Boolean)])], [punti])
  const stessaProva = useMemo(
    () => punti.filter((p) => String(p.distanza) === distanza).filter((p) => stile === TUTTI || p.stile === stile),
    [punti, distanza, stile]
  )
  // I lavori con tempi in questa distanza e stile, dal più frequente; le gare in fondo
  const lavori = useMemo(() => {
    const n = {}
    stessaProva.forEach((p) => { if (p.lavoro !== GARE) n[p.lavoro] = (n[p.lavoro] || 0) + 1 })
    const ordine = Object.keys(n).sort((x, y) => n[y] - n[x] || x.localeCompare(y))
    if (stessaProva.some((p) => p.lavoro === GARE)) ordine.push(GARE)
    return ordine
  }, [stessaProva])
  // se il lavoro scelto non ha tempi qui, si passa a quello con più tempi
  useEffect(() => {
    if (lavori.length && lavoro !== INSIEME && !lavori.includes(lavoro)) setLavoro(lavori[0])
  }, [lavori, lavoro])
  const conGare = lavoro === GARE || lavoro === INSIEME
  const filtrati = useMemo(
    () =>
      stessaProva
        .filter((p) => lavoro === INSIEME || p.lavoro === lavoro)
        .filter((p) => p.fonte !== 'Gara' || p.vasca === vasca) // gare: una vasca alla volta
        .filter((p) => (!dal || p.data >= dal) && (!al || p.data <= al))
        .sort((x, y) => String(x.data).localeCompare(String(y.data))),
    [stessaProva, lavoro, vasca, dal, al]
  )
  const migliore = filtrati.length ? Math.min(...filtrati.map((p) => p.sec)) : null
  const dati = filtrati.map((p) => ({ data: formattaData(p.data), tempo: p.sec }))
  const scala = scalaTempi(dati.map((d) => d.tempo))

  async function togli(p) {
    if (!window.confirm(`Eliminare "${p.nome}" del ${new Date(p.data + 'T12:00:00').toLocaleDateString('it-IT')}?`)) return
    const { error } = await supabase.from(p.tabella).delete().eq('id', p.id)
    if (error) return window.alert('Non sono riuscito a eliminare: ' + error.message)
    carica()
  }

  return (
    <>
      {coach && (
        <>
          <button onClick={() => setAperto(!aperto)} className="w-full font-bold text-white bg-blue-600 rounded-2xl py-3.5 mb-3">
            {aperto ? 'Chiudi' : '+ Aggiungi tempo a questo atleta'}
          </button>
          {aperto && <NuovoTempo atletaId={atletaId} onSalvato={(nuova) => { if (nuova.vasca) setVasca(nuova.vasca); carica(nuova); setAperto(false) }} />}
        </>
      )}

      <FinoAQui dal={daQuando} />

      {/* il passo per gli allenamenti: per atleta e coach, non per il genitore */}
      {!soloGare && <PassoCss atletaId={atletaId} punti={perCss} puoScrivere={scriveTest} onSalvato={() => carica()} />}

      <div className="bg-white rounded-3xl p-5 mb-3 shadow-card">
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Distanza</ConEmoji></label>
            <select value={distanza} onChange={(e) => setDistanza(e.target.value)} className={CAMPO}>
              {distanze.length === 0 && <option value="">—</option>}
              {distanze.map((d) => <option key={d} value={d}>{d} m</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Stile</ConEmoji></label>
            <select value={stile} onChange={(e) => setStile(e.target.value)} className={CAMPO}>
              <option>{TUTTI}</option>
              {stili.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
        </div>
        <div className={conGare ? 'grid grid-cols-2 gap-3 mb-3' : 'mb-3'}>
          <div>
            <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Lavoro</ConEmoji></label>
            <select value={lavoro} onChange={(e) => setLavoro(e.target.value)} className={CAMPO}>
              {lavori.map((l) => <option key={l}>{l}</option>)}
              {lavori.length > 1 && <option>{INSIEME}</option>}
              {lavori.length === 0 && <option value="">—</option>}
            </select>
          </div>
          {conGare && (
            <div>
              <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Vasca delle gare</ConEmoji></label>
              <select value={vasca} onChange={(e) => setVasca(Number(e.target.value))} className={CAMPO}>
                {VASCHE.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
              </select>
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Dal</ConEmoji></label>
            <input type="date" value={dal} onChange={(e) => setDal(e.target.value)} className={CAMPO} />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Al</ConEmoji></label>
            <input type="date" value={al} onChange={(e) => setAl(e.target.value)} className={CAMPO} />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-3xl p-5 mb-3 shadow-card">
        {migliore !== null && (
          <>
            <p className="text-xs text-slate-500">Migliore in questo periodo</p>
            <p className="text-3xl font-extrabold text-blue-600 mb-2">{secondiInTempo(migliore)}</p>
          </>
        )}
        {dati.length >= 2 ? (
          <div style={{ width: '100%', height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              {/* margine e spazio ai lati: la prima e l'ultima data restano intere dentro il riquadro */}
              <LineChart data={dati} margin={{ top: 5, right: 16, bottom: 0, left: 0 }}>
                <XAxis dataKey="data" tick={{ fontSize: 12 }} padding={{ left: 14, right: 14 }} />
                <YAxis tick={{ fontSize: 11 }} width={62} domain={scala.domain} ticks={scala.tacche} interval={0} allowDataOverflow tickFormatter={secondiInTempo} />
                <Tooltip formatter={(v) => secondiInTempo(v)} />
                <Line type="monotone" dataKey="tempo" stroke="#2563eb" strokeWidth={3} dot={{ r: 4 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="text-sm text-slate-500 text-center py-8">Servono almeno due tempi con questi filtri<br />per mostrare il grafico.</p>
        )}
        <p className="text-xs text-slate-500 mt-1">Più la linea scende, più è veloce.{lavoro === INSIEME && lavori.length > 1 && ' Attenzione: stai mescolando lavori diversi.'}</p>
      </div>

      <div className="bg-white rounded-3xl p-5 shadow-card">
        <p className="text-sm text-slate-500 mb-2">Tempi dal più vecchio al più nuovo</p>
        {filtrati.length === 0 && <p className="text-sm text-slate-500 py-3">Nessun tempo con questi filtri.</p>}
        {filtrati.map((p) => (
          <div key={p.tabella + p.id} className="flex items-center justify-between border-t border-gray-100 py-3 text-sm gap-2">
            <div className="min-w-0">
              <p className="font-semibold truncate">{p.nome}</p>
              <p className="text-xs text-slate-500">
                {new Date(p.data + 'T12:00:00').toLocaleDateString('it-IT')} · {p.fonte} {p.stile ? `· ${p.stile}` : ''}{p.vasca ? ` · ${testoVasca(p.vasca)}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className={`font-extrabold ${p.sec === migliore ? 'text-blue-600' : ''}`}>{secondiInTempo(p.sec)}</span>
              {coach && <button onClick={() => togli(p)} aria-label="Elimina" className="text-red-500 text-lg">🗑</button>}
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

// Il coach sceglie lui cosa registrare: un tempo di gara oppure di un lavoro in allenamento
function NuovoTempo({ atletaId, onSalvato }) {
  const [tipo, setTipo] = useState('gara')
  const [data, setData] = useState(dataLocale())
  const [nome, setNome] = useState('')
  useTipiLavoro()
  const [lavoro, setLavoro] = useState(() => lavoriDaScegliere()[0] || TIPI_LAVORO[0])
  const [stile, setStile] = useState('Stile libero')
  const [distanza, setDistanza] = useState('100')
  const [vasca, setVasca] = useState(25)
  const [tempo, setTempo] = useState('')
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)

  async function salva() {
    setErrore('')
    const t = normalizzaTempo(tempo)
    if (!tempoValido(t)) return setErrore(ERRORE_TEMPO_BREVE)
    if (!(Number(distanza) >= 25)) return setErrore('La distanza deve essere da 25 metri in su.')
    if (!tempoPlausibile(t, distanza)) return setErrore(erroreTempoImpossibile(distanza))
    if (tipo === 'gara' && !nome.trim()) return setErrore('Scrivi il nome della gara.')
    setInvio(true)
    const { error } = tipo === 'gara'
      ? await supabase.from('gare').insert({ atleta_id: atletaId, nome_gara: nome.trim(), distanza: Number(distanza), stile, vasca, tempo: t, data_gara: data })
      : await supabase.from('allenamenti').insert({ atleta_id: atletaId, tipo_lavoro: lavoro, distanza: Number(distanza), ripetizioni: 1, stile, tempo_totale: t, data_allenamento: data })
    setInvio(false)
    if (error) return setErrore(eDoppione(error) ? messaggioDoppione({ distanza, stile, data_gara: data }) : 'Non sono riuscito a salvare: ' + error.message)
    onSalvato({ distanza: Number(distanza), stile, ...(tipo === 'gara' ? { vasca } : { lavoro }) })
  }

  return (
    <div className="bg-white rounded-3xl p-5 mb-3 shadow-card">
      <div className="grid grid-cols-2 gap-2 mb-3">
        {[['gara', '🏁 Gara'], ['allenamento', '🏊 Allenamento']].map(([k, n]) => (
          <button key={k} onClick={() => setTipo(k)}
            className={`rounded-xl py-2.5 text-sm font-semibold ${tipo === k ? 'bg-blue-600 text-white' : 'bg-gray-100 text-slate-600'}`}>{n}</button>
        ))}
      </div>
      <div className="mb-3"><SelettoreData etichetta="Data" valore={data} onChange={setData} /></div>
      {tipo === 'gara' ? (
        <>
          <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Nome gara</ConEmoji></label>
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Es. Trofeo Lombardia" className={CAMPO + ' mb-3'} />
          <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Vasca</ConEmoji></label>
          <select value={vasca} onChange={(e) => setVasca(Number(e.target.value))} className={CAMPO + ' mb-3'}>
            {VASCHE.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </>
      ) : (
        <>
          <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Lavoro</ConEmoji></label>
          <select value={lavoro} onChange={(e) => setLavoro(e.target.value)} className={CAMPO + ' mb-3'}>
            {lavoriDaScegliere({ tieni: lavoro }).map((t) => <option key={t}>{t}</option>)}
          </select>
        </>
      )}
      <div className="grid grid-cols-2 gap-3 mb-3">
        <div>
          <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Stile</ConEmoji></label>
          <select value={stile} onChange={(e) => setStile(e.target.value)} className={CAMPO}>
            {STILI.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Distanza (m)</ConEmoji></label>
          <input type="number" min="25" step="25" value={distanza} onChange={(e) => setDistanza(e.target.value)} className={CAMPO} />
        </div>
      </div>
      <div className="mb-3"><InputTempo etichetta="Tempo" value={tempo} onChange={setTempo} /></div>
      {errore && <p className="text-sm text-white bg-red-600 rounded-lg px-3 py-2 mb-3">{errore}</p>}
      <button onClick={salva} disabled={invio} className="w-full font-bold text-white bg-blue-600 disabled:bg-gray-300 rounded-2xl py-3">
        {invio ? 'Salvo…' : 'Salva tempo'}
      </button>
    </div>
  )
}
