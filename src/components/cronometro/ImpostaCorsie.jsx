import { useState } from 'react'
import { DISTACCHI, MAX_CORSIE } from '../../lib/cronometro'
import { nomeCorto } from '../../lib/persone'

const CHIP = 'cliccabile min-h-[44px] rounded-full px-4 text-sm font-bold'

// Chi nuota in quale corsia e in che ordine parte. Si tocca un nome e va in fondo alla corsia scelta.
export default function ImpostaCorsie({ dati, atleti, onCambia }) {
  const [scelta, setScelta] = useState(0)
  const { corsie, distacco } = dati
  const corsia = corsie[scelta] || []
  const messi = new Set(corsie.flat())
  const liberi = atleti.filter((a) => !messi.has(a.id))
  const di = Object.fromEntries(atleti.map((a) => [a.id, a]))
  const presenti = corsia.filter((id) => di[id]) // chi oggi non c'è resta in memoria ma non si vede
  const cambiaCorsia = (lista) => onCambia({ ...dati, corsie: corsie.map((c, i) => (i === scelta ? lista : c)) })
  const su = (id) => {
    const prima = presenti[presenti.indexOf(id) - 1]
    cambiaCorsia(corsia.map((x) => (x === id ? prima : x === prima ? id : x)))
  }

  return (
    <section className="bg-white rounded-3xl p-4 mb-3 shadow-card" aria-label="Corsie">
      <h2 className="font-display text-lg font-extrabold mb-2">Chi nuota dove</h2>
      <div className="flex flex-wrap gap-2 mb-3" role="group" aria-label="Corsia">
        {corsie.map((c, i) => (
          <button key={i} type="button" aria-pressed={i === scelta} onClick={() => setScelta(i)}
            className={`${CHIP} ${i === scelta ? 'bg-blue-600 text-white' : 'bg-schiuma text-blue-600'}`}>
            Corsia {i + 1} · {c.filter((id) => di[id]).length}
          </button>
        ))}
        {corsie.length < MAX_CORSIE && (
          <button type="button" onClick={() => { onCambia({ ...dati, corsie: [...corsie, []] }); setScelta(corsie.length) }}
            className={`${CHIP} border border-blue-300 text-blue-600`}>+ Corsia</button>
        )}
      </div>

      {presenti.length === 0
        ? <p className="text-sm text-slate-500 mb-3">Tocca i nomi qui sotto nell'ordine in cui partono.</p>
        : (
          <ol className="mb-3 divide-y divide-slate-100">
            {presenti.map((id, k) => (
              <li key={id} className="flex items-center gap-2 min-h-[48px]">
                <span className="w-7 text-center font-display font-extrabold text-blue-600">{k + 1}</span>
                <span className="flex-1 min-w-0 truncate font-semibold">{di[id].nome} {di[id].cognome}</span>
                {k > 0 && <button type="button" onClick={() => su(id)} aria-label={`Fai partire prima ${di[id].nome}`} className="cliccabile w-11 h-11 rounded-xl text-blue-600 text-lg font-bold">↑</button>}
                <button type="button" onClick={() => cambiaCorsia(corsia.filter((x) => x !== id))} aria-label={`Togli ${di[id].nome} dalla corsia`} className="cliccabile w-11 h-11 rounded-xl text-slate-500 text-xl">×</button>
              </li>
            ))}
          </ol>
        )}
      {corsie.length > 1 && presenti.length === 0 && scelta === corsie.length - 1 && (
        <button type="button" onClick={() => { onCambia({ ...dati, corsie: corsie.slice(0, -1) }); setScelta(scelta - 1) }}
          className="cliccabile min-h-[44px] mb-2 text-sm font-bold text-red-600">Togli la corsia {corsie.length}</button>
      )}

      {liberi.length > 0 && (
        <>
          <p className="text-xs font-bold tracking-widest text-slate-500 uppercase mb-2">Da mettere in corsia</p>
          <div className="flex flex-wrap gap-2">
            {liberi.map((a) => (
              <button key={a.id} type="button" onClick={() => cambiaCorsia([...corsia, a.id])}
                className={`${CHIP} bg-bordo text-abisso`}>{nomeCorto(a, atleti)}</button>
            ))}
          </div>
        </>
      )}

      <p className="text-xs font-bold tracking-widest text-slate-500 uppercase mt-4 mb-2">Distacco tra un atleta e l'altro</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Distacco">
        {DISTACCHI.map((s) => (
          <button key={s} type="button" aria-pressed={distacco === s} onClick={() => onCambia({ ...dati, distacco: s })}
            className={`${CHIP} ${distacco === s ? 'bg-blue-600 text-white' : 'bg-schiuma text-blue-600'}`}>{s}"</button>
        ))}
      </div>
    </section>
  )
}
