import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { addGiorni } from '../lib/pianoSquadra'
import { km, riepilogoPeriodo } from '../lib/riepilogo'
import { formattaVoto } from '../lib/difficolta'
import { secondiInTempo } from '../lib/tempo'
import { useFigli, useFiglioScelto } from '../lib/famiglia'
import Icona from './Icona'
import { useRegole } from '../lib/regole'

const COLORE_STATO = { presente: 'bg-emerald-500', assente: 'bg-red-500', non_penale: 'bg-amber-400' }

// Tutto quello che serve per riassumere un periodo di un atleta (i record si calcolano su un anno di storia)
export function useRecap(atletaId, squadraId, da, a) {
  const [r, setR] = useState(null)
  useEffect(() => {
    if (!atletaId) return
    let attivo = true
    const storia = addGiorni(da, -365)
    Promise.all([
      squadraId
        ? supabase.from('allenamenti_squadra').select('data, righe').eq('squadra_id', squadraId).eq('pubblicato', true).gte('data', da).lte('data', a)
        : Promise.resolve({ data: [] }),
      supabase.from('presenze').select('data, stato').eq('atleta_id', atletaId).gte('data', da).lte('data', a),
      supabase.from('allenamenti').select('id, data_allenamento, tipo_lavoro, distanza, stile, passaggi').eq('atleta_id', atletaId).gte('data_allenamento', storia).lte('data_allenamento', a),
      supabase.from('gare').select('id, nome_gara, distanza, stile, vasca, tempo, data_gara').eq('atleta_id', atletaId).eq('da_confermare', false).gte('data_gara', storia).lte('data_gara', a),
      supabase.from('punti_movimenti').select('data, punti').eq('atleta_id', atletaId).gte('data', da).lte('data', a),
      supabase.from('allenamenti_extra').select('data, metri').eq('atleta_id', atletaId).eq('stato', 'accettato').gte('data', da).lte('data', a),
    ]).then(([p, pr, al, g, pt, ex]) => {
      if (!attivo) return
      setR(riepilogoPeriodo({
        piani: p.data || [], presenze: pr.data || [], allenamenti: al.data || [],
        gare: (g.data || []).filter((x) => x.tempo), punti: pt.data || [], extra: ex.data || [], da, a,
      }))
    })
    return () => { attivo = false }
  }, [atletaId, squadraId, da, a])
  return r
}

function Numero({ valore, etichetta }) {
  return (
    <div className="bg-bordo rounded-2xl p-3 text-center">
      <p className="font-display text-2xl font-extrabold leading-none text-abisso">{valore}</p>
      <p className="text-[12px] font-semibold text-slate-500 mt-1 leading-tight">{etichetta}</p>
    </div>
  )
}

// La settimana raccontata: numeri grandi, i 7 giorni, i record. compatta: versione per la schermata Oggi.
export function CardSettimana({ recap, nome, compatta = false, onChiudi }) {
  const { vede } = useRegole()
  if (!recap) return <div className="bg-white rounded-3xl p-5 mb-3 text-slate-500">Carico la settimana…</div>
  const r = recap
  const chi = nome ? `${nome} è venut${nome.endsWith('a') ? 'a' : 'o'}` : 'Sei venuto'
  const frase = r.allenamentiProgramma === 0
    ? 'Questa settimana non c\'erano allenamenti in programma.'
    : r.presenti === r.allenamentiProgramma
      ? `${chi} a tutti gli allenamenti: settimana perfetta! 🏅`
      : `${chi} a ${r.presenti} allenament${r.presenti === 1 ? 'o' : 'i'} su ${r.allenamentiProgramma}.`

  return (
    <section className="bg-white rounded-3xl p-5 mb-3" aria-label="Com'è andata la settimana">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-bold tracking-widest text-slate-500 uppercase">Com'è andata la settimana</p>
        {onChiudi && (
          <button type="button" onClick={onChiudi} aria-label="Chiudi il riepilogo" className="cliccabile w-11 h-11 -mt-3 -mr-3 rounded-full text-slate-500 hover:bg-bordo flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        )}
      </div>
      <p className="font-display text-[40px] font-extrabold leading-none mt-2">
        {km(r.metriFatti)}<span className="text-lg"> km</span>
        <span className="font-sans text-sm font-semibold text-slate-500 tracking-normal"> su {km(r.metriProgramma)} in programma</span>
      </p>
      <p className="text-[15px] text-slate-600 mt-2">{frase}</p>

      <div className="grid grid-cols-7 gap-1 mt-4" aria-label="I giorni della settimana">
        {r.giorni.map((g) => (
          <div key={g.data} className="flex flex-col items-center gap-1" title={g.stato || ''}>
            <span className="text-[11px] font-bold text-slate-500">{g.sigla}</span>
            <span className={`w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold ${
              g.stato === 'presente' ? 'bg-stato-ok text-white' : g.stato === 'assente' ? 'bg-red-100 text-red-700' : g.metri ? 'bg-schiuma text-blue-600' : 'bg-bordo text-slate-500'
            }`}>{g.numero}</span>
            {g.gare > 0 && <span className="text-[10px] font-bold text-amber-700">gara</span>}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 mt-4">
        <Numero valore={r.record.length} etichetta={r.record.length === 1 ? 'nuovo record' : 'nuovi record'} />
        <Numero valore={r.tempi} etichetta={r.tempi === 1 ? 'lavoro con tempi' : 'lavori con tempi'} />
        <Numero valore={r.punti} etichetta="punti presi" />
      </div>

      {!compatta && r.record.length > 0 && (
        <div className="mt-5">
          <p className="text-sm font-bold text-abisso mb-1 flex items-center gap-2">
            <Icona nome="medaglia" className="w-5 h-5 text-blue-600" />
            I record della settimana
          </p>
          <ul>
            {r.record.map((x) => (
              <li key={x.rif} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-4 py-2.5 border-t border-linea first:border-t-0">
                <span className="text-sm font-semibold text-abisso truncate">
                  {x.etichetta} <span className="font-medium text-slate-500">{x.gara ? 'in gara' : `· ${x.tipo}`}</span>
                </span>
                <b className="text-[15px] text-abisso tabular-nums">{secondiInTempo(x.sec)}</b>
                <span className="text-[13px] font-bold text-stato-ok tabular-nums min-w-[52px] text-right">−{secondiInTempo(x.meglio)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!compatta && r.piuDuro && (
        <p className="text-sm text-slate-600 mt-3">
          L'allenamento più duro: <b className="text-abisso">{new Date(r.piuDuro.data + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long' })}</b>, difficoltà {formattaVoto(r.piuDuro.voto)}/10.
        </p>
      )}
      {compatta && vede('riepilogo') && (
        <Link to="/riepilogo" className="cliccabile flex items-center justify-center min-h-[48px] font-bold text-blue-600 bg-schiuma rounded-2xl mt-4">Vedi tutto il riepilogo</Link>
      )}
    </section>
  )
}

const CHIAVE_CHIUSO = 'swimline4:recapChiuso:'
const weekend = (g) => [0, 6].includes(new Date(g + 'T12:00:00').getDay())

// Schermata Oggi: sabato e domenica la card della settimana (si aggiunge a gara o allenamento, si chiude con la X)
// e, per ogni giorno passato o di oggi, il riassunto del giorno
export function RecapOggi({ atletaId, squadraId, giorno, nome, soloGare = false }) {
  const oggi = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
  const d = new Date(giorno + 'T12:00:00')
  const lunedi = addGiorni(giorno, -((d.getDay() + 6) % 7))
  const [chiuso, setChiuso] = useState(() => {
    try { return localStorage.getItem(CHIAVE_CHIUSO + lunedi) === '1' } catch { return false }
  })
  useEffect(() => {
    try { setChiuso(localStorage.getItem(CHIAVE_CHIUSO + lunedi) === '1') } catch { setChiuso(false) }
  }, [lunedi])
  const passato = giorno <= oggi
  const mostraSettimana = !soloGare && passato && weekend(giorno) && !chiuso
  const settimana = useRecap(mostraSettimana ? atletaId : null, squadraId, lunedi, addGiorni(lunedi, 6))
  const delGiorno = useRecap(passato ? atletaId : null, squadraId, giorno, giorno)

  function chiudi() {
    setChiuso(true)
    try { localStorage.setItem(CHIAVE_CHIUSO + lunedi, '1') } catch { /* non disponibile */ }
  }

  return (
    <>
      {passato && <CardGiorno recap={delGiorno} oggi={giorno === oggi} soloGare={soloGare} />}
      {mostraSettimana && <CardSettimana recap={settimana} nome={nome} compatta onChiudi={chiudi} />}
    </>
  )
}

// Genitore: lo stesso riepilogo, del figlio scelto
export function RecapOggiFiglio({ squadraId, giorno }) {
  const { approvati } = useFigli()
  const [figlio] = useFiglioScelto(approvati)
  if (!figlio) return null
  return <RecapOggi atletaId={figlio.atleta_id} squadraId={squadraId} giorno={giorno} nome={figlio.nome} soloGare />
}

// A fine giornata: com'è andato oggi (solo se c'era qualcosa da raccontare)
// soloGare (genitore): niente chilometri, lavori, punti: solo presenza e gare
export function CardGiorno({ recap, oggi, soloGare = false }) {
  if (!recap) return null
  const g = recap.giorni[0]
  if (!g || (!g.stato && !g.tempi && !g.gare && !g.extra)) return null
  const pezzi = []
  if (soloGare) {
    if (g.stato === 'presente') pezzi.push('presente')
    if (g.stato === 'assente') pezzi.push('assente')
    if (g.stato === 'non_penale') pezzi.push('assenza giustificata')
    if (g.gare) pezzi.push(`${g.gare} ${g.gare === 1 ? 'gara' : 'gare'}`)
    if (!pezzi.length) return null
    return (
      <section className="bg-white rounded-3xl p-4 mb-3 flex items-center gap-3" aria-label="Com'è andata oggi">
        <span aria-hidden="true" className={`w-3 h-3 shrink-0 rounded-full ${COLORE_STATO[g.stato] || 'bg-blue-500'}`} />
        <div className="min-w-0">
          <p className="text-xs font-bold tracking-widest text-slate-500 uppercase">{oggi ? 'Oggi' : 'Quel giorno'}</p>
          <p className="text-[15px] font-semibold text-abisso mt-0.5 first-letter:uppercase">{pezzi.join(' · ')}</p>
        </div>
      </section>
    )
  }
  if (g.stato === 'presente' && g.metri) pezzi.push(`${km(g.metri)} km nuotati`)
  if (g.extra) pezzi.push(`${km(g.extra)} km fuori piano`)
  if (g.stato === 'assente') pezzi.push('assente all\'allenamento')
  if (g.tempi) pezzi.push(`${g.tempi} ${g.tempi === 1 ? 'lavoro' : 'lavori'} con i tempi`)
  if (g.gare) pezzi.push(`${g.gare} ${g.gare === 1 ? 'gara' : 'gare'}`)
  if (recap.record.length) pezzi.push(`${recap.record.length} ${recap.record.length === 1 ? 'nuovo record' : 'nuovi record'} 🏅`)
  if (recap.punti) pezzi.push(`+${recap.punti} punti`)
  if (!pezzi.length) return null
  return (
    <section className="bg-white rounded-3xl p-4 mb-3 flex items-center gap-3" aria-label="Com'è andata oggi">
      <span aria-hidden="true" className={`w-3 h-3 shrink-0 rounded-full ${COLORE_STATO[g.stato] || 'bg-blue-500'}`} />
      <div className="min-w-0">
        <p className="text-xs font-bold tracking-widest text-slate-500 uppercase">{oggi ? 'Com\'è andata oggi' : 'Com\'è andata'}</p>
        <p className="text-[15px] font-semibold text-abisso mt-0.5">{pezzi.join(' · ')}</p>
      </div>
    </section>
  )
}
