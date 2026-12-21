import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { dataLocale } from '../lib/lavori'
import ScriviSupporto from './ScriviSupporto'
import GareSquadra from './GareSquadra'
import { REGIONI, REGIONI_AUTOMATICHE, SE_NON_VA, frasePartecipazione, manifestazioni } from '../lib/fin/calendario'
import ConEmoji from './ConEmoji'

// Coach, Gare › Gare FIN: le prossime gare del calendario FIN della regione della squadra.
// Il coach risponde "Partecipiamo" o "No"; quando escono i programmi il sistema mette da solo le gare
// degli atleti nella piscina giusta (funzione "calendario-fin", migrazione 58).
const CARD = 'bg-white rounded-3xl p-5 mb-3 shadow-card'
const MOSTRA = 6
const COLORI = { ok: 'text-green-800 bg-green-50', avviso: 'text-amber-800 bg-amber-50', info: 'text-blue-800 bg-blue-50' }

function ScegliRegione({ squadra, onFatto }) {
  const [regione, setRegione] = useState(squadra.regione || '')
  const [errore, setErrore] = useState('')
  const [invio, setInvio] = useState(false)
  async function salva() {
    setInvio(true)
    setErrore('')
    const { error } = await supabase.rpc('imposta_regione_squadra', { p_squadra: squadra.id, p_regione: regione })
    setInvio(false)
    if (error) return setErrore(/function|schema cache/i.test(error.message) ? 'Manca un aggiornamento del database (58_calendario_gare_fin.sql).' : error.message)
    onFatto(regione)
  }
  return (
    <div>
      <label htmlFor="regione-squadra" className="block text-sm text-slate-600 mb-1"><ConEmoji>In che regione gareggia la squadra?</ConEmoji></label>
      <div className="flex gap-2">
        <select id="regione-squadra" value={regione} onChange={(e) => setRegione(e.target.value)}
          className="flex-1 min-h-[44px] border border-slate-200 rounded-xl px-3 bg-white">
          <option value="">Scegli…</option>
          {REGIONI.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <button type="button" onClick={salva} disabled={!regione || invio}
          className="min-h-[44px] px-4 rounded-xl font-bold text-white bg-blue-600 disabled:opacity-50">Salva</button>
      </div>
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mt-2">{errore}</p>}
    </div>
  )
}

function Manifestazione({ m, oggi, invio, onRispondi }) {
  const frase = frasePartecipazione(m, oggi)
  const tasto = (attivo, colore) => `flex-1 min-h-[44px] rounded-full text-sm font-bold border disabled:opacity-50 ${attivo ? colore : 'bg-white text-slate-600 border-slate-200'}`
  return (
    <div className="border-t border-slate-100 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-bold text-abisso min-w-0">{m.nome}</p>
        <p className="shrink-0 text-sm font-semibold text-blue-700 first-letter:uppercase">{m.quando}</p>
      </div>
      <p className="text-xs text-slate-500 mt-0.5">
        {m.nazionale && <b className="text-amber-700">Gara nazionale · </b>}
        {m.sedi.map((s) => `${s.citta || s.impianto}${s.vasca ? ` (vasca ${s.vasca})` : ''}`).join(' · ')}
      </p>
      {m.stato === 'caricata' ? null : (
        <div className="flex gap-2 mt-2" role="group" aria-label={`Partecipate a ${m.nome}?`}>
          <button type="button" disabled={invio} aria-pressed={m.risposta === true} onClick={() => onRispondi(m, m.risposta === true ? null : true)}
            className={tasto(m.risposta === true, 'bg-emerald-600 text-white border-emerald-600')}>Partecipiamo</button>
          <button type="button" disabled={invio} aria-pressed={m.risposta === false} onClick={() => onRispondi(m, m.risposta === false ? null : false)}
            className={tasto(m.risposta === false, 'bg-slate-700 text-white border-slate-700')}>No</button>
        </div>
      )}
      {frase && <p className={`text-xs rounded-lg px-2.5 py-1.5 mt-2 ${COLORI[frase.tipo]}`}>{frase.testo}</p>}
      {frase?.supporto && <ScriviSupporto messaggio={`Gare FIN, ${m.nome} (${m.quando}): ${frase.testo.replace(` ${SE_NON_VA}`, '')} Potete controllare?`} />}
    </div>
  )
}

// Dopo una risposta il calendario del coach (quadratini "FIN?") si ricarica
const avvisaCambio = () => { try { window.dispatchEvent(new Event('gare-fin-cambiate')) } catch { /* niente */ } }

// Oggi del coach: le gare FIN del giorno scelto, con Partecipiamo / No (richiesta di Antonio del 30/11)
export function GareFinDelGiorno({ squadra, giorno }) {
  const [lista, setLista] = useState([])
  const [invio, setInvio] = useState('')
  const [errore, setErrore] = useState('')
  const oggi = dataLocale()

  const carica = useCallback(async () => {
    const { data: sq, error: e0 } = await supabase.from('squadre').select('regione').eq('id', squadra.id).maybeSingle()
    if (e0) return setLista([]) // aggiornamento del database non ancora fatto: niente riquadro
    const reg = sq?.regione ?? null
    let q = supabase.from('eventi_fin').select('gruppo').eq('data', giorno)
    q = reg ? q.or(`regione.is.null,regione.eq.${reg}`) : q.is('regione', null)
    const { data: delGiorno } = await q
    const gruppi = [...new Set((delGiorno || []).map((e) => e.gruppo))]
    if (!gruppi.length) return setLista([])
    // tutte le righe di quelle manifestazioni (per mostrare tutti i giorni e tutte le piscine)
    const [{ data: ev }, { data: risp }] = await Promise.all([
      supabase.from('eventi_fin').select('gruppo, nome, data, citta, impianto, vasca, regione, livello').in('gruppo', gruppi),
      supabase.from('partecipazioni_fin').select('gruppo, partecipa, stato, nota, controllato_il').eq('squadra_id', squadra.id).in('gruppo', gruppi),
    ])
    setLista(manifestazioni(ev || [], risp || [], reg))
  }, [squadra.id, giorno])
  useEffect(() => { carica() }, [carica])

  async function rispondi(m, partecipa) {
    setInvio(m.gruppo)
    setErrore('')
    const { error } = await supabase.rpc('rispondi_gara_fin', { p_squadra: squadra.id, p_gruppo: m.gruppo, p_partecipa: partecipa })
    setInvio('')
    if (error) return setErrore(error.message)
    await carica()
    avvisaCambio()
  }

  if (!lista.length) return null
  return (
    <section className={CARD} aria-label="Gare FIN di questo giorno">
      <p className="text-xs font-bold tracking-widest text-slate-500 uppercase">{lista.length === 1 ? 'Gara FIN' : 'Gare FIN'} in questo giorno</p>
      <p className="text-sm text-slate-500 mt-1">Partecipate? Se dite sì, quando escono i programmi metto io le gare dei tuoi atleti nella piscina giusta.</p>
      {lista.map((m) => <Manifestazione key={m.gruppo} m={m} oggi={oggi} invio={invio === m.gruppo} onRispondi={rispondi} />)}
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mt-2">{errore}</p>}
    </section>
  )
}

export default function GareInArrivo({ squadra, onCambiate }) {
  const [regione, setRegione] = useState(squadra.regione ?? null)
  const [lista, setLista] = useState(null)
  const [ultimo, setUltimo] = useState(null)
  const [problema, setProblema] = useState('')
  const [invio, setInvio] = useState('')
  const [tutte, setTutte] = useState(false)
  const oggi = dataLocale()

  const carica = useCallback(async () => {
    // la regione la rilegge dal database (la squadra passata dalla schermata potrebbe non averla)
    const { data: sq, error: e0 } = await supabase.from('squadre').select('regione').eq('id', squadra.id).maybeSingle()
    if (e0 && /regione/.test(e0.message)) { setProblema('Manca un aggiornamento del database: esegui 58_calendario_gare_fin.sql su Supabase.'); return setLista([]) }
    const reg = sq?.regione ?? null
    setRegione(reg)
    let q = supabase.from('eventi_fin').select('gruppo, nome, data, citta, impianto, vasca, regione, livello').gte('data', oggi).order('data').limit(400)
    q = reg ? q.or(`regione.is.null,regione.eq.${reg}`) : q.is('regione', null)
    const [{ data: ev, error }, { data: risp }, { data: c }] = await Promise.all([
      q,
      supabase.from('partecipazioni_fin').select('gruppo, partecipa, stato, nota, controllato_il').eq('squadra_id', squadra.id),
      supabase.from('controlli_fin').select('ultimo').eq('chiave', 'planning').maybeSingle(),
    ])
    if (error) { setProblema(/eventi_fin/.test(error.message) ? 'Manca un aggiornamento del database: esegui 58_calendario_gare_fin.sql su Supabase.' : error.message); return setLista([]) }
    setUltimo(c?.ultimo || null)
    setLista(manifestazioni(ev || [], risp || [], reg, oggi))
  }, [squadra.id, oggi])
  useEffect(() => { carica() }, [carica])

  async function rispondi(m, partecipa) {
    setInvio(m.gruppo)
    const { error } = await supabase.rpc('rispondi_gara_fin', { p_squadra: squadra.id, p_gruppo: m.gruppo, p_partecipa: partecipa })
    setInvio('')
    if (error) return setProblema(error.message)
    await carica()
    avvisaCambio()
    onCambiate?.()
  }

  if (problema) return <p className="text-sm text-amber-800 bg-amber-50 rounded-2xl px-4 py-3 mb-3">{problema}</p>
  const comitato = (lista || []).filter((m) => m.delComitato)
  const trofei = (lista || []).filter((m) => !m.delComitato)
  const visibili = tutte ? comitato : comitato.slice(0, MOSTRA)
  const daRispondere = comitato.filter((m) => m.risposta === null).length

  return (
    <section className={CARD} aria-label="Gare FIN in arrivo">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-display text-xl font-extrabold text-abisso">Gare in arrivo</p>
        {daRispondere > 0 && <span className="text-xs font-bold text-white bg-blue-600 rounded-full px-2.5 py-1">{daRispondere} da decidere</span>}
      </div>
      <p className="text-sm text-slate-500 mb-3">
        Dite se partecipate. Quando la FIN pubblica i programmi metto io le gare dei tuoi atleti nella piscina giusta.
      </p>

      {!regione && <ScegliRegione squadra={squadra} onFatto={() => carica()} />}
      {regione && !REGIONI_AUTOMATICHE.includes(regione) && (
        <p className="text-sm text-amber-800 bg-amber-50 rounded-xl px-3 py-2 mb-2">
          Per il {regione} le gare regionali non arrivano ancora da sole: qui vedi solo quelle nazionali. Le altre aggiungile con "+ Nuova gara".
        </p>
      )}
      {lista === null && <p className="text-sm text-slate-500">Carico il calendario…</p>}
      {lista && regione && comitato.length === 0 && <p className="text-sm text-slate-500">Nessuna gara FIN in calendario per ora.</p>}

      {visibili.map((m) => <Manifestazione key={m.gruppo} m={m} oggi={oggi} invio={invio === m.gruppo} onRispondi={rispondi} />)}
      {comitato.length > MOSTRA && (
        <button type="button" onClick={() => setTutte((x) => !x)} className="w-full min-h-[44px] text-sm font-bold text-blue-700">
          {tutte ? 'Mostra meno' : `Mostra tutte (${comitato.length})`}
        </button>
      )}
      {trofei.length > 0 && (
        <details className="border-t border-slate-100 pt-2">
          <summary className="text-sm text-slate-500 cursor-pointer min-h-[44px] flex items-center">Trofei delle società ({trofei.length})</summary>
          <p className="text-xs text-slate-500 mb-1">Li organizzano le società: gli iscritti non escono sui comunicati FIN, quindi le gare le aggiungi tu.</p>
          {trofei.map((m) => <Manifestazione key={m.gruppo} m={m} oggi={oggi} invio={invio === m.gruppo} onRispondi={rispondi} />)}
        </details>
      )}
      <GareSquadra squadraId={squadra.id} />
      {ultimo && (
        <p className="text-[11px] text-slate-400 mt-2 text-center">
          Calendario FIN controllato {new Date(ultimo).toLocaleString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
        </p>
      )}
    </section>
  )
}
