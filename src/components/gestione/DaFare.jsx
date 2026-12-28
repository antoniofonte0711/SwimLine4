import { useRegole } from '../../lib/regole'
import { cosaDaFare } from '../../lib/segreteria'
import { Scheda, Vuoto } from '../admin/ui'

// La pagina iniziale del gestionale: cosa resta in sospeso, squadra per squadra
export default function DaFare({ squadre, dati, onApri }) {
  const { puo } = useRegole()
  const elenco = squadre.map((s) => ({ s, cose: cosaDaFare(s, dati[s.id], undefined, puo('p_certificati')) })).filter((x) => x.cose.length > 0)
  return (
    <>
      <div>
        <h1 className="font-display text-[34px] font-extrabold leading-tight">Da fare</h1>
        <p className="text-slate-600">Quello che resta in sospeso nelle tue squadre.</p>
      </div>
      {elenco.length === 0 ? <Scheda><Vuoto titolo="Tutto a posto">Nessuna richiesta, certificato o presenza in sospeso.</Vuoto></Scheda> : (
        <div className="grid gap-5 xl:grid-cols-2 items-start">
          {elenco.map(({ s, cose }) => (
            <Scheda key={s.id} titolo={s.nome}>
              <ul>
                {cose.map((c) => (
                  <li key={c.id} className="border-t border-slate-100 first:border-t-0">
                    <button type="button" onClick={() => onApri(s.id, c.scheda, c.mese)} className="w-full min-h-[56px] py-2.5 px-2 -mx-2 rounded-xl text-left flex items-center gap-3 hover:bg-slate-50">
                      <span aria-hidden="true" className={`w-2.5 h-2.5 rounded-full shrink-0 ${c.urgente ? 'bg-red-600' : 'bg-blue-600'}`} />
                      <span className="min-w-0 mr-auto">
                        <b className="block">{c.titolo}</b>
                        {c.sotto && <span className="block text-sm text-slate-500">{c.sotto}</span>}
                      </span>
                      <span aria-hidden="true" className="text-slate-400 text-xl">›</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Scheda>
          ))}
        </div>
      )}
    </>
  )
}
