import { useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { calcolaCss, righeTest, storiaCss } from '../lib/css'
import { dataLocale, testoVasca } from '../lib/lavori'
import { ERRORE_TEMPO_BREVE, normalizzaTempo, secondiInTempo, tempoInSecondi, tempoValido } from '../lib/tempo'
import InputTempo from './InputTempo'
import SelettoreData from './SelettoreData'

const DISTANZE = [50, 100, 200, 400]
const giorno = (d) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })
const velocita = (ms) => ms.toFixed(2).replace('.', ',')

function daDove(c) {
  const tempi = `400 in ${secondiInTempo(c.t400)}, 200 in ${secondiInTempo(c.t200)}`
  return c.fonte === 'test' ? `Test del ${giorno(c.data)}: ${tempi}` : `Stima dalle gare, ${testoVasca(c.vasca)} (${giorno(c.data)}): ${tempi}`
}

// Passo CSS (Critical Swim Speed): il ritmo che l'atleta regge a lungo. Chiusa è una riga sola col numero;
// aperta spiega a cosa serve, dà i passaggi da tenere e fa inserire il test (400 + 200 a tutta).
// punti = tutti i tempi della scheda Progressi; puoScrivere = può salvare un test.
export default function PassoCss({ atletaId, punti, puoScrivere, onSalvato }) {
  const [aperta, setAperta] = useState(false)
  const [test, setTest] = useState(false)
  const storia = useMemo(() => storiaCss(punti), [punti])
  const css = storia[0]

  return (
    <div className="bg-white rounded-3xl p-5 mb-3 shadow-card">
      <button type="button" onClick={() => setAperta(!aperta)} aria-expanded={aperta} className="cliccabile w-full min-h-[44px] flex items-center justify-between gap-3 text-left">
        <span className="min-w-0">
          <span className="block font-bold">Passo CSS</span>
          <span className="block text-xs text-slate-500">Il ritmo che si regge a lungo, a stile libero</span>
        </span>
        <span className="shrink-0 flex items-center gap-3">
          {css
            ? <span className="text-right"><b className="block text-xl font-extrabold text-blue-600 leading-tight">{secondiInTempo(css.passo)}</b><span className="block text-xs text-slate-500">ogni 100 m</span></span>
            : <span className="text-sm font-semibold text-blue-600">Calcola</span>}
          <span aria-hidden="true" className={`text-2xl font-bold text-sky-400 transition-transform ${aperta ? 'rotate-90' : ''}`}>›</span>
        </span>
      </button>

      {aperta && (
        <div className="mt-3 border-t border-gray-100 pt-3">
          {css ? (
            <>
              <p className="text-xs text-slate-500">{daDove(css)}. Sono {velocita(css.ms)} metri al secondo.</p>
              <div className="grid grid-cols-4 gap-2 mt-3">
                {DISTANZE.map((m) => (
                  <div key={m} className="bg-bordo rounded-2xl py-2 text-center">
                    <p className="text-xs text-slate-500">{m} m</p>
                    <p className="text-[15px] font-bold tabular-nums">{secondiInTempo(css.passo * m / 100)}</p>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3 mt-3 text-sm">
                <p><b className="block">Più piano di così</b><span className="text-slate-500">Base aerobica: metri lunghi e tranquilli.</span></p>
                <p><b className="block">Più forte di così</b><span className="text-slate-500">Ripetute: tratti brevi con recupero.</span></p>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">
              Serve un test: 400 e 200 a stile libero, tutti e due a tutta.
              {!puoScrivere && ' Lo può inserire il coach.'}
            </p>
          )}

          {storia.length > 1 && (
            <div className="mt-4">
              <p className="text-xs text-slate-500 mb-1">Le volte prima</p>
              {storia.slice(1, 6).map((c) => (
                <div key={`${c.fonte}-${c.data}-${c.vasca || ''}-${c.t400}`} className="flex items-center justify-between border-t border-gray-100 py-2 text-sm gap-2">
                  <span className="text-slate-500">{giorno(c.data)} · {c.fonte === 'test' ? 'test' : `gare, ${testoVasca(c.vasca)}`}</span>
                  <b className="tabular-nums">{secondiInTempo(c.passo)}</b>
                </div>
              ))}
            </div>
          )}

          {puoScrivere && (test
            ? <NuovoTest atletaId={atletaId} punti={punti} onChiudi={() => setTest(false)} onSalvato={() => { setTest(false); onSalvato() }} />
            : (
              <button type="button" onClick={() => setTest(true)} className="cliccabile w-full min-h-[44px] mt-4 rounded-xl text-sm font-bold text-blue-600 bg-schiuma">
                Inserisci un test
              </button>
            ))}
        </div>
      )}
    </div>
  )
}

function NuovoTest({ atletaId, punti, onChiudi, onSalvato }) {
  const oggi = dataLocale()
  const [data, setData] = useState(oggi)
  const [t400, setT400] = useState('')
  const [t200, setT200] = useState('')
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)

  const tempi = [t400, t200].map(normalizzaTempo)
  const completi = tempi.every(tempoValido)
  const esito = completi ? calcolaCss(...tempi.map(tempoInSecondi)) : null

  async function salva() {
    setErrore('')
    if (!completi) return setErrore(ERRORE_TEMPO_BREVE)
    if (esito.errore) return setErrore(esito.errore)
    setInvio(true)
    const { error } = await supabase.from('allenamenti').upsert(righeTest({ atletaId, data, t400: tempi[0], t200: tempi[1], punti }))
    setInvio(false)
    if (error) return setErrore('Non sono riuscito a salvare: ' + error.message)
    onSalvato()
  }

  return (
    <div className="mt-4 border-t border-gray-100 pt-3">
      <p className="text-sm text-slate-500 mb-3">Nella stessa vasca: prima i 400, poi i 200 quando hai recuperato bene. Tutti e due a tutta.</p>
      <div className="mb-3"><SelettoreData etichetta="Data" valore={data} onChange={(d) => setData(d > oggi ? oggi : d)} /></div>
      <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
        <InputTempo etichetta="Tempo dei 400" value={t400} onChange={(t) => { setErrore(''); setT400(t) }} vuotoOk />
        <InputTempo etichetta="Tempo dei 200" value={t200} onChange={(t) => { setErrore(''); setT200(t) }} vuotoOk />
      </div>
      <p aria-live="polite" className="text-sm mt-3 min-h-[20px]">
        {esito?.errore && !errore && <span className="text-stato-errore">{esito.errore}</span>}
        {esito && !esito.errore && <>Passo CSS: <b className="text-blue-600">{secondiInTempo(esito.passo)}</b> ogni 100 m</>}
      </p>
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-lg px-3 py-2 mt-2">{errore}</p>}
      <div className="grid grid-cols-2 gap-2 mt-3">
        <button type="button" onClick={onChiudi} className="min-h-[44px] rounded-2xl font-bold text-slate-600 bg-bordo">Annulla</button>
        <button type="button" onClick={salva} disabled={invio} className="min-h-[44px] rounded-2xl font-bold text-white bg-blue-600 disabled:bg-gray-300">{invio ? 'Salvo…' : 'Salva il test'}</button>
      </div>
    </div>
  )
}
