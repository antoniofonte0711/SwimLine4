import { useRef } from 'react'
import { contoRovescia, rientro, statoAtleta, tempoCorrente } from '../../lib/cronometro'

const COLORI = {
  attesa: 'bg-bordo text-abisso', pronto: 'bg-bordo text-abisso',
  nuota: 'bg-blue-600 text-white', oltre: 'bg-amber-400 text-black', ritardo: 'bg-amber-400 text-black',
  finito: 'bg-green-100 text-green-700', fuori: 'bg-slate-100 text-slate-500',
}

// Il tasto di un atleta: si tocca quando arriva. L'ora è quella in cui il dito tocca lo schermo, ma vale solo se il dito
// si alza senza scorrere la pagina. Si usa il puntatore e non il click perché due atleti possono arrivare insieme
// (il click del secondo dito il telefono non lo manda).
export default function TastoAtleta({ corsia, id, nome, ora, onTocca, onScheda }) {
  const giu = useRef(null)
  const a = rientro(corsia, id, ora)
  const { stato, da, tra } = statoAtleta(corsia, id, ora)
  const passo = corsia.passi[a.passo]
  const totale = corsia.passi.length
  const meta = passo && passo.tocchi.length > 1 ? passo.tocchi[a.tocchi.length] : null

  const grande = stato === 'nuota' || stato === 'oltre' ? tempoCorrente(da) : a.ultimo || '–'
  const sotto = {
    attesa: corsia.libero ? 'tocca: parte' : 'aspetta il via',
    pronto: `parte tra ${contoRovescia(tra)}`,
    nuota: meta ? `tocca ai ${meta} m` : corsia.libero ? 'tocca: arriva' : passo?.nota || '',
    oltre: 'oltre la ripartenza',
    ritardo: 'riparte? Tocca',
    finito: 'finito', fuori: 'fuori dal lavoro',
  }[stato]

  const alza = (e) => {
    const g = giu.current
    giu.current = null
    if (!g || g.id !== e.pointerId || Math.hypot(e.clientX - g.x, e.clientY - g.y) > 14) return
    onTocca(id, g.ora)
  }
  return (
    <div className={`relative rounded-2xl select-none ${COLORI[stato]}`}>
      <button type="button" aria-label={`${nome}: ${sotto || 'arrivo'}`}
        onPointerDown={(e) => { giu.current = { id: e.pointerId, x: e.clientX, y: e.clientY, ora: Date.now() } }}
        onPointerUp={alza} onPointerCancel={() => { giu.current = null }}
        onClick={(e) => { if (e.detail === 0) onTocca(id, Date.now()) }} // solo tastiera e lettori di schermo
        onContextMenu={(e) => e.preventDefault()}
        className="w-full min-h-[92px] rounded-2xl pl-3 pr-10 py-2 text-left active:scale-[0.97] transition [touch-action:manipulation]">
        <span className="block font-bold text-[15px] truncate">{nome}</span>
        <span className="block font-display text-[26px] leading-tight font-extrabold tabular-nums">{grande}</span>
        <span className="block text-xs font-semibold truncate">
          {stato !== 'finito' && stato !== 'fuori' && `${Math.min(a.passo + 1, totale)}/${totale}`}{sotto && stato !== 'finito' && stato !== 'fuori' ? ' · ' : ''}{sotto}
        </span>
      </button>
      <button type="button" onClick={() => onScheda(id)} aria-label={`Tempi di ${nome}`}
        className="absolute top-0 right-0 w-11 h-11 rounded-2xl text-xl font-extrabold leading-none">⋯</button>
    </div>
  )
}
