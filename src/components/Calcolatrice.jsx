import { useEffect, useRef, useState } from 'react'
import { calcola, differenza, distanzaTesto, leggiTempo, PASSO, t, tempiDeiGiri } from '../lib/calcolatrice'

const MEMORIA = 'swimline4-calcolatrice'
const leggiMemoria = () => {
  try {
    const m = JSON.parse(localStorage.getItem(MEMORIA) || '{}')
    return { tempi: Array.isArray(m.tempi) ? m.tempi.filter((x) => typeof x === 'number' && x > 0) : [], modo: m.modo === 'progressivo' ? 'progressivo' : 'giro' }
  } catch { return { tempi: [], modo: 'giro' } }
}

// Il disegno della calcolatrice, per il pallino in alto accanto al "?"
export function IconaCalcolatrice({ className = 'w-5 h-5' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="2.5" width="14" height="19" rx="2.5" />
      <rect x="8" y="5.5" width="8" height="3.5" rx="0.8" />
      <path d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 16.5h.01M12 16.5h.01M15.5 16.5h.01" strokeWidth="2.6" />
    </svg>
  )
}

// La calcolatrice dei tempi: scrivi ogni 50 e ti dice distanza, tempo totale, media e passaggi.
// Per coach, atleta e genitore; i tempi restano sul telefono (non vanno nella banca dati).
export default function Calcolatrice({ onChiudi }) {
  const [{ tempi, modo }, setStato] = useState(leggiMemoria)
  const [testo, setTesto] = useState('')
  const [errore, setErrore] = useState('')
  const campo = useRef(null)
  const chiudi = useRef(null)

  useEffect(() => { localStorage.setItem(MEMORIA, JSON.stringify({ tempi, modo })) }, [tempi, modo])
  useEffect(() => {
    campo.current?.focus()
    const tasto = (e) => { if (e.key === 'Escape') onChiudi() }
    window.addEventListener('keydown', tasto)
    return () => window.removeEventListener('keydown', tasto)
  }, [onChiudi])

  const { giri, errore: erroreGiri } = tempiDeiGiri(tempi, modo)
  const r = erroreGiri ? null : calcola(giri)
  const prossimo = (tempi.length + 1) * PASSO

  function aggiungi(valore = testo) {
    const sec = leggiTempo(valore)
    if (sec === null) {
      setErrore('Non capisco questo tempo. Scrivilo così: 30,5 · 3050 · 30 alto · 1\'02"30')
      return campo.current?.focus()
    }
    if (modo === 'progressivo' && tempi.length && sec <= tempi[tempi.length - 1]) {
      setErrore(`Il passaggio ai ${prossimo} m deve essere più alto di ${t(tempi[tempi.length - 1])}.`)
      return campo.current?.focus()
    }
    if (tempi.length >= 60) return setErrore('Al massimo 60 tempi (3 km).')
    setStato((s) => ({ ...s, tempi: [...s.tempi, sec] }))
    setTesto('')
    setErrore('')
    campo.current?.focus()
  }
  // basso / e mezzo / alto: si aggiungono al numero intero scritto ("30" + alto = 30"80)
  function gergo(parola) {
    const base = testo.trim()
    if (!/^\d{1,2}$/.test(base) && !/^\d{1,2}'\d{1,2}$/.test(base)) {
      setErrore(`Scrivi prima i secondi interi (es. 30), poi tocca "${parola}".`)
      return campo.current?.focus()
    }
    aggiungi(`${base} ${parola}`)
  }
  const togli = (i) => setStato((s) => ({ ...s, tempi: s.tempi.filter((_, k) => k !== i) }))
  const ripeti = () => {
    if (!tempi.length) return
    // "come l'ultimo": nei passaggi progressivi aggiunge un altro 50 uguale all'ultimo
    const ultimo = giri[giri.length - 1]
    const nuovo = modo === 'progressivo' ? Math.round((tempi[tempi.length - 1] + ultimo) * 100) / 100 : tempi[tempi.length - 1]
    setStato((s) => ({ ...s, tempi: [...s.tempi, nuovo] }))
  }
  // cambiando modo i tempi già scritti si convertono, così il risultato non cambia
  function cambiaModo(m) {
    if (m === modo) return
    let nuovi = tempi
    if (!erroreGiri) {
      if (m === 'progressivo') { let s = 0; nuovi = giri.map((g) => (s = Math.round((s + g) * 100) / 100)) }
      else nuovi = giri
    }
    setStato({ tempi: nuovi, modo: m })
    setErrore('')
    campo.current?.focus() // si continua a scrivere subito, senza toccare di nuovo il campo
  }
  const azzera = () => { if (window.confirm('Cancellare tutti i tempi scritti?')) { setStato((s) => ({ ...s, tempi: [] })); setErrore('') } }

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/40" onClick={onChiudi}>
      <div role="dialog" aria-modal="true" aria-labelledby="titolo-calcolatrice"
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 mb-1">
          <div>
            <p className="text-xs font-bold tracking-widest text-slate-500 uppercase">Calcolatrice</p>
            <h2 id="titolo-calcolatrice" className="font-display text-2xl font-extrabold text-abisso">I tuoi tempi</h2>
          </div>
          <button ref={chiudi} type="button" onClick={onChiudi} aria-label="Chiudi la calcolatrice"
            className="w-11 h-11 shrink-0 -mr-2 rounded-full text-slate-500 hover:bg-bordo flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <p className="text-[15px] text-slate-600 mb-3">Scrivi il tempo di ogni 50: ti dico quanta distanza hai fatto e in quanto tempo.</p>

        <div className="grid grid-cols-2 gap-1.5 bg-bordo rounded-2xl p-1.5 mb-3" role="group" aria-label="Che tempi scrivi">
          {[['giro', 'Ogni 50 da solo'], ['progressivo', 'Passaggi del cronometro']].map(([k, n]) => (
            <button key={k} type="button" aria-pressed={modo === k} onClick={() => cambiaModo(k)}
              className={`min-h-[44px] rounded-xl text-sm font-bold ${modo === k ? 'bg-blue-600 text-white' : 'text-slate-600'}`}>{n}</button>
          ))}
        </div>
        <p className="text-xs text-slate-500 -mt-1 mb-3">
          {modo === 'giro' ? 'Es. 30"50, 30"80, 31"00: ogni tempo è un 50.' : 'Es. 30"50, 1\'01"30, 1\'32"30: il tempo che segna il cronometro a ogni 50.'}
        </p>

        <form onSubmit={(e) => { e.preventDefault(); aggiungi() }}>
          <label htmlFor="calc-tempo" className="block text-sm font-bold text-abisso mb-1">
            {modo === 'giro' ? `${tempi.length + 1}° 50` : `Passaggio ai ${prossimo} m`}
          </label>
          <div className="flex gap-2">
            <input id="calc-tempo" ref={campo} value={testo} onChange={(e) => { setTesto(e.target.value); setErrore('') }}
              inputMode="decimal" autoComplete="off" placeholder={modo === 'giro' ? 'Es. 30,5' : 'Es. 1\'01"30'}
              aria-invalid={!!errore} aria-describedby={errore ? 'calc-errore' : undefined}
              className={`flex-1 min-w-0 min-h-[52px] border bg-bordo rounded-2xl px-4 font-display text-2xl font-extrabold text-abisso focus:outline-none focus:ring-2 focus:bg-white ${errore ? 'border-red-400 focus:ring-red-300' : 'border-slate-200 focus:ring-blue-400'}`} />
            <button type="submit" className="shrink-0 min-h-[52px] px-5 rounded-2xl bg-blue-600 text-white font-display text-lg font-extrabold">Aggiungi</button>
          </div>
        </form>
        <div className="flex flex-wrap gap-2 mt-2">
          {[['basso', ',2'], ['mezzo', ',5'], ['alto', ',8']].map(([p, d]) => (
            <button key={p} type="button" onClick={() => gergo(p)}
              className="cliccabile min-h-[44px] px-3.5 rounded-full bg-schiuma text-blue-700 text-sm font-bold">
              {p === 'mezzo' ? 'e mezzo' : p} <span className="font-semibold text-blue-500">{d}</span>
            </button>
          ))}
          {tempi.length > 0 && (
            <button type="button" onClick={ripeti} className="cliccabile min-h-[44px] px-3.5 rounded-full bg-bordo text-slate-600 text-sm font-bold">
              Come l'ultimo
            </button>
          )}
        </div>
        {errore && <p id="calc-errore" role="alert" className="text-sm text-red-600 mt-2">{errore}</p>}
        {erroreGiri && <p role="alert" className="text-sm text-red-600 mt-2">{erroreGiri}</p>}

        {r && (
          <>
            <div className="mt-4 rounded-3xl bg-blue-600 text-white p-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold tracking-widest text-blue-100 uppercase">Hai fatto</p>
                  <p className="font-display text-4xl font-extrabold leading-none mt-1">{distanzaTesto(r.distanza)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold tracking-widest text-blue-100 uppercase">In</p>
                  <p className="font-display text-4xl font-extrabold leading-none mt-1" aria-live="polite">{t(r.totale)}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-3 text-sm">
                <p className="bg-white/15 rounded-xl px-3 py-2"><span className="block text-blue-100 text-xs font-semibold">Media al 50</span><b className="text-base">{t(r.media)}</b></p>
                {giri.length > 1 && <p className="bg-white/15 rounded-xl px-3 py-2"><span className="block text-blue-100 text-xs font-semibold">Più veloce / più lento</span><b className="text-base">{t(r.veloce)} / {t(r.lento)}</b></p>}
              </div>
              {r.meta && (
                <p className="text-sm text-blue-50 mt-2">
                  Prima metà {t(r.meta.prima)}, seconda {t(r.meta.seconda)}:{' '}
                  <b>{r.meta.differenza > 0 ? `sei calato di ${t(r.meta.differenza)}` : r.meta.differenza < 0 ? `sei andato più forte di ${t(-r.meta.differenza)}` : 'tenuto uguale'}</b>
                </p>
              )}
            </div>

            <div className="mt-3">
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs font-bold tracking-widest text-slate-500 uppercase">Passaggi</p>
                <button type="button" onClick={azzera} className="cliccabile min-h-[44px] px-2 text-sm font-bold text-red-600">Ricomincia</button>
              </div>
              <table className="w-full text-[15px]">
                <thead>
                  <tr className="text-xs text-slate-500 text-left">
                    <th className="font-semibold py-1">Metri</th>
                    <th className="font-semibold py-1">Questo 50</th>
                    <th className="font-semibold py-1">Passaggio</th>
                    <th className="sr-only">Togli</th>
                  </tr>
                </thead>
                <tbody>
                  {r.passaggi.map((p, i) => {
                    const cento = r.cento.find((c) => c.metri === p.metri)
                    const segno = giri.length > 1 && (p.giro === r.veloce ? 'text-green-700' : p.giro === r.lento ? 'text-red-600' : '')
                    return (
                      <tr key={i} className="border-t border-slate-100">
                        <td className="py-1.5 font-bold text-abisso">{p.metri}</td>
                        <td className={`py-1.5 font-semibold ${segno}`}>
                          {t(p.giro)}
                          {i > 0 && <span className="ml-1.5 text-xs text-slate-500">{differenza(Math.round((p.giro - giri[i - 1]) * 100) / 100)}</span>}
                        </td>
                        <td className="py-1.5 font-semibold text-slate-700">
                          {t(p.progressivo)}
                          {cento && <span className="block text-xs text-slate-500">100: {t(cento.tempo)}</span>}
                        </td>
                        <td className="py-1 text-right">
                          <button type="button" onClick={() => togli(i)} aria-label={`Togli il tempo dei ${p.metri} metri`}
                            className="w-11 h-11 rounded-full text-slate-400 hover:bg-bordo hover:text-red-600 text-lg font-bold">×</button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <p className="text-xs text-slate-500 mt-2">In verde il 50 più veloce, in rosso il più lento. I tempi restano su questo telefono.</p>
            </div>
          </>
        )}
        {!r && !erroreGiri && (
          <p className="text-sm text-slate-500 bg-bordo rounded-2xl px-4 py-3 mt-4">
            Puoi scrivere anche come a bordo vasca: <b>30 alto</b> (30"80), <b>30 e mezzo</b> (30"50), <b>30 basso</b> (30"20). Oppure scrivi 30 e tocca il tasto.
          </p>
        )}
      </div>
    </div>
  )
}
