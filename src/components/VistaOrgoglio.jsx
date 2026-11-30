import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { dataLocale } from '../lib/lavori'
import { useFigli, useFiglioScelto } from '../lib/famiglia'
import { riepilogoOrgoglio } from '../lib/orgoglio'
import { useRegole } from '../lib/regole'
import Icona from './Icona'

const dataBreve = (s) => new Date(s + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })
const giornoLungo = (s) => new Date(s + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })

// I due tasti per incoraggiare, grandi e con la scritta (per chi non è pratico di telefono)
function Incoraggia({ r, nome, mandati, onManda, chiaro = false }) {
  return (
    <div className="grid grid-cols-2 gap-2 mt-3">
      {[['cuore', 'cuore', 'Manda un cuore', 'Cuore mandato'], ['bravo', 'pollice', 'Digli bravo', 'Bravo mandato']].map(([tipo, icona, prima, dopo]) => {
        const fatto = mandati.has(`${r.rif}|${tipo}`)
        const stile = chiaro
          ? (fatto ? 'bg-white/30 text-white' : 'bg-white text-blue-700')
          : (fatto ? 'bg-blue-600 text-white' : 'bg-schiuma text-blue-700')
        return (
          <button key={tipo} type="button" onClick={() => onManda(r, tipo)} disabled={fatto} aria-pressed={fatto}
            aria-label={`${prima} a ${nome}`}
            className={`cliccabile min-h-[52px] rounded-2xl font-bold flex items-center justify-center gap-2 ${stile}`}>
            <Icona nome={icona} className="w-5 h-5" />{fatto ? dopo : prima}
          </button>
        )
      })}
    </div>
  )
}

// Genitore: cosa ha fatto il figlio nel giorno scelto, detto con parole semplici.
// Il riquadro "ha migliorato" compare SOLO nel giorno in cui ha fatto il record. Sotto, gli ultimi risultati.
// Su ogni risultato può mandare un cuore o un "Bravo!", che arriva al figlio come notifica.
export default function VistaOrgoglio({ giorno = dataLocale() }) {
  const { approvati, figli, pronto } = useFigli()
  const { puo } = useRegole()
  const [figlio, scegli] = useFiglioScelto(approvati)
  const [grezzi, setGrezzi] = useState(null)
  const [mandati, setMandati] = useState(new Set())

  useEffect(() => {
    if (!figlio) return
    let attivo = true
    const da = new Date()
    da.setMonth(da.getMonth() - 6)
    const inizio = dataLocale(da)
    Promise.all([
      supabase.from('allenamenti').select('id, tipo_lavoro, distanza, stile, passaggi, data_allenamento')
        .eq('atleta_id', figlio.atleta_id).gte('data_allenamento', inizio),
      supabase.from('gare').select('id, nome_gara, distanza, stile, vasca, tempo, data_gara')
        .eq('atleta_id', figlio.atleta_id).not('tempo', 'is', null).eq('da_confermare', false).gte('data_gara', inizio),
      supabase.from('presenze').select('data, stato').eq('atleta_id', figlio.atleta_id).gte('data', inizio),
      supabase.from('incoraggiamenti').select('riferimento, tipo').eq('atleta_id', figlio.atleta_id),
    ]).then(([a, g, p, i]) => {
      if (!attivo) return
      setGrezzi({ allenamenti: a.data || [], gare: (g.data || []).filter((x) => x.tempo), presenze: p.data || [] })
      setMandati(new Set((i.data || []).map((x) => `${x.riferimento}|${x.tipo}`)))
    })
    return () => { attivo = false }
  }, [figlio?.atleta_id]) // eslint-disable-line react-hooks/exhaustive-deps

  async function incoraggia(r, tipo) {
    const chiave = `${r.rif}|${tipo}`
    if (mandati.has(chiave)) return
    setMandati(new Set([...mandati, chiave]))
    const descrizione = `i ${r.etichetta} ${r.gara ? 'in gara' : 'in allenamento'} in ${r.tempo}`
    const { error } = await supabase.rpc('incoraggia', { p_atleta: figlio.atleta_id, p_tipo: tipo, p_riferimento: r.rif, p_descrizione: descrizione })
    if (error) {
      const s = new Set(mandati)
      s.delete(chiave)
      setMandati(s)
      window.alert('Non sono riuscito a mandarlo: ' + error.message)
    }
  }

  if (!pronto) return null

  if (!approvati.length) {
    const inAttesa = figli.some((f) => f.stato === 'in_attesa')
    return (
      <div className="bg-white rounded-3xl p-6 text-center mb-3">
        <span className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-schiuma text-blue-600 flex items-center justify-center">
          <Icona nome="gruppo" className="w-7 h-7" />
        </span>
        <p className="font-display text-xl font-extrabold text-abisso mb-1">{inAttesa ? 'In attesa di approvazione' : 'Segui i progressi di tuo figlio'}</p>
        <p className="text-sm text-slate-500 mb-4">
          {inAttesa ? 'Appena tuo figlio approva dal suo telefono, qui vedrai i suoi miglioramenti.' : 'Sceglilo dall\'elenco della squadra: lui approva e qui vedrai i suoi miglioramenti.'}
        </p>
        {!inAttesa && <Link to="/profilo" className="inline-block font-bold text-white bg-blue-600 rounded-2xl px-5 py-3">Collega tuo figlio</Link>}
      </div>
    )
  }

  const nome = figlio.nome
  const oggi = giorno === dataLocale()
  const quando = oggi ? 'Oggi' : giornoLungo(giorno)
  const dati = grezzi ? riepilogoOrgoglio({ ...grezzi, giorno }) : null
  const delGiorno = dati?.giorno
  const altri = delGiorno ? delGiorno.risultati.filter((r) => r.rif !== delGiorno.record?.rif) : []
  const mese = new Date().toLocaleDateString('it-IT', { month: 'long' })
  const cuori = puo('g_cuori')

  return (
    <section className="mb-4" aria-label={`Progressi di ${nome}`}>
      {approvati.length > 1 && (
        <div className="flex gap-2 mb-3 overflow-x-auto" role="tablist" aria-label="Figlio">
          {approvati.map((f) => (
            <button key={f.atleta_id} role="tab" aria-selected={f.atleta_id === figlio.atleta_id} onClick={() => scegli(f.atleta_id)}
              className={`shrink-0 min-h-[44px] rounded-full px-4 text-base font-bold ${f.atleta_id === figlio.atleta_id ? 'bg-blue-600 text-white' : 'bg-white text-slate-600'}`}>
              {f.nome}
            </button>
          ))}
        </div>
      )}

      {!dati && <p className="text-slate-500 px-1 mb-3">Carico…</p>}

      {/* il record del giorno scelto: solo se quel giorno ha migliorato */}
      {delGiorno?.record && (
        <div className="rounded-[32px] bg-blue-600 text-white p-5 mb-3">
          <p className="text-sm font-bold text-blue-100 first-letter:uppercase">{quando} · nuovo record 🎉</p>
          <p className="font-display text-[26px] font-extrabold leading-tight mt-1">
            {nome} ha nuotato i {delGiorno.record.etichetta} in {delGiorno.record.tempo}
          </p>
          <p className="text-lg font-semibold text-blue-50 mt-1">
            {delGiorno.record.testo} più veloce di prima{delGiorno.record.gara ? ', in gara' : ''} 💪
          </p>
          {cuori && <Incoraggia r={delGiorno.record} nome={nome} mandati={mandati} onManda={incoraggia} chiaro />}
        </div>
      )}

      {/* gli altri tempi di quel giorno */}
      {altri.length > 0 && (
        <div className="bg-white rounded-3xl p-4 mb-3">
          <p className="font-bold text-abisso first-letter:uppercase">{quando} {nome} ha nuotato:</p>
          {altri.map((r) => (
            <div key={r.rif} className="border-t border-slate-100 pt-3 mt-3">
              <p className="text-lg text-abisso">{r.etichetta} in <b className="font-display text-blue-600">{r.tempo}</b></p>
              <p className="text-sm text-slate-500">{r.gara ? r.nome || 'In gara' : 'In allenamento'}</p>
              {cuori && <Incoraggia r={r} nome={nome} mandati={mandati} onManda={incoraggia} />}
            </div>
          ))}
        </div>
      )}

      {dati && !delGiorno?.risultati.length && (
        <p className="bg-white rounded-3xl p-4 mb-3 text-slate-600">
          <span className="first-letter:uppercase inline-block">{quando}</span> non ci sono tempi di {nome}. Tocca un altro giorno in alto per vedere cosa ha fatto.
        </p>
      )}

      {/* ultimi risultati: sempre, per chi apre l'app senza scegliere un giorno */}
      {dati?.ultimi.length > 0 && (
        <details className="bg-white rounded-3xl px-4 mb-3">
          <summary className="min-h-[52px] flex items-center justify-between font-bold text-abisso cursor-pointer">
            Gli ultimi tempi di {nome}
            <span className="text-sm font-semibold text-blue-700">Apri</span>
          </summary>
          <div className="divide-y divide-slate-100 pb-2">
            {dati.ultimi.map((r) => (
              <div key={r.rif} className="py-3">
                <p className="text-abisso">
                  {r.etichetta} in <b className="font-display text-blue-600">{r.tempo}</b>
                  {r.record && <span className="ml-1.5 text-xs font-bold bg-amber-100 text-amber-800 rounded-full px-2 py-0.5">Record!</span>}
                </p>
                <p className="text-sm text-slate-500">{r.gara ? r.nome || 'Gara' : 'Allenamento'} · {dataBreve(r.data)}</p>
              </div>
            ))}
          </div>
        </details>
      )}

      {dati && (dati.allenamentiMese > 0 || dati.recordMese > 0) && (
        <p className="text-sm text-slate-500 px-1 mb-3">
          A {mese}: {dati.allenamentiMese} allenament{dati.allenamentiMese === 1 ? 'o' : 'i'}
          {dati.recordMese > 0 && ` e ${dati.recordMese} record`}.
        </p>
      )}
    </section>
  )
}
