import { Reorder, useDragControls } from 'framer-motion'
import { nomeCorto } from '../../lib/persone'

// Libero: tutti gli atleti in fila, il coach li trascina nell'ordine in cui partono. Chi non nuota si toglie.
export default function OrdinePartenza({ ordine, fuori, atleti, onCambia }) {
  const di = Object.fromEntries(atleti.map((a) => [a.id, a]))
  const sposta = (lista) => onCambia({ ordine: lista, fuori })
  const su = (k) => sposta(ordine.map((id, i) => (i === k - 1 ? ordine[k] : i === k ? ordine[k - 1] : id)))

  return (
    <section className="bg-white rounded-3xl p-4 mb-3 shadow-card" aria-label="Ordine di partenza">
      <h2 className="font-display text-lg font-extrabold">Ordine di partenza</h2>
      <p className="text-sm text-slate-500 mb-2">Trascina un atleta dalle righette per spostarlo.</p>
      <Reorder.Group axis="y" values={ordine} onReorder={sposta} as="ol">
        {ordine.map((id, k) => (
          <Riga key={id} id={id} numero={k + 1} nome={`${di[id].nome || ''} ${di[id].cognome || ''}`}
            onSu={k > 0 ? () => su(k) : null} onTogli={() => onCambia({ ordine: ordine.filter((x) => x !== id), fuori: [...fuori, id] })} />
        ))}
      </Reorder.Group>
      {fuori.length > 0 && (
        <>
          <p className="text-xs font-bold tracking-widest text-slate-500 uppercase mt-3 mb-2">Non cronometrati</p>
          <div className="flex flex-wrap gap-2">
            {fuori.map((id) => (
              <button key={id} type="button" onClick={() => onCambia({ ordine: [...ordine, id], fuori: fuori.filter((x) => x !== id) })}
                className="cliccabile min-h-[44px] rounded-full px-4 text-sm font-bold bg-bordo text-abisso">+ {nomeCorto(di[id], atleti)}</button>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

function Riga({ id, numero, nome, onSu, onTogli }) {
  const presa = useDragControls()
  return (
    <Reorder.Item value={id} dragListener={false} dragControls={presa}
      className="relative flex items-center gap-1 min-h-[52px] bg-white border-b border-slate-100 select-none">
      {/* si trascina solo dalle righette, così il resto della riga continua a far scorrere la pagina */}
      <span onPointerDown={(e) => { e.preventDefault(); presa.start(e) }} aria-hidden="true"
        className="w-11 h-11 flex items-center justify-center text-2xl text-slate-500 cursor-grab touch-none">≡</span>
      <span className="w-6 text-center font-display font-extrabold text-blue-600">{numero}</span>
      <span className="flex-1 min-w-0 truncate font-semibold">{nome}</span>
      {onSu && <button type="button" onClick={onSu} aria-label={`Fai partire prima ${nome}`} className="cliccabile w-11 h-11 rounded-xl text-blue-600 text-lg font-bold">↑</button>}
      <button type="button" onClick={onTogli} aria-label={`Non cronometrare ${nome}`} className="cliccabile w-11 h-11 rounded-xl text-slate-500 text-xl">×</button>
    </Reorder.Item>
  )
}
