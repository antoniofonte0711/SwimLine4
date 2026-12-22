import { useEffect, useRef, useState } from 'react'
import InputTempo from '../InputTempo'
import { finito, iniziata } from '../../lib/cronometro'
import { STILI } from '../../lib/lavori'
import { normalizzaTempo, tempoValido } from '../../lib/tempo'

const AZIONE = 'cliccabile min-h-[48px] rounded-2xl px-4 text-sm font-bold'

// I tempi di un atleta nel lavoro: si correggono, si aggiunge un arrivo perso, si salta una ripetizione o lo si toglie dal lavoro
export default function SchedaTempi({ corsia, id, nome, aScelta, stile, onStile, onTempo, onSalta, onEsce, onRientra, onChiudi }) {
  const a = corsia.atleti[id]
  const [bozza, setBozza] = useState({})
  const chiudi = useRef(null)
  useEffect(() => {
    chiudi.current?.focus()
    const esc = (e) => { if (e.key === 'Escape') onChiudi() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onChiudi])

  const caselle = corsia.passi.flatMap((p, i) => p.tratti.map((t) => ({
    chiave: t.chiave,
    nome: `${i + 1}ª · ${t.a - t.da} m${p.tratti.length > 1 || t.da > 0 || t.a < p.distanza ? ` (da ${t.da} a ${t.a})` : ''}${p.giro ? ` · giro ${p.giro}` : ''}`,
  })))
  const cambia = (chiave, v) => {
    setBozza((b) => ({ ...b, [chiave]: v }))
    const t = normalizzaTempo(v)
    // si tiene appena è un tempo intero; un testo a metà resta solo nella casella
    if (!t || (t === v && tempoValido(t))) onTempo(chiave, t)
  }

  return (
    <div className="fixed inset-0 z-[70] bg-black/40 flex items-end sm:items-center justify-center" onClick={onChiudi}>
      <div role="dialog" aria-modal="true" aria-label={`Tempi di ${nome}`} onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] p-4 pb-[max(env(safe-area-inset-bottom),1rem)]">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="font-display text-xl font-extrabold truncate">{nome}</h2>
          <button ref={chiudi} type="button" onClick={onChiudi} className={`${AZIONE} bg-blue-600 text-white`}>Chiudi</button>
        </div>
        {!iniziata(corsia) && <p className="text-sm text-slate-500 py-4">I tempi compaiono qui dopo il VIA della corsia.</p>}
        {aScelta && iniziata(corsia) && (
          <label className="block mb-3 text-sm font-bold text-slate-600">Stile nuotato
            <select value={stile} onChange={(e) => onStile(e.target.value)} className="mt-1 w-full min-h-[46px] rounded-xl border border-slate-200 bg-white px-3 text-[15px] font-semibold text-abisso">
              {STILI.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        )}
        {iniziata(corsia) && (
          <div className="flex flex-wrap gap-2 mb-3">
            {!finito(corsia, id) && <button type="button" onClick={onSalta} className={`${AZIONE} bg-schiuma text-blue-600`}>Salta la {a.passo + 1}ª</button>}
            {a.fuori
              ? <button type="button" onClick={onRientra} className={`${AZIONE} bg-schiuma text-blue-600`}>Fallo rientrare</button>
              : !finito(corsia, id) && <button type="button" onClick={onEsce} className={`${AZIONE} bg-red-50 text-red-600`}>Esce dal lavoro</button>}
          </div>
        )}
        <div className="grid grid-cols-2 gap-x-3 gap-y-3">
          {iniziata(corsia) && caselle.map((c) => (
            <InputTempo key={c.chiave} etichetta={c.nome} vuotoOk value={bozza[c.chiave] ?? a.tempi[c.chiave] ?? ''} onChange={(v) => cambia(c.chiave, v)} />
          ))}
        </div>
      </div>
    </div>
  )
}
