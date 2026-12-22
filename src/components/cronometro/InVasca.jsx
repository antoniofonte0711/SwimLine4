import { useCallback, useEffect, useState } from 'react'
import { contoRovescia, corsiaFinita, iniziata, prossimaPartenza, prossimoVia } from '../../lib/cronometro'
import { usePreferenze } from '../../lib/preferenze'
import SchedaTempi from './SchedaTempi'
import TastoAtleta from './TastoAtleta'

const PICCOLO = 'cliccabile min-h-[44px] rounded-xl px-3 text-sm font-bold bg-schiuma text-blue-600'

// Il cronometro a schermo intero, da usare a bordo vasca. corsie: { numero: corsia } del lavoro scelto.
export default function InVasca({
  titolo, blocchi, blocco, onBlocco, corsie, nomi, aScelta, stile, stileDi, onStile, onStileDi,
  onVia, onTocca, onRitarda, onFerma, onAzione, onAnnulla, annullabile, salvataggio, onSalva, onChiudi,
}) {
  const [ora, setOra] = useState(Date.now)
  const [vista, setVista] = useState(null) // null = tutte le corsie
  const [scheda, setScheda] = useState(null) // { n, id }
  const [pref] = usePreferenze()
  const chiudiScheda = useCallback(() => setScheda(null), [])

  useEffect(() => {
    const t = setInterval(() => setOra(Date.now()), 100)
    return () => clearInterval(t)
  }, [])
  // Lo schermo resta acceso; se il coach cambia app il telefono toglie il blocco, quindi al ritorno si richiede
  useEffect(() => {
    let blocco
    const chiedi = () => {
      if (pref.schermoAcceso && document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((b) => { blocco = b }).catch(() => {})
    }
    chiedi()
    document.addEventListener('visibilitychange', chiedi)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('visibilitychange', chiedi)
      blocco?.release?.()
      document.body.style.overflow = ''
    }
  }, [pref.schermoAcceso])

  const numeri = Object.keys(corsie)
  const libero = numeri.some((n) => corsie[n].libero) // una sola fila, senza VIA né ripartenze
  const visibili = vista && corsie[vista] ? [vista] : numeri
  const ferme = numeri.filter((n) => !iniziata(corsie[n]))
  const tocca = (n, id, t) => {
    if (pref.vibrazione) navigator.vibrate?.(30)
    onTocca(n, id, t)
  }

  return (
    <div className="fixed inset-0 z-[60] bg-white flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]" role="dialog" aria-modal="true" aria-label="Cronometro">
      <header className="px-3 pt-3 pb-2 border-b border-linea">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-center gap-2">
            <button type="button" onClick={onChiudi} aria-label="Chiudi il cronometro" className="cliccabile w-11 h-11 shrink-0 rounded-2xl bg-bordo text-2xl leading-none">×</button>
            {blocchi.length > 1 ? (
              <select aria-label="Lavoro" value={blocco} onChange={(e) => onBlocco(Number(e.target.value))}
                className="flex-1 min-w-0 min-h-[44px] rounded-2xl bg-bordo px-3 font-display text-lg font-extrabold text-abisso">
                {blocchi.map((t, i) => <option key={i} value={i}>{i + 1}. {t}</option>)}
              </select>
            ) : <p className="flex-1 min-w-0 truncate font-display text-lg font-extrabold">{titolo}</p>}
          </div>
          {aScelta && (
            <label className="mt-2 flex items-center gap-2 text-sm font-semibold text-slate-600">Stile nuotato
              <select value={stile} onChange={(e) => onStile(e.target.value)} className="min-h-[44px] rounded-xl bg-bordo px-3 font-bold text-abisso">
                {['Stile libero', 'Dorso', 'Rana', 'Farfalla', 'Misti'].map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
          )}
          {numeri.length > 1 && (
            <div className="mt-2 flex gap-2 overflow-x-auto" role="group" aria-label="Corsie da vedere">
              {[null, ...numeri].map((n) => (
                <button key={n ?? 'tutte'} type="button" aria-pressed={vista === n} onClick={() => setVista(n)}
                  className={`cliccabile shrink-0 min-h-[44px] rounded-full px-4 text-sm font-bold ${vista === n ? 'bg-blue-600 text-white' : 'bg-schiuma text-blue-600'}`}>
                  {n ? `Corsia ${n}` : 'Tutte'}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-3 py-3">
        <div className="max-w-5xl mx-auto">
          {!libero && ferme.length > 1 && !vista && (
            <button type="button" onClick={() => onVia(ferme)} className="cliccabile w-full min-h-[60px] mb-3 rounded-2xl bg-blue-600 text-white font-display text-xl font-extrabold">
              VIA a tutte le corsie
            </button>
          )}
          {visibili.map((n) => {
            const c = corsie[n]
            const j = prossimoVia(c)
            const dopo = prossimaPartenza(c, ora)
            const finita = corsiaFinita(c)
            return (
              <section key={n} aria-label={libero ? 'Atleti' : `Corsia ${n}`} className="mb-5">
                {!libero && <div className="flex items-center justify-between gap-2 mb-2 min-h-[44px]">
                  <h2 className="font-display text-lg font-extrabold">Corsia {n}</h2>
                  <p className="text-sm font-semibold text-slate-600 text-right tabular-nums" >
                    {finita ? 'Finito' : dopo ? <>{dopo.passo + 1}ª partenza tra <b className="text-abisso">{contoRovescia(dopo.tra)}</b></>
                      : j < 0 ? 'Ultima ripetizione' : iniziata(c) ? 'La prossima parte col via' : ''}
                  </p>
                </div>}
                {!libero && !finita && (j >= 0 || dopo) && (
                  <div className="flex flex-wrap gap-2 mb-2">
                    {j >= 0 && (
                      <button type="button" onClick={() => onVia([n])} className="cliccabile flex-1 min-h-[56px] rounded-2xl bg-blue-600 text-white font-display text-xl font-extrabold">
                        VIA{j > 0 && ` ${j + 1}ª`}
                      </button>
                    )}
                    {dopo && <button type="button" onClick={() => onRitarda(n, 10)} className={PICCOLO}>+10" recupero</button>}
                    {dopo && <button type="button" onClick={() => onFerma(n)} className={PICCOLO}>Ferma le ripartenze</button>}
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {c.ordine.map((id, k) => (
                    <TastoAtleta key={id} corsia={c} id={id} nome={(libero ? `${k + 1}. ` : '') + (nomi[id] || 'Atleta')} ora={ora}
                      onTocca={(x, t) => tocca(n, x, t)} onScheda={(x) => setScheda({ n, id: x })} />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      </div>

      <footer className="border-t border-linea px-3 py-2">
        <div className="max-w-5xl mx-auto flex items-center gap-2">
          <button type="button" onClick={onAnnulla} disabled={!annullabile} className="cliccabile shrink-0 min-h-[52px] rounded-2xl px-4 bg-bordo font-bold disabled:opacity-40">↶ Annulla</button>
          <p role="status" className={`flex-1 min-w-0 text-[13px] leading-snug font-semibold ${salvataggio.errore ? 'text-red-600' : 'text-slate-600'}`}>{salvataggio.testo}</p>
          {salvataggio.quanti > 0 && (
            <button type="button" onClick={onSalva} disabled={salvataggio.inCorso} className="cliccabile shrink-0 min-h-[52px] rounded-2xl px-5 bg-blue-600 text-white font-bold disabled:opacity-60">Salva</button>
          )}
        </div>
      </footer>

      {scheda && corsie[scheda.n]?.atleti[scheda.id] && (
        <SchedaTempi key={`${blocco}-${scheda.n}-${scheda.id}`} corsia={corsie[scheda.n]} id={scheda.id} nome={nomi[scheda.id] || 'Atleta'}
          aScelta={aScelta} stile={stileDi(scheda.n, scheda.id)} onStile={(s) => onStileDi(scheda.n, scheda.id, s)}
          onTempo={(k, t) => onAzione(scheda.n, 'tempo', scheda.id, k, t)}
          onSalta={() => onAzione(scheda.n, 'salta', scheda.id)} onEsce={() => onAzione(scheda.n, 'esce', scheda.id)}
          onRientra={() => onAzione(scheda.n, 'rientra', scheda.id)} onChiudi={chiudiScheda} />
      )}
    </div>
  )
}
