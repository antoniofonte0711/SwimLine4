import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import AppShell from '../components/AppShell'
import { dataLocale } from '../lib/lavori'
import RiepilogoCoach from '../components/RiepilogoCoach'
import { CardSettimana, useRecap } from '../components/RecapAtleta'
import { lunediDi, riepilogoPresenze } from '../lib/presenze'
import { addGiorni } from '../lib/pianoSquadra'
import { useFigli, useFiglioScelto } from '../lib/famiglia'

const intervallo = (lun) => {
  const fmt = (d, mese) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', mese ? { day: 'numeric', month: 'long' } : { day: 'numeric' })
  const dom = addGiorni(lun, 6)
  return `${fmt(lun, lun.slice(5, 7) !== dom.slice(5, 7))} – ${fmt(dom, true)}`
}

// Presenze della settimana del figlio, per il genitore: niente chilometri né lavori (11/12)
function PresenzeSettimana({ recap, nome }) {
  if (!recap) return <div className="bg-white rounded-3xl p-5 mb-3 text-slate-500">Carico le presenze…</div>
  const frase = recap.allenamentiProgramma === 0
    ? 'Questa settimana non c\'è niente da segnare.'
    : `${nome || 'Tuo figlio'} è stat${nome?.endsWith('a') ? 'a' : 'o'} presente ${recap.presenti} ${recap.presenti === 1 ? 'volta' : 'volte'} su ${recap.allenamentiProgramma}.`
  return (
    <section className="bg-white rounded-3xl p-5 mb-3" aria-label="Presenze della settimana">
      <p className="text-xs font-bold tracking-widest text-slate-500 uppercase">Presenze della settimana</p>
      <p className="text-[15px] text-slate-600 mt-2">{frase}</p>
      <div className="grid grid-cols-7 gap-1 mt-4" aria-label="I giorni della settimana">
        {recap.giorni.map((g) => (
          <div key={g.data} className="flex flex-col items-center gap-1" title={g.stato || ''}>
            <span className="text-[11px] font-bold text-slate-500">{g.sigla}</span>
            <span className={`w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-bold ${
              g.stato === 'presente' ? 'bg-stato-ok text-white' : g.stato === 'assente' ? 'bg-red-100 text-red-700' : g.stato === 'non_penale' ? 'bg-amber-100 text-amber-800' : 'bg-bordo text-slate-500'
            }`}>{g.numero}</span>
            {g.gare > 0 && <span className="text-[10px] font-bold text-amber-700">gara</span>}
          </div>
        ))}
      </div>
    </section>
  )
}

// La tua settimana: com'è andata, sfogliando anche le settimane passate.
// Il genitore vede quella del figlio scelto.
function RiepilogoAtleta() {
  const { user, profile, ruolo } = useAuth()
  const genitore = ruolo === 'genitore'
  const { approvati, pronto } = useFigli()
  const [figlio, scegliFiglio] = useFiglioScelto(approvati)
  const atletaId = genitore ? figlio?.atleta_id : user.id

  const questaSettimana = lunediDi()
  const [lunedi, setLunedi] = useState(questaSettimana)
  const recap = useRecap(atletaId, profile?.squadra_id, lunedi, addGiorni(lunedi, 6))
  const [presenze4, setPresenze4] = useState([])

  useEffect(() => {
    if (!atletaId) return
    const da = new Date()
    da.setDate(da.getDate() - 27)
    supabase.from('presenze').select('data, stato').eq('atleta_id', atletaId).gte('data', dataLocale(da))
      .then(({ data }) => setPresenze4(data || []))
  }, [atletaId])
  const ultime4 = riepilogoPresenze(presenze4)

  if (genitore && pronto && !figlio) {
    return (
      <AppShell titolo="Riepilogo" attiva={ruolo === 'atleta' ? 'funzioni' : 'riepilogo'} indietro={ruolo === 'atleta' ? '/funzioni' : undefined}>
        <div className="bg-white rounded-3xl p-6 text-center">
          <p className="font-display text-xl font-extrabold mb-1">Collega tuo figlio</p>
          <p className="text-sm text-slate-500 mb-4">Qui vedrai le sue presenze.</p>
          <Link to="/profilo" className="inline-block font-bold text-white bg-blue-600 rounded-2xl px-5 py-3">Vai al Profilo</Link>
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell titolo={genitore && figlio ? `Presenze di ${figlio.nome}` : 'La settimana'} attiva={ruolo === 'atleta' ? 'funzioni' : 'riepilogo'} indietro={ruolo === 'atleta' ? '/funzioni' : undefined}>
      {genitore && approvati.length > 1 && (
        <div className="flex gap-2 mb-3 overflow-x-auto" role="tablist" aria-label="Figlio">
          {approvati.map((f) => (
            <button key={f.atleta_id} role="tab" aria-selected={f.atleta_id === figlio?.atleta_id} onClick={() => scegliFiglio(f.atleta_id)}
              className={`cliccabile shrink-0 rounded-full px-4 min-h-[44px] text-sm font-bold ${f.atleta_id === figlio?.atleta_id ? 'bg-blue-600 text-white' : 'bg-white text-slate-600'}`}>
              {f.nome}
            </button>
          ))}
        </div>
      )}

      <nav aria-label="Settimana" className="bg-white rounded-3xl p-1 mb-3 flex items-center justify-between lg:max-w-md">
        <button type="button" onClick={() => setLunedi(addGiorni(lunedi, -7))} aria-label="Settimana precedente"
          className="cliccabile w-11 h-11 rounded-full text-slate-500 text-xl font-bold hover:bg-bordo">‹</button>
        <div className="text-center">
          <p className="font-bold text-abisso">{lunedi === questaSettimana ? 'Questa settimana' : intervallo(lunedi)}</p>
          {lunedi === questaSettimana && <p className="text-xs text-slate-500">{intervallo(lunedi)}</p>}
        </div>
        <button type="button" onClick={() => setLunedi(addGiorni(lunedi, 7))} disabled={lunedi >= questaSettimana} aria-label="Settimana successiva"
          className="cliccabile w-11 h-11 rounded-full text-slate-500 text-xl font-bold hover:bg-bordo disabled:opacity-30">›</button>
      </nav>

      {/* Computer: la settimana a sinistra, le presenze a destra */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-6 lg:items-start">
        {genitore ? <PresenzeSettimana recap={recap} nome={figlio?.nome} /> : <CardSettimana recap={recap} nome={null} />}

        <div className="bg-blue-600 text-white rounded-3xl p-6 mb-3">
          <p className="text-sm text-blue-50">{genitore ? 'Presenze' : 'Presenze agli allenamenti'} · ultime 4 settimane</p>
          <p className="font-display text-4xl font-extrabold mt-1">{ultime4.percentuale === null ? '—' : `${ultime4.percentuale}%`}</p>
          {ultime4.percentuale === null && <p className="text-xs text-blue-50 mt-2">Le presenze le segna il coach: appariranno qui.</p>}
        </div>
      </div>
    </AppShell>
  )
}

export default function Riepilogo() {
  const { ruolo } = useAuth()
  return ruolo === 'coach' ? <RiepilogoCoach /> : <RiepilogoAtleta />
}
