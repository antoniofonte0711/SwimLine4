import { useEffect, useRef, useState } from 'react'

// "Togli" in Impostazioni: prima "vuoi togliere?", poi (solo per un atleta, e solo al primo coach o all'admin)
// "vuoi cancellare anche i tempi?".
// Chiudere la finestra (No, Annulla, Esc, tocco fuori) non cambia niente.
export default function FinestraTogli({ nome, squadra, chiediTempi, onTogli, onChiudi }) {
  const [passo, setPasso] = useState(1)
  const prudente = useRef(null) // il tasto che non fa danni ha sempre il cursore
  const apertoIl = useRef(0)

  useEffect(() => { prudente.current?.focus() }, [passo])
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onChiudi() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onChiudi])

  function si() {
    if (!chiediTempi) return onTogli(false)
    apertoIl.current = Date.now()
    setPasso(2)
  }
  // un doppio tocco su "Sì" della prima domanda non deve cancellare niente
  function cancella() {
    if (Date.now() - apertoIl.current > 600) onTogli(true)
  }

  const tasto = 'cliccabile w-full min-h-[48px] rounded-2xl font-bold px-4'
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-abisso/60" onClick={onChiudi}>
      <div role="dialog" aria-modal="true" aria-labelledby="togli-titolo" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm max-h-full overflow-y-auto bg-white rounded-[28px] p-6 text-center shadow-[0_24px_60px_rgba(4,26,77,0.35)]">
        <h2 id="togli-titolo" className="font-display text-[22px] font-extrabold text-abisso leading-tight">
          {passo === 1 ? `Vuoi togliere ${nome} dalla squadra?` : 'Vuoi cancellare anche i tempi?'}
        </h2>
        {passo === 1 ? (
          <>
            <p className="text-sm text-slate-600 mt-2">Squadra {squadra}{!chiediTempi && '. I suoi dati restano salvati.'}</p>
            <div className="mt-5 space-y-2">
              <button type="button" onClick={si} className={`${tasto} bg-blue-600 text-white`}>Sì</button>
              <button type="button" ref={prudente} onClick={onChiudi} className={`${tasto} bg-slate-100 text-slate-700`}>No</button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-600 mt-2">
              Se li cancelli, di <b className="text-abisso">{nome}</b> spariscono <b className="text-red-600">per sempre</b>: tempi,
              gare (anche quelle future, con i riscaldamenti), allenamenti extra, presenze, punti e premi.
              I file dei video restano in archivio.
            </p>
            <div className="mt-5 space-y-2">
              <button type="button" ref={prudente} onClick={() => onTogli(false)} className={`${tasto} bg-blue-600 text-white`}>No, tienili</button>
              <button type="button" onClick={cancella} className={`${tasto} bg-red-600 text-white`}>Sì, cancella tutto</button>
              <button type="button" onClick={onChiudi} className={`${tasto} text-slate-600`}>Annulla: resta in squadra</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
