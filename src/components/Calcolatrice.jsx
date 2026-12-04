import { useEffect, useRef, useState } from 'react'
import { calcola, distanzaTesto, leggiTempo, PASSO, t, tempiDeiGiri } from '../lib/calcolatrice'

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

// Colori dei tasti, come le calcolatrici dei telefoni: numeri grigio scuro, funzioni grigio chiaro, azioni arancioni
const TASTO = {
  numero: 'bg-[#333333] text-white active:bg-[#737373]',
  funzione: 'bg-[#a5a5a5] text-black active:bg-[#d9d9d9]',
  azione: 'bg-[#ff9f0a] text-white active:bg-[#fcc78d]',
}

// Il carattere delle calcolatrici dei telefoni: sottile e pulito (quello di sistema, su iPhone è quello di Apple)
const CARATTERE = { fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Helvetica, Arial, sans-serif' }

// acceso: il tasto arancione appena premuto diventa bianco con la scritta arancione, come "+" sulla calcolatrice
function Tasto({ tipo = 'numero', onClick, etichetta, largo = false, piccolo = false, acceso = false, children }) {
  const premi = () => {
    try { navigator.vibrate?.(8) } catch { /* telefoni senza vibrazione */ }
    onClick()
  }
  return (
    <button type="button" onClick={premi} aria-label={etichetta}
      className={`${acceso ? 'bg-white text-[#ff9f0a]' : TASTO[tipo]} ${largo ? 'col-span-2 justify-start pl-[11%]' : 'aspect-square justify-center'} rounded-full flex items-center select-none touch-manipulation transition-colors duration-200 active:duration-0 ${piccolo ? 'text-[17px] font-medium leading-tight tracking-tight' : 'text-[36px] font-normal'}`}>
      {children}
    </button>
  )
}

// La calcolatrice dei tempi, fatta come la calcolatrice del telefono: scrivi ogni 50 con i tasti
// e in alto vedi distanza, tempo totale e la striscia dei passaggi.
// Per coach, atleta e genitore; i tempi restano sul telefono (non vanno nella banca dati).
export default function Calcolatrice({ onChiudi }) {
  const [{ tempi, modo }, setStato] = useState(leggiMemoria)
  const [testo, setTesto] = useState('')
  const [errore, setErrore] = useState('')
  const [acceso, setAcceso] = useState(false) // +50 appena premuto
  const striscia = useRef(null)
  const dito = useRef(null) // dove è partito il dito sullo schermo (strisciare = cancella una cifra)
  const chiudi = useRef(null)

  useEffect(() => { localStorage.setItem(MEMORIA, JSON.stringify({ tempi, modo })) }, [tempi, modo])
  // l'ultimo tempo scritto sempre in vista, come lo scontrino che scorre
  useEffect(() => { striscia.current?.scrollTo({ top: striscia.current.scrollHeight }) }, [tempi])

  const { giri, errore: erroreGiri } = tempiDeiGiri(tempi, modo)
  const r = erroreGiri ? null : calcola(giri)
  const prossimo = (tempi.length + 1) * PASSO

  function aggiungi(valore = testo) {
    if (!valore) return setErrore(tempi.length ? '' : 'Scrivi il tempo del primo 50, poi tocca +50.')
    const sec = leggiTempo(valore)
    if (sec === null) return setErrore('Non capisco questo tempo: prova 30,5 oppure 1\'02,3')
    if (modo === 'progressivo' && tempi.length && sec <= tempi[tempi.length - 1]) {
      return setErrore(`Il passaggio ai ${prossimo} m deve essere più alto di ${t(tempi[tempi.length - 1])}.`)
    }
    if (tempi.length >= 60) return setErrore('Al massimo 60 tempi (3 km).')
    setStato((s) => ({ ...s, tempi: [...s.tempi, sec] }))
    setTesto('')
    setErrore('')
    setAcceso(true)
    setTimeout(() => setAcceso(false), 260)
  }
  // basso / e mezzo / alto: si aggiungono ai secondi interi scritti ("30" + alto = 30"80) e il 50 entra subito
  function gergo(parola) {
    if (!/^\d{1,2}$/.test(testo) && !/^\d{1,2}'\d{2}$/.test(testo)) return setErrore(`Scrivi prima i secondi interi (es. 30), poi "${parola}".`)
    aggiungi(`${testo} ${parola}`)
  }
  function scrivi(c) {
    setErrore('')
    setTesto((x) => {
      if (x.length >= 8) return x
      if (c === ',') return x.includes(',') ? x : (x || '0') + ','
      if (c === "'") return x.includes("'") || x.includes(',') || !/^\d{1,2}$/.test(x) ? x : x + "'"
      return x + c
    })
  }
  // ⌫: toglie l'ultima cifra; se non stai scrivendo niente, toglie l'ultimo 50
  function cancella() {
    setErrore('')
    if (testo) return setTesto((x) => x.slice(0, -1))
    setStato((s) => ({ ...s, tempi: s.tempi.slice(0, -1) }))
  }
  // C cancella quello che stai scrivendo; AC ricomincia da capo
  function azzera() {
    setErrore('')
    if (testo) return setTesto('')
    if (tempi.length && window.confirm('Cancellare tutti i tempi scritti?')) setStato((s) => ({ ...s, tempi: [] }))
  }
  const togli = (i) => setStato((s) => ({ ...s, tempi: s.tempi.filter((_, k) => k !== i) }))
  const ripeti = () => {
    if (!tempi.length) return setErrore('Non c\'è ancora un 50 da ripetere.')
    const ultimo = giri[giri.length - 1]
    const nuovo = modo === 'progressivo' ? Math.round((tempi[tempi.length - 1] + ultimo) * 100) / 100 : tempi[tempi.length - 1]
    setStato((s) => ({ ...s, tempi: [...s.tempi, nuovo] }))
    setErrore('')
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
  }

  // anche dalla tastiera del computer: numeri, virgola, ', Invio = +50, ⌫, Esc chiude
  const azioni = useRef({})
  azioni.current = { scrivi, aggiungi, cancella, azzera }
  useEffect(() => {
    chiudi.current?.focus()
    const tasto = (e) => {
      if (e.key === 'Escape') return onChiudi()
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const a = azioni.current
      if (/^\d$/.test(e.key)) a.scrivi(e.key)
      else if (e.key === ',' || e.key === '.') a.scrivi(',')
      else if (e.key === "'" || e.key === ':') a.scrivi("'")
      else if (e.key === 'Enter' || e.key === '+') a.aggiungi()
      else if (e.key === 'Backspace') a.cancella()
      else if (e.key === 'Delete') a.azzera()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', tasto)
    return () => window.removeEventListener('keydown', tasto)
  }, [onChiudi])

  const schermo = testo || (r ? t(r.totale) : '0')
  const misura = schermo.length > 8 ? 'text-[52px]' : schermo.length > 6 ? 'text-[66px]' : 'text-[84px]'
  const sopra = testo
    ? (modo === 'giro' ? `${tempi.length + 1}° 50` : `Passaggio ai ${prossimo} m`)
    : r ? `Totale · ${distanzaTesto(r.distanza)}` : (modo === 'giro' ? 'Tempo del primo 50' : 'Passaggio ai 50 m')
  // mentre scrivi: in grigio il conto ("2'03"10 +") e il risultato che avrai toccando +50
  const inArrivo = testo ? leggiTempo(testo) : null
  const conto = testo && r && modo === 'giro' ? `${t(r.totale)} +` : ''
  const anteprima = inArrivo === null ? ''
    : modo === 'giro' ? `= ${t((r?.totale || 0) + inArrivo)}`
    : `= ${t(inArrivo - (tempi[tempi.length - 1] || 0))} questo 50`
  const inizioDito = (e) => { dito.current = e.clientX }
  const fineDito = (e) => {
    if (dito.current !== null && Math.abs(e.clientX - dito.current) > 40) cancella()
    dito.current = null
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/50" onClick={onChiudi}>
      <div role="dialog" aria-modal="true" aria-label="Calcolatrice dei tempi"
        style={CARATTERE}
        className="w-full sm:max-w-[400px] h-[100dvh] max-h-[100dvh] sm:h-[800px] sm:max-h-[92vh] bg-black text-white sm:rounded-[40px] flex flex-col px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2">
          <div role="group" aria-label="Che tempi scrivi" className="flex bg-[#1c1c1e] rounded-full p-1 text-[13px] font-semibold">
            {[['giro', 'Ogni 50'], ['progressivo', 'Cronometro']].map(([k, n]) => (
              <button key={k} type="button" aria-pressed={modo === k} onClick={() => cambiaModo(k)}
                className={`min-h-[36px] px-3.5 rounded-full ${modo === k ? 'bg-[#636366] text-white' : 'text-[#8e8e93]'}`}>{n}</button>
            ))}
          </div>
          <button ref={chiudi} type="button" onClick={onChiudi} aria-label="Chiudi la calcolatrice"
            className="w-11 h-11 rounded-full bg-[#1c1c1e] text-[#d1d1d6] flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>

        {/* la striscia dei passaggi: scorre come lo storico della calcolatrice */}
        <div ref={striscia} className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden mt-2 flex flex-col">
          <div className="mt-auto">
            {r?.passaggi.map((p, i) => {
              const colore = giri.length > 1 && (p.giro === r.veloce ? 'text-[#30d158]' : p.giro === r.lento ? 'text-[#ff6961]' : 'text-[#d1d1d6]')
              const cento = r.cento.find((c) => c.metri === p.metri)
              return (
                <div key={i} className="flex items-center gap-2 text-[15px] tabular-nums leading-tight">
                  <span className="w-14 text-[#8e8e93]">{p.metri} m</span>
                  <span className={`w-16 font-semibold ${colore || 'text-[#d1d1d6]'}`}>{t(p.giro)}</span>
                  <span className="flex-1 text-right text-[#8e8e93]">{cento && <span className="mr-2 text-[12px]">100: {t(cento.tempo)}</span>}{t(p.progressivo)}</span>
                  <button type="button" onClick={() => togli(i)} aria-label={`Togli il tempo dei ${p.metri} metri`}
                    className="w-9 h-9 shrink-0 rounded-full text-[#636366] text-lg">×</button>
                </div>
              )
            })}
            {!r && !erroreGiri && (
              <p className="text-[14px] text-[#8e8e93] text-right leading-snug pb-1">
                Scrivi 30, poi <b className="text-[#ff9f0a]">alto</b> = 30"80. Oppure 30,5 e <b className="text-[#ff9f0a]">+50</b>.
              </p>
            )}
          </div>
        </div>

        {/* lo schermo: si striscia col dito per cancellare l'ultima cifra, come sulla calcolatrice */}
        <div className="text-right pt-1 select-none touch-pan-y" onPointerDown={inizioDito} onPointerUp={fineDito} onPointerCancel={() => { dito.current = null }}>
          <p className="text-[13px] text-[#8e8e93] tabular-nums min-h-[18px]">
            {r && giri.length > 1 && !testo && <>Media {t(r.media)}{r.meta && ` · 2ª metà ${r.meta.differenza > 0 ? '+' : r.meta.differenza < 0 ? '−' : '±'}${t(Math.abs(r.meta.differenza))}`}</>}
            {testo && sopra}
          </p>
          <p className="text-[26px] font-light text-[#8e8e93] tabular-nums leading-tight min-h-[32px] truncate">{testo ? conto : sopra}</p>
          <p aria-live="polite" className={`${misura} font-extralight leading-[1] tracking-[-0.02em] tabular-nums truncate`}>{schermo}</p>
          <p role="alert" className="min-h-[22px] text-[15px] leading-tight mt-0.5 tabular-nums">
            {errore || erroreGiri
              ? <span className="text-[#ff9f0a]">{errore || erroreGiri}</span>
              : <span className="text-[#8e8e93]">{anteprima}</span>}
          </p>
        </div>

        {/* i tasti */}
        <div className="grid grid-cols-4 gap-[14px] mt-2 w-full max-w-[360px] mx-auto">
          <Tasto tipo="funzione" onClick={azzera} etichetta={testo ? 'Cancella il tempo che stai scrivendo' : 'Ricomincia da capo'}>{testo ? 'C' : 'AC'}</Tasto>
          <Tasto tipo="funzione" onClick={cancella} etichetta={testo ? 'Cancella una cifra' : 'Togli l\'ultimo 50'}>
            <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M9 5h11v14H9l-6-7z" /><path d="m12 9 5 6m0-6-5 6" strokeLinecap="round" /></svg>
          </Tasto>
          <Tasto tipo="funzione" piccolo onClick={() => scrivi("'")} etichetta="Minuti"><span className="text-[19px]">min</span></Tasto>
          <Tasto tipo="azione" piccolo onClick={() => gergo('basso')} etichetta="Basso, più 2 decimi">basso</Tasto>
          {['7', '8', '9'].map((n) => <Tasto key={n} onClick={() => scrivi(n)}>{n}</Tasto>)}
          <Tasto tipo="azione" piccolo onClick={() => gergo('mezzo')} etichetta="E mezzo, più 5 decimi">e mezzo</Tasto>
          {['4', '5', '6'].map((n) => <Tasto key={n} onClick={() => scrivi(n)}>{n}</Tasto>)}
          <Tasto tipo="azione" piccolo onClick={() => gergo('alto')} etichetta="Alto, più 8 decimi">alto</Tasto>
          {['1', '2', '3'].map((n) => <Tasto key={n} onClick={() => scrivi(n)}>{n}</Tasto>)}
          <Tasto tipo="azione" piccolo onClick={ripeti} etichetta="Ripeti l'ultimo 50">ripeti</Tasto>
          <Tasto largo onClick={() => scrivi('0')}>0</Tasto>
          <Tasto onClick={() => scrivi(',')} etichetta="Virgola">,</Tasto>
          <Tasto tipo="azione" acceso={acceso} onClick={() => aggiungi()} etichetta="Aggiungi il 50">
            <span className="text-[26px] font-medium tracking-tight">+50</span>
          </Tasto>
        </div>
      </div>
    </div>
  )
}
