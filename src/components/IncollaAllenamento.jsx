import { useMemo, useState } from 'react'
import { coloreLavoro } from '../lib/lavori'
import { leggiAllenamento } from '../lib/leggiAllenamento'
import { giriSerie } from '../lib/pianoSquadra'
import EtichettaRip from './EtichettaRip'

const ESEMPIO = `Riscaldamento
400 sl

8x100 sl B1 rip 1'30
3 giri di 400-300-200 A2
200 sciolto`

// Il coach incolla o detta l'allenamento e vede subito i lavori riconosciuti; niente si aggiunge finché non lo dice lui.
export default function IncollaAllenamento({ onAggiungi }) {
  const [aperto, setAperto] = useState(false)
  const [testo, setTesto] = useState('')
  const { righe, avvisi, nonCapite } = useMemo(() => leggiAllenamento(testo), [testo])
  const metri = righe.reduce((s, r) => s + r.distanza * r.ripetizioni * giriSerie(r), 0)

  if (!aperto) {
    return (
      <button type="button" onClick={() => setAperto(true)}
        className="cliccabile w-full min-h-[48px] mb-3 font-display text-base font-extrabold text-blue-600 bg-schiuma border-2 border-dashed border-blue-200 rounded-3xl">
        ✏️ Incolla o detta
      </button>
    )
  }

  const chiudi = () => { setTesto(''); setAperto(false) }
  return (
    <section aria-label="Incolla o detta l'allenamento" className="bg-white rounded-3xl p-4 mb-3 shadow-card">
      <label htmlFor="testo-allenamento" className="block font-display text-lg font-extrabold text-abisso leading-tight">Incolla o detta</label>
      <p className="text-xs text-slate-500 mb-2">Una riga per lavoro. Per dettare tocca il microfono della tastiera.</p>
      <textarea id="testo-allenamento" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder={ESEMPIO} rows={6} maxLength={4000}
        autoFocus autoCapitalize="off" autoCorrect="off" spellCheck={false}
        className="w-full border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-base text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white" />

      <div aria-live="polite">
        {righe.length > 0 && (
          <ul className="mt-2">
            {righe.map((r, i) => {
              const inizioSerie = r.serie && righe[i - 1]?.serie?.id !== r.serie.id
              const suoi = avvisi.filter((a) => a.i === i)
              return (
                <li key={i} className={`py-2 border-b border-linea last:border-0 ${r.serie ? 'pl-3 border-l-4 border-l-blue-200' : ''}`}>
                  {inizioSerie && (
                    <p className="text-xs font-bold text-blue-700 mb-1">{r.serie.giri} giri{r.serie.recupero && ` · recupero ${r.serie.recupero}`}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <b className="text-[15px] text-abisso">{r.ripetizioni > 1 ? `${r.ripetizioni} × ` : ''}{r.distanza} {r.stile}</b>
                    <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md ${coloreLavoro(r.tipo_lavoro)}`}>{r.tipo_lavoro}</span>
                    <EtichettaRip lista={r.ripartenze || [r.ripartenza]} />
                  </div>
                  {r.note && <p className="text-[13px] text-slate-500 break-words">Nota: {r.note}</p>}
                  {suoi.map((a) => <p key={a.testo} className="mt-1 text-[13px] font-semibold text-amber-900 bg-amber-100 rounded-lg px-2 py-1">{a.testo}</p>)}
                </li>
              )
            })}
          </ul>
        )}
        {nonCapite.length > 0 && (
          <div className="mt-2 rounded-2xl bg-amber-100 text-amber-900 px-3 py-2 text-[13px]">
            <p className="font-bold">Non ho capito, quindi resta fuori:</p>
            {nonCapite.map((t, i) => <p key={i} className="break-words">{t}</p>)}
          </div>
        )}
      </div>

      <div className="flex gap-2 mt-3">
        <button type="button" onClick={chiudi} className="cliccabile min-h-[48px] px-4 rounded-2xl font-bold text-slate-600 bg-bordo">Annulla</button>
        <button type="button" disabled={!righe.length} onClick={() => { onAggiungi(righe); chiudi() }}
          className="cliccabile flex-1 min-h-[48px] rounded-2xl font-bold text-white bg-blue-600 disabled:opacity-40">
          {righe.length ? `Aggiungi ${righe.length === 1 ? '1 lavoro' : `${righe.length} lavori`} · ${metri.toLocaleString('it-IT')} m` : 'Aggiungi'}
        </button>
      </div>
    </section>
  )
}
