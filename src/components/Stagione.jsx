import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { caricaTutto } from '../lib/caricaTutto'
import { dataLocale } from '../lib/lavori'
import { addGiorni } from '../lib/pianoSquadra'
import { stagione } from '../lib/previsioni'
import { km } from '../lib/riepilogo'
import { caricaSquadra, mesiPresenze, recordPerProva, riassuntoSquadra, tabellaCsv, testoSquadra } from '../lib/riepilogoSquadra'
import CondividiTesto from './CondividiTesto'
import { Frecce } from './NavSettimana'
import { Casella, RecordSquadra, TabellaAtleti } from './RiassuntoSquadra'

const nomeStagione = (inizio) => `${inizio.slice(0, 4)}/${String(Number(inizio.slice(2, 4)) + 1).padStart(2, '0')}`

// Carica la stagione scelta (da settembre a luglio, fino a oggi se è in corso)
function useStagione(carica, chiave) {
  const corrente = stagione(dataLocale()).inizio
  const [inizio, setInizio] = useState(corrente)
  const [stato, setStato] = useState({ dati: null, errore: false })
  useEffect(() => {
    if (!chiave) return
    let attivo = true
    const { fine } = stagione(inizio)
    const oggi = dataLocale()
    setStato({ dati: null, errore: false })
    carica(inizio, fine < oggi ? fine : oggi)
      .then((dati) => { if (attivo) setStato({ dati, errore: false }) })
      .catch(() => { if (attivo) setStato({ dati: null, errore: true }) })
    return () => { attivo = false }
  }, [inizio, chiave]) // eslint-disable-line react-hooks/exhaustive-deps
  const sposta = (n) => setInizio(`${Number(inizio.slice(0, 4)) + n}-09-01`)
  const barra = (
    <>
      <Frecce cosa="Stagione" titolo={`Stagione ${nomeStagione(inizio)}`} sotto={inizio === corrente ? 'da settembre a oggi' : 'da settembre a luglio'}
        onPrima={() => sposta(-1)} onDopo={() => sposta(1)} ultimo={inizio >= corrente} />
      {stato.errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-2xl px-4 py-3 mb-3">Non sono riuscito a leggere tutta la stagione. Controlla la rete e riprova.</p>}
      {!stato.dati && !stato.errore && <p className="text-center text-slate-500 py-8">Preparo la stagione…</p>}
    </>
  )
  return { r: stato.dati, barra, inizio }
}

// Presenze mese per mese: una barra per mese
function Mesi({ mesi }) {
  if (!mesi.some((m) => m.percentuale !== null)) return null
  return (
    <section aria-label="Presenze mese per mese" className="bg-white rounded-3xl p-5 mb-3 shadow-card">
      <p className="font-bold mb-3">Presenze mese per mese</p>
      <ul className="flex flex-col gap-2.5">
        {mesi.filter((m) => m.percentuale !== null).map((m) => (
          <li key={m.mese} className="grid grid-cols-[84px_minmax(0,1fr)_44px] items-center gap-2 text-sm">
            <span className="text-slate-600 first-letter:uppercase">{new Date(m.mese + '-15T12:00:00').toLocaleDateString('it-IT', { month: 'long' })}</span>
            <span className="h-3 rounded-full bg-bordo overflow-hidden"><span className="block h-full rounded-full bg-blue-600" style={{ width: `${m.percentuale}%` }} /></span>
            <b className="text-right tabular-nums">{m.percentuale}%</b>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Testata({ r, etichetta, kmMostrati, etichettaKm }) {
  const prove = recordPerProva(r.record).length
  return (
    <section aria-label="La stagione in numeri" className="bg-white rounded-3xl p-5 mb-3 shadow-card">
      <p className="text-xs font-bold tracking-widest text-slate-500 uppercase">La stagione in numeri</p>
      <p className="font-display text-[40px] font-extrabold leading-none mt-2">
        {r.percentuale === null ? '—' : `${r.percentuale}%`}
        <span className="font-sans text-sm font-semibold text-slate-500 tracking-normal"> di presenze</span>
      </p>
      <p className="text-[15px] text-slate-600 mt-2">{etichetta}</p>
      <div className="grid grid-cols-3 gap-2 mt-4">
        <Casella valore={km(kmMostrati)} etichetta={etichettaKm} />
        <Casella valore={prove} etichetta={prove === 1 ? 'prova migliorata' : 'prove migliorate'} />
        <Casella valore={r.gare} etichetta={r.gare === 1 ? 'gara nuotata' : 'gare nuotate'} />
      </div>
      {r.seduteSenzaPiano > 0 && (
        <p className="text-[13px] text-slate-500 mt-3">
          I km sono contati solo quando l'allenamento è scritto e pubblicato nell'app: {r.seduteSenzaPiano === 1 ? 'ne manca 1' : `ne mancano ${r.seduteSenzaPiano}`} su {r.sedute}.
        </p>
      )}
    </section>
  )
}

function scaricaCsv(r, nome) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([tabellaCsv(r)], { type: 'text/csv;charset=utf-8' }))
  link.download = nome
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}

// Coach: la stagione della squadra, da mandare al presidente con un tocco
export function StagioneSquadra({ squadra }) {
  const { r, barra, inizio } = useStagione(async (da, a) => {
    const d = await caricaSquadra(squadra.id, da, a)
    return { ...riassuntoSquadra({ ...d, da, a }), mesi: mesiPresenze(d.presenze) }
  }, squadra.id)
  return (
    <>
      {barra}
      {r && (
        <div className="lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
          <div>
            <Testata r={r} kmMostrati={r.metriTotali} etichettaKm="km, tutti insieme"
              etichetta={r.segnati ? `${r.presenti} presenze in ${r.sedute} ${r.sedute === 1 ? 'allenamento' : 'allenamenti'}, ${r.atleti.length} atleti.` : 'In questa stagione non ci sono presenze segnate.'} />
            {(r.segnati > 0 || r.gare > 0) && (
              <div className="grid gap-2 mb-3">
                <CondividiTesto etichetta="Manda il riepilogo" testo={testoSquadra(r, `${squadra.nome}, stagione ${nomeStagione(inizio)}`)} />
                <button type="button" onClick={() => scaricaCsv(r, `stagione-${nomeStagione(inizio).replace('/', '-')}.csv`)}
                  className="cliccabile w-full min-h-[48px] rounded-2xl bg-white border border-linea text-blue-600 font-bold">Scarica la tabella per Excel</button>
                <p className="text-xs text-slate-500 text-center">Conta gli atleti che sono in squadra oggi.</p>
              </div>
            )}
            <Mesi mesi={r.mesi} />
          </div>
          <div>
            <TabellaAtleti atleti={r.atleti} />
            <RecordSquadra record={recordPerProva(r.record)} titolo="Quanto sono migliorati" />
          </div>
        </div>
      )}
    </>
  )
}

// Atleta: la sua stagione, con gli stessi conti
export function StagioneAtleta({ atletaId, squadraId }) {
  const { r, barra } = useStagione(async (da, a) => {
    const ok = ({ data, error }) => { if (error) throw error; return data || [] }
    const storia = addGiorni(da, -365)
    const mie = (tabella, colonne) => supabase.from(tabella).select(colonne).eq('atleta_id', atletaId)
    const [p, pr, al, g, ex] = (await Promise.all([
      squadraId ? caricaTutto(() => supabase.from('allenamenti_squadra').select('id, data, righe, pubblicato, visibilita').eq('squadra_id', squadraId).eq('pubblicato', true).gte('data', da).lte('data', a)) : { data: [] },
      caricaTutto(() => mie('presenze', 'atleta_id, data, stato').gte('data', da).lte('data', a)),
      caricaTutto(() => mie('allenamenti', 'id, atleta_id, data_allenamento, tipo_lavoro, distanza, stile, passaggi').gte('data_allenamento', storia).lte('data_allenamento', a)),
      caricaTutto(() => mie('gare', 'id, atleta_id, nome_gara, distanza, stile, vasca, tempo, data_gara').eq('da_confermare', false).gte('data_gara', storia).lte('data_gara', a)),
      caricaTutto(() => mie('allenamenti_extra', 'atleta_id, data, metri').eq('stato', 'accettato').gte('data', da).lte('data', a)),
    ])).map(ok)
    const r = riassuntoSquadra({ atleti: [{ id: atletaId }], piani: p, presenze: pr, allenamenti: al, gare: g.filter((x) => x.tempo), extra: ex, da, a })
    return { ...r, mesi: mesiPresenze(pr) }
  }, atletaId)
  return (
    <>
      {barra}
      {r && (
        <div className="lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
          <div>
            <Testata r={r} kmMostrati={r.metriTotali} etichettaKm="km nuotati"
              etichetta={r.segnati ? `${r.presenti} ${r.presenti === 1 ? 'allenamento fatto' : 'allenamenti fatti'} su ${r.segnati}.` : 'Il coach non ha segnato presenze in questa stagione.'} />
            <Mesi mesi={r.mesi} />
          </div>
          <RecordSquadra record={recordPerProva(r.record)} titolo="I tuoi miglioramenti" />
        </div>
      )}
    </>
  )
}
