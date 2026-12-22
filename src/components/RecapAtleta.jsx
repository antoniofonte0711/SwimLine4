import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { addGiorni } from '../lib/pianoSquadra'
import { fineConfronto, km, riepilogoPeriodo, settimanaDaRaccontare } from '../lib/riepilogo'
import { formattaVoto } from '../lib/difficolta'
import { secondiInTempo } from '../lib/tempo'
import { dataLocale } from '../lib/lavori'
import { Confronto } from './Confronto'
import { useFigli, useFiglioScelto } from '../lib/famiglia'
import Icona from './Icona'
import { useRegole } from '../lib/regole'

const COLORE_STATO = { presente: 'bg-emerald-500', assente: 'bg-red-500', non_penale: 'bg-amber-400' }

// Tutto quello che serve per riassumere un periodo di un atleta (i record si calcolano su un anno di storia)
// confronto: calcola anche la settimana prima (r.prima)
export function useRecap(atletaId, squadraId, da, a, confronto = false) {
  const [r, setR] = useState(null)
  useEffect(() => {
    if (!atletaId) return
    let attivo = true
    const dal = confronto ? addGiorni(da, -7) : da
    const storia = addGiorni(dal, -365)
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
      const dati = {
        piani: p.data || [], presenze: pr.data || [], allenamenti: al.data || [],
        gare: (g.data || []).filter((x) => x.tempo), punti: pt.data || [], extra: ex.data || [],
      }
      setR({
        ...riepilogoPeriodo({ ...dati, da, a }), da, a,
        risultatiGare: dati.gare.filter((x) => x.data_gara >= da).sort((x, y) => x.data_gara.localeCompare(y.data_gara)),
        prima: confronto ? riepilogoPeriodo({ ...dati, da: dal, a: fineConfronto(a, dataLocale()) }) : null,
      })
    })
    return () => { attivo = false }
  }, [atletaId, squadraId, da, a, confronto])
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
export function CardSettimana({ recap, nome, compatta = false, onChiudi, titolo = 'Com\'è andata la settimana' }) {
  const { vede } = useRegole()
  if (!recap) return <div className="bg-white rounded-3xl p-5 mb-3 text-slate-500">Carico la settimana…</div>
  const r = recap
  const chi = nome ? `${nome} ha fatto` : 'Hai fatto'
  const quasiFinita = addGiorni(r.a, -1) <= dataLocale() // da sabato in poi si può dire "settimana perfetta"
  const frase = r.segnati === 0
    ? (r.allenamentiProgramma ? 'Il coach non ha ancora segnato le presenze.' : 'Questa settimana non c\'erano allenamenti in programma.')
    : r.presenti === r.segnati && r.segnati >= 3 && quasiFinita
      ? `${chi} tutti gli allenamenti (${r.presenti} su ${r.segnati}): settimana perfetta! 🏅`
      : `${chi} ${r.presenti} allenament${r.presenti === 1 ? 'o' : 'i'} su ${r.segnati}.`

  return (
    <section className="bg-white rounded-3xl p-5 mb-3" aria-label="Com'è andata la settimana">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-bold tracking-widest text-slate-500 uppercase">{titolo}</p>
        {onChiudi && (
          <button type="button" onClick={onChiudi} aria-label="Chiudi il riepilogo" className="cliccabile w-11 h-11 -mt-3 -mr-3 rounded-full text-slate-500 hover:bg-bordo flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        )}
      </div>
      <p className="font-display text-[40px] font-extrabold leading-none mt-2">
        {km(r.metriFatti)}<span className="text-lg"> km</span>
        {r.metriProgramma > 0 && <span className="font-sans text-sm font-semibold text-slate-500 tracking-normal"> su {km(r.metriProgramma)} in programma</span>}
      </p>
      <p className="text-[15px] text-slate-600 mt-2">{frase}</p>
      {r.presentiSenzaKm > 0 && (
        <p className="text-[13px] text-slate-500 mt-1">
          {r.presentiSenzaKm === 1 ? 'Un allenamento non è scritto' : `${r.presentiSenzaKm} allenamenti non sono scritti`} nell'app: quei chilometri qui mancano.
        </p>
      )}
      {r.prima && <Confronto ora={r} prima={r.prima} inCorso={r.a >= dataLocale()} />}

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
      {!compatta && r.risultatiGare?.length > 0 && (
        <div className="mt-5">
          <p className="text-sm font-bold text-abisso mb-1 flex items-center gap-2">
            <Icona nome="coppa" className="w-5 h-5 text-blue-600" />
            Le gare della settimana
          </p>
          <ul>
            {r.risultatiGare.map((x) => (
              <li key={x.id} className="flex items-baseline justify-between gap-4 py-2.5 border-t border-linea first:border-t-0">
                <span className="text-sm font-semibold text-abisso truncate">
                  {x.distanza} {String(x.stile || '').toLowerCase()} <span className="font-medium text-slate-500">{x.nome_gara}</span>
                </span>
                <b className="text-[15px] text-abisso tabular-nums">{x.tempo}</b>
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
        <Link to={`/riepilogo?settimana=${r.da}`} className="cliccabile flex items-center justify-center min-h-[48px] font-bold text-blue-600 bg-schiuma rounded-2xl mt-4">Vedi tutto il riepilogo</Link>
      )}
    </section>
  )
}

const CHIAVE_CHIUSO = 'swimline4:recapChiuso:'

// La card della settimana si chiude con la X e resta chiusa su quel telefono fino alla settimana dopo
export function useCardSettimana(giorno) {
  const lunedi = settimanaDaRaccontare(giorno, dataLocale())
  const leggi = (l) => { try { return !!l && localStorage.getItem(CHIAVE_CHIUSO + l) === '1' } catch { return false } }
  const [chiusa, setChiusa] = useState(null) // il lunedì chiuso adesso
  function chiudi() {
    setChiusa(lunedi)
    try { localStorage.setItem(CHIAVE_CHIUSO + lunedi, '1') } catch { /* non disponibile */ }
  }
  return {
    lunedi: lunedi && chiusa !== lunedi && !leggi(lunedi) ? lunedi : null,
    titolo: lunedi && giorno > addGiorni(lunedi, 6) ? 'Com\'è andata la settimana scorsa' : 'Com\'è andata la settimana',
    chiudi,
  }
}

// Schermata Oggi: sabato, domenica e lunedì la card della settimana (il lunedì quella appena finita)
// e, per ogni giorno passato o di oggi, il riassunto del giorno
export function RecapOggi({ atletaId, squadraId, giorno, nome, soloGare = false }) {
  const oggi = dataLocale()
  const { lunedi, titolo, chiudi } = useCardSettimana(giorno)
  const passato = giorno <= oggi
  const mostraSettimana = !soloGare && !!lunedi
  const settimana = useRecap(mostraSettimana ? atletaId : null, squadraId, lunedi, lunedi && addGiorni(lunedi, 6), true)
  const delGiorno = useRecap(passato ? atletaId : null, squadraId, giorno, giorno)

  return (
    <>
      {passato && <CardGiorno recap={delGiorno} oggi={giorno === oggi} soloGare={soloGare} />}
      {mostraSettimana && <CardSettimana recap={settimana} nome={nome} compatta onChiudi={chiudi} titolo={titolo} />}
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
