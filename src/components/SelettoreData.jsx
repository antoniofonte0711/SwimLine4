import { useState } from 'react'
import { createPortal } from 'react-dom'
import { dataLocale, formattaGiorno } from '../lib/lavori'
import Quadratini, { useEtichette } from './Quadratini'
import { useCarosello, STILE_PISTA } from '../lib/useCarosello'
import ConEmoji from './ConEmoji'

const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre']
const INTEST = ['L', 'M', 'M', 'G', 'V', 'S', 'D']

// Un mese del calendario: sempre 6 righe, così scorrendo da un mese all'altro l'altezza non salta
function MeseGriglia({ anno, mese, valore, oggi, squadraEtichette, onScegli, attivo }) {
  const vuote = (new Date(anno, mese, 1).getDay() + 6) % 7 // settimana che parte da lunedì
  const giorniMese = new Date(anno, mese + 1, 0).getDate()
  const celle = [...Array(vuote).fill(null), ...Array.from({ length: giorniMese }, (_, i) => i + 1)]
  while (celle.length < 42) celle.push(null)
  const iso = (g) => dataLocale(new Date(anno, mese, g, 12))
  const etichette = useEtichette(squadraEtichette, iso(1), iso(giorniMese))
  return (
    <div className="shrink-0 basis-full w-full" aria-hidden={!attivo || undefined}>
      <p className="font-bold text-center h-10 leading-10 mb-3">{MESI[mese]} {anno}</p>
      <div className="grid grid-cols-7 text-center text-xs text-slate-500 mb-1">
        {INTEST.map((l, i) => <span key={i}>{l}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {celle.map((g, i) => {
          if (!g) return <span key={i} className={squadraEtichette ? 'min-h-[56px]' : 'h-10'} />
          const d = iso(g)
          const scelto = d === valore
          if (squadraEtichette) {
            const lista = etichette[d] || []
            return (
              <button key={i} onClick={() => onScegli(d)} aria-pressed={scelto} tabIndex={attivo ? undefined : -1}
                aria-label={[formattaGiorno(d), ...lista.map((x) => x.testo)].join(', ')}
                className="min-w-0 min-h-[56px] flex flex-col items-center gap-0.5 pb-1 rounded-xl">
                <span className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-sm font-medium ${
                  scelto ? 'bg-blue-600 text-white' : d === oggi ? 'bg-blue-50 text-blue-600 font-bold' : 'text-gray-700'
                }`}>{g}</span>
                <Quadratini lista={lista} max={2} />
              </button>
            )
          }
          return (
            <button key={i} onClick={() => onScegli(d)} tabIndex={attivo ? undefined : -1}
              className={`h-10 rounded-full text-sm font-medium ${
                scelto ? 'bg-blue-600 text-white' : d === oggi ? 'bg-blue-50 text-blue-600 font-bold' : 'text-gray-700'
              }`}>{g}</button>
          )
        })}
      </div>
    </div>
  )
}

// Calendario a schermo intero (foglio dal basso): i mesi scorrono col dito (o con le frecce), oggi evidenziato, qualsiasi data.
// squadraEtichette (solo coach): sotto ogni giorno la categoria dell'allenamento e "Gara"
export function CalendarioFoglio({ valore, onScegli, onChiudi, squadraEtichette }) {
  const base = new Date((valore || dataLocale()) + 'T12:00:00')
  const [anno, setAnno] = useState(base.getFullYear())
  const [mese, setMese] = useState(base.getMonth())
  const oggi = dataLocale()

  const vaiMese = (n) => {
    const d = new Date(anno, mese + n, 1)
    setAnno(d.getFullYear())
    setMese(d.getMonth())
  }
  const { pista, gestori, vai } = useCarosello(vaiMese)
  const scegli = (d) => { onScegli(d); onChiudi() }

  // Portale su <body>: il calendario resta sempre al centro dello schermo,
  // anche se la pagina sotto ha margini o spostamenti laterali
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40" onClick={onChiudi}>
      <div className="w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto bg-white rounded-3xl p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}>
        <div className="relative">
          <button onClick={() => vai(-1)} aria-label="Mese precedente" className="absolute left-0 top-0 z-10 w-10 h-10 rounded-full bg-blue-50 text-blue-600 text-xl font-bold">‹</button>
          <button onClick={() => vai(1)} aria-label="Mese successivo" className="absolute right-0 top-0 z-10 w-10 h-10 rounded-full bg-blue-50 text-blue-600 text-xl font-bold">›</button>
          <div className="overflow-hidden">
            <div ref={pista} style={STILE_PISTA} {...gestori}>
              {[-1, 0, 1].map((k) => {
                const d = new Date(anno, mese + k, 1)
                return <MeseGriglia key={`${d.getFullYear()}-${d.getMonth()}`} anno={d.getFullYear()} mese={d.getMonth()} valore={valore} oggi={oggi}
                  squadraEtichette={squadraEtichette} onScegli={scegli} attivo={k === 0} />
              })}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 mt-4">
          <button onClick={() => { onScegli(oggi); onChiudi() }} className="font-bold text-blue-600 bg-blue-50 rounded-2xl py-3">Oggi</button>
          <button onClick={onChiudi} className="font-bold text-slate-600 bg-gray-100 rounded-2xl py-3">Chiudi</button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// Sostituisce il vecchio campo data: un pulsante con la data scelta che apre il calendario
export default function SelettoreData({ valore, onChange, etichetta = 'Data' }) {
  const [aperto, setAperto] = useState(false)
  return (
    <>
      <label className="block text-xs text-slate-500 mb-1"><ConEmoji testo={etichetta} /></label>
      <button type="button" onClick={() => setAperto(true)}
        className="w-full flex items-center justify-between border border-gray-200 bg-gray-50 rounded-xl px-3 py-2.5 text-left">
        <span className="capitalize leading-snug">{formattaGiorno(valore)}</span>
        <span aria-hidden className="shrink-0 ml-1">📅</span>
      </button>
      {aperto && <CalendarioFoglio valore={valore} onScegli={onChange} onChiudi={() => setAperto(false)} />}
    </>
  )
}
