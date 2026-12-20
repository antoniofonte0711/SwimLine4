import { scriviCronometro } from '../../lib/analisiVideo/vasche'

// Velocità calcolate dai punti noti (Via, muri, uscite, passaggi ai segni): per vasca e tratto per tratto,
// ognuna con il suo margine di errore. I punti scartati si vedono, con il motivo.

const n = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—')
const metri = (m) => `${n(m, m % 1 ? 1 : 0)} m`
const COLORE = { alta: 'text-green-300', media: 'text-amber-200', bassa: 'text-red-300' }
const NOME_TIPO = { via: 'Via', muro: 'muro', uscita: 'uscita', passaggio: 'segno' }

function Velocita({ m, piccola }) {
  if (!m) return <span className="text-white/50">—</span>
  return (
    <span className={piccola ? '' : 'text-base'}>
      <b>{n(m.v)}</b> <span className="text-white/60 text-xs">± {n(m.errore)} m/s</span>
    </span>
  )
}

export default function PannelloVelocita({ calcolo, vasca, onVai, onChiudi }) {
  const { vasche, tratti, scartati, massima, nuotoTotale, mediaTotale } = calcolo
  const vuoto = !tratti.length
  return (
    <div className="bg-abisso/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] text-white max-h-[65vh] overflow-y-auto">
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="font-display font-extrabold text-lg">Velocità</p>
        <button type="button" onClick={onChiudi} className="h-10 px-4 rounded-full bg-white/15 text-sm font-bold">Chiudi</button>
      </div>

      {vuoto && (
        <p className="text-sm text-white/80 mb-2">
          Servono almeno due punti: segna il Via, i tocchi del muro e, per la velocità di nuoto, l'uscita dall'acqua
          e i passaggi ai segni della corsia (5 m, 10 m, metà vasca…). Oppure carica il file del tracciamento.
        </p>
      )}

      {!vuoto && (
        <div className="grid grid-cols-3 gap-2 mb-3">
          <div className="bg-white/10 rounded-campo px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">Media gara</p>
            <p className="text-lg font-extrabold">{n(mediaTotale?.v)}</p>
          </div>
          <div className="bg-white/10 rounded-campo px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">A nuoto</p>
            <p className="text-lg font-extrabold">{n(nuotoTotale)}</p>
          </div>
          <div className="bg-white/10 rounded-campo px-3 py-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/60">Massima</p>
            <p className="text-lg font-extrabold">{n(massima?.v)}</p>
          </div>
        </div>
      )}

      {vasche.map((v) => (
        <div key={v.n} className="bg-white/10 rounded-campo px-3 py-2 mb-2 text-sm">
          <p className="font-bold mb-0.5">{v.n}ª vasca {v.tempo !== null && <span className="font-normal text-white/70">· {scriviCronometro(v.tempo)}</span>}</p>
          <p>Media della vasca: <Velocita m={v.media} piccola /></p>
          {v.subacquea && (
            <p>{v.subacquea.conTuffo ? 'Tuffo e subacquea' : 'Subacquea'}: {metri(v.subacquea.metri)} in {n(v.subacquea.secondi, 2)} s · <Velocita m={v.subacquea} piccola /></p>
          )}
          <p>
            A nuoto{v.nuoto ? ` (${metri(v.nuoto.daM)} → ${metri(v.nuoto.aM)})` : ''}: <Velocita m={v.nuoto} piccola />
            {v.nuoto?.conArrivo && <span className="text-white/60 text-xs"> · comprende l'arrivo al muro: segna l'ultimo segno prima del muro per toglierlo</span>}
          </p>
          {!v.nuoto && <p className="text-white/60 text-xs">Per la velocità di nuoto segna l'uscita dall'acqua e almeno un segno dopo.</p>}
        </div>
      ))}

      {!vuoto && (
        <>
          <p className="text-xs font-bold uppercase tracking-wider text-white/60 mt-3 mb-1">Tratto per tratto</p>
          <div className="flex flex-col gap-1 mb-2">
            {tratti.map((x) => {
              const vDa = Math.floor((x.daM + 1e-6) / vasca), vA = Math.floor((x.aM - 1e-6) / vasca)
              const daNella = x.daM - vDa * vasca, aNella = x.aM - vA * vasca
              return (
                <button key={x.daT} type="button" onClick={() => onVai(x.daT)}
                  className="flex items-center gap-2 bg-white/5 rounded-campo px-3 py-1.5 text-left text-sm">
                  <span className="flex-1">
                    <b>{metri(x.daM)} → {metri(x.aM)}</b> <span className="text-white/60 text-xs">{x.tipo} · {n(x.aT - x.daT, 2)} s{vDa === vA && vDa > 0 ? ` · ${vDa + 1}ª vasca ${metri(daNella)}→${metri(aNella)}` : ''}</span>
                  </span>
                  <Velocita m={x} piccola />
                  <span className={`text-[10px] font-bold uppercase ${COLORE[x.affidabilita]}`}>{x.affidabilita}</span>
                </button>
              )
            })}
          </div>
          <p className="text-[11px] text-white/60 mb-2">
            Ogni velocità è metri / secondi tra due punti di cui si sa dove si trova il nuotatore. Il ± è l'errore possibile:
            un fotogramma di troppo o un segno visto di sbieco. Sui tratti corti pesa di più.
          </p>
        </>
      )}

      {scartati.length > 0 && (
        <>
          <p className="text-xs font-bold uppercase tracking-wider text-amber-200 mt-2 mb-1">Punti non usati ({scartati.length})</p>
          {scartati.map((p) => (
            <button key={`${p.tipo}-${p.t}`} type="button" onClick={() => onVai(p.t)}
              className="w-full text-left bg-white/5 rounded-campo px-3 py-1.5 mb-1 text-sm">
              {NOME_TIPO[p.tipo]} a {metri(p.d)}, {scriviCronometro(p.t)} del video · <span className="text-amber-200">{p.motivo}</span>
            </button>
          ))}
        </>
      )}
    </div>
  )
}
