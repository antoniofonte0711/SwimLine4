import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { addGiorni } from '../lib/pianoSquadra'
import { momentoSpostato, programmato, quandoTesto } from '../lib/programmazione'
import { dataLocale } from '../lib/lavori'

const GG = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab']
const giornoBreve = (d) => `${GG[new Date(d + 'T12:00:00').getDay()]} ${Number(d.slice(8))}`
const giornoLungo = (d) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })

// Coach: sposta l'allenamento di un giorno a un altro (es. scritto per giovedì ma fatto mercoledì).
// Il piano cambia solo data; se gli atleti hanno già scritto i tempi di quel giorno, si spostano con lui.
// Le presenze no: dicono chi c'era in vasca quel giorno.
export default function SpostaAllenamento({ piano, squadra, onSpostato }) {
  const [aperto, setAperto] = useState(false)
  const [occupati, setOccupati] = useState(new Set())
  const [tempi, setTempi] = useState([])     // id dei tempi degli atleti di quel giorno
  const [scelto, setScelto] = useState(null)
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')
  const da = piano.data
  // programmato per un momento che cade dopo il giorno scelto: va detto, se no resta nascosto proprio quel giorno
  const dalNuovo = scelto && programmato(piano) ? momentoSpostato(piano, scelto) ?? piano.visibile_dal : null
  const nascosto = dalNuovo && dataLocale(new Date(dalNuovo)) > scelto
  // una settimana prima e due dopo: per sistemare un giorno sbagliato o rimandare
  const giorni = [...Array.from({ length: 7 }, (_, k) => addGiorni(da, k - 7)), ...Array.from({ length: 14 }, (_, k) => addGiorni(da, k + 1))]

  useEffect(() => {
    if (!aperto) return
    let attivo = true
    setScelto(null)
    setErrore('')
    ;(async () => {
      const [{ data: altri }, { data: atleti }] = await Promise.all([
        supabase.from('allenamenti_squadra').select('data').eq('squadra_id', squadra.id).gte('data', giorni[0]).lte('data', giorni[giorni.length - 1]),
        supabase.from('profiles').select('id').eq('squadra_id', squadra.id),
      ])
      const ids = (atleti || []).map((a) => a.id)
      const { data: t } = ids.length
        ? await supabase.from('allenamenti').select('id').in('atleta_id', ids).eq('data_allenamento', da)
        : { data: [] }
      if (!attivo) return
      setOccupati(new Set((altri || []).map((x) => x.data)))
      setTempi((t || []).map((x) => x.id))
    })()
    return () => { attivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aperto, da, squadra.id])

  async function sposta() {
    if (!scelto) return
    setInvio(true)
    setErrore('')
    // se nel giorno scelto c'è già un allenamento, va tolto prima (un solo allenamento al giorno)
    if (occupati.has(scelto)) {
      const { error } = await supabase.from('allenamenti_squadra').delete().eq('squadra_id', squadra.id).eq('data', scelto)
      if (error) { setInvio(false); return setErrore('Non sono riuscito a togliere l\'allenamento che c\'era: ' + error.message) }
    }
    const dal = momentoSpostato(piano, scelto) // "la sera prima" resta la sera prima del giorno nuovo
    const { error } = await supabase.from('allenamenti_squadra').update({ data: scelto, ...(dal && { visibile_dal: dal }) }).eq('id', piano.id)
    if (error) { setInvio(false); return setErrore('Non sono riuscito a spostarlo: ' + error.message) }
    if (tempi.length) {
      const { error: e2 } = await supabase.from('allenamenti').update({ data_allenamento: scelto }).in('id', tempi)
      if (e2) {
        setInvio(false)
        setAperto(false)
        window.dispatchEvent(new Event('allenamenti-cambiati'))
        return onSpostato(scelto, `Allenamento spostato a ${giornoLungo(scelto)}, ma i tempi degli atleti sono rimasti a ${giornoLungo(da)}: ${e2.message}`)
      }
    }
    setInvio(false)
    setAperto(false)
    window.dispatchEvent(new Event('allenamenti-cambiati')) // le etichette della striscia dei giorni si rileggono
    onSpostato(scelto, `Allenamento spostato a ${giornoLungo(scelto)}${tempi.length ? ', con i tempi degli atleti' : ''}.`)
  }

  return (
    <>
      <button type="button" onClick={() => setAperto(true)}
        className="cliccabile w-full min-h-[48px] mb-3 rounded-2xl bg-white text-blue-600 font-bold shadow-card flex items-center justify-center gap-2">
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4.5" width="18" height="16" rx="2.5" /><path d="M3 9h18M8 2.5v4M16 2.5v4M9 15h6m-2-2 2 2-2 2" />
        </svg>
        Sposta a un altro giorno
      </button>
      {aperto && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/40" onClick={() => !invio && setAperto(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="titolo-sposta" onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
            <p id="titolo-sposta" className="font-display text-xl font-extrabold text-abisso">Sposta l'allenamento</p>
            <p className="text-sm text-slate-500 mb-4 first-letter:uppercase">Ora è {giornoLungo(da)}. In che giorno lo metti?</p>
            <div className="flex flex-wrap gap-2">
              {giorni.map((d) => (
                <button key={d} type="button" onClick={() => setScelto(d)} aria-pressed={scelto === d}
                  aria-label={`${giornoLungo(d)}${occupati.has(d) ? ', c\'è già un allenamento' : ''}`}
                  className={`relative min-h-[44px] min-w-[64px] text-sm font-semibold rounded-full px-3 ${scelto === d ? 'bg-blue-600 text-white' : d < da ? 'bg-bordo text-slate-600' : 'bg-gray-100 text-slate-700'}`}>
                  {giornoBreve(d)}
                  {occupati.has(d) && <span className={`absolute top-1 right-1.5 w-2 h-2 rounded-full ${scelto === d ? 'bg-white' : 'bg-amber-500'}`} aria-hidden="true" />}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-2"><span className="inline-block w-2 h-2 rounded-full bg-amber-500 mr-1" aria-hidden="true" />C'è già un allenamento</p>

            {scelto && occupati.has(scelto) && (
              <p className="text-sm font-semibold text-amber-800 bg-amber-50 rounded-2xl px-4 py-3 mt-3">
                {giornoBreve(scelto)} c'è già un allenamento: verrà sostituito da questo e non si potrà recuperare.
              </p>
            )}
            {nascosto && (
              <p className="text-sm font-semibold text-amber-800 bg-amber-50 rounded-2xl px-4 py-3 mt-3">
                Attenzione: atleti e genitori lo vedranno solo da {quandoTesto(dalNuovo)}, dopo quel giorno. Dopo averlo spostato tocca "Fallo vedere adesso" o cambia la data.
              </p>
            )}
            {tempi.length > 0 && (
              <p className="text-sm text-slate-600 bg-schiuma rounded-2xl px-4 py-3 mt-3">
                Gli atleti hanno già scritto {tempi.length} {tempi.length === 1 ? 'tempo' : 'tempi'} di questo giorno: si spostano insieme all'allenamento. Le presenze restano dove sono.
              </p>
            )}
            {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mt-3">{errore}</p>}

            <div className="grid grid-cols-[1fr_2fr] gap-2 mt-4">
              <button type="button" onClick={() => setAperto(false)} disabled={invio} className="font-bold text-slate-600 bg-bordo rounded-2xl min-h-[52px]">Annulla</button>
              <button type="button" onClick={sposta} disabled={!scelto || invio}
                className="font-display text-lg font-extrabold text-white bg-blue-600 rounded-2xl min-h-[52px] disabled:opacity-40">
                {invio ? 'Sposto…' : scelto ? `Sposta a ${giornoBreve(scelto)}` : 'Scegli il giorno'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
