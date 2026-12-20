import { useState } from 'react'
import { scriviCronometro } from '../../lib/analisiVideo/vasche'

// Punti proposti dal file del tracciamento: il coach va al momento, controlla e sceglie quali tenere.

const NOME = { via: 'Via', muro: 'Tocca il muro', uscita: 'Esce dall\'acqua', passaggio: 'Passa il segno' }
const n1 = (v) => v.toFixed(v % 1 ? 1 : 0).replace('.', ',')

export default function PannelloProposte({ proposte, avvisi, scarto, onScarto, onVai, onAggiungi, onChiudi }) {
  const [scelte, setScelte] = useState(() => new Set(proposte.map((p) => p.id)))
  const [testoScarto, setTestoScarto] = useState(String(scarto).replace('.', ','))
  const cambia = (id) => setScelte((s) => { const x = new Set(s); if (x.has(id)) x.delete(id); else x.add(id); return x })
  return (
    <div className="bg-abisso/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] text-white max-h-[65vh] overflow-y-auto">
      <div className="flex items-center justify-between gap-2 mb-1">
        <p className="font-display font-extrabold text-lg">Punti dal tracciamento</p>
        <button type="button" onClick={onChiudi} className="h-10 px-4 rounded-full bg-white/15 text-sm font-bold">Annulla</button>
      </div>
      <p className="text-[12px] text-white/70 mb-2">Tocca "Vai" per vedere il momento nel video: se non torna, togli la spunta e segnalo tu a mano.</p>
      {avvisi.map((a) => <p key={a} className="text-[13px] text-amber-200 mb-1">{a}</p>)}
      <label className="flex items-center gap-2 text-sm mb-2">
        Il file parte dal secondo
        <input type="text" inputMode="decimal" value={testoScarto}
          onChange={(e) => setTestoScarto(e.target.value)}
          onBlur={() => { const v = Number(testoScarto.replace(',', '.')); if (Number.isFinite(v)) onScarto(v); else setTestoScarto(String(scarto).replace('.', ',')) }}
          className="w-20 h-9 rounded-campo bg-white text-abisso px-2 font-bold" aria-label="Secondo del video da cui parte il file" />
        del video
      </label>
      <div className="flex flex-col gap-1.5 mb-3">
        {proposte.map((p) => (
          <div key={p.id} className="flex items-center gap-2 bg-white/10 rounded-campo px-3 py-2">
            <input type="checkbox" checked={scelte.has(p.id)} onChange={() => cambia(p.id)} className="w-5 h-5 accent-blue-500" aria-label={`Usa ${NOME[p.tipo]} a ${scriviCronometro(p.t)}`} />
            <span className="flex-1 text-sm">
              <b>{NOME[p.tipo]}{p.tipo === 'uscita' || p.tipo === 'passaggio' ? ` · ${n1(p.m)} m` : ''}</b> a {scriviCronometro(p.t)}
              <span className="block text-[11px] text-white/60">{p.nota}</span>
            </span>
            <button type="button" onClick={() => onVai(p.t)} className="h-9 px-3 rounded-full bg-white text-abisso text-sm font-bold">Vai</button>
          </div>
        ))}
      </div>
      <button type="button" disabled={!scelte.size} onClick={() => onAggiungi(proposte.filter((p) => scelte.has(p.id)))}
        className="w-full h-11 rounded-full bg-blue-500 text-sm font-bold disabled:opacity-50">
        Aggiungi {scelte.size} punti alla scheda
      </button>
    </div>
  )
}
