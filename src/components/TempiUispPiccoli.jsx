import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { perManifestazione } from '../lib/tempiUisp'

const giornoIt = (d) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })

// Gare › Risultati (solo coach): tempi UISP di chi è della società ma non ha un account (migrazione 76).
// Li scrive la funzione "risultati-uisp". Se la tabella non c'è ancora, o è vuota, non compare niente.
export default function TempiUispPiccoli({ squadraId }) {
  const [righe, setRighe] = useState([])
  useEffect(() => {
    let attivo = true
    supabase.from('tempi_uisp').select('id, data, manifestazione, atleta, distanza, stile, tempo, categoria, posizione, classificati')
      .eq('squadra_id', squadraId).order('data', { ascending: false }).limit(1000)
      .then(({ data }) => { if (attivo) setRighe(data || []) })
    return () => { attivo = false }
  }, [squadraId])
  if (!righe.length) return null

  return (
    <section className="bg-white rounded-3xl p-5 mb-3 shadow-card" aria-label="Tempi UISP di chi non è nell'app">
      <p className="font-bold text-abisso">Tempi UISP di chi non è nell'app</p>
      <p className="text-xs text-slate-500 mt-0.5 mb-2">Li vedono solo i coach. Tempi presi a mano.</p>
      {perManifestazione(righe).map((m) => (
        <details key={m.chiave} className="border-t border-slate-100">
          <summary className="cliccabile min-h-[48px] py-3 cursor-pointer">
            <span className="font-semibold text-abisso">{m.nome}</span>
            <span className="block text-xs text-slate-500">{giornoIt(m.data)} · {m.atleti.length === 1 ? '1 atleta' : `${m.atleti.length} atleti`}</span>
          </summary>
          {m.atleti.map((a) => (
            <div key={a.nome} className="pb-3">
              <p className="text-sm font-bold text-abisso">{a.nome}</p>
              <p className="text-xs text-slate-500">{a.categoria}</p>
              {a.gare.map((g) => (
                <p key={g.id} className="flex justify-between gap-2 text-sm py-0.5">
                  <span className="min-w-0">{g.distanza} {g.stile}{g.posizione ? <span className="text-slate-500"> · {g.posizione}°{g.classificati ? ` su ${g.classificati}` : ''}</span> : null}</span>
                  <span className="shrink-0 font-bold tabular-nums">{g.tempo}</span>
                </p>
              ))}
            </div>
          ))}
        </details>
      ))}
    </section>
  )
}
