import { useState } from 'react'
import { Link } from 'react-router-dom'
import { dataLocale } from '../lib/lavori'
import { intervalloSettimana, km } from '../lib/riepilogo'
import { nomeCorto, testoSquadra, useRiassuntoSquadra } from '../lib/riepilogoSquadra'
import { secondiInTempo } from '../lib/tempo'
import { Confronto } from './Confronto'
import CondividiTesto from './CondividiTesto'
import Icona from './Icona'
import { useCardSettimana } from './RecapAtleta'

export function Casella({ valore, etichetta }) {
  return (
    <div className="bg-bordo rounded-2xl p-3 text-center">
      <p className="font-display text-2xl font-extrabold leading-none text-abisso">{valore}</p>
      <p className="text-[12px] font-semibold text-slate-500 mt-1 leading-tight">{etichetta}</p>
    </div>
  )
}

const elenco = (nomi) => (nomi.length < 2 ? nomi.join('') : `${nomi.slice(0, -1).join(', ')} e ${nomi[nomi.length - 1]}`)

// La settimana della squadra in una card. compatta: per la schermata Oggi del coach
export function CardSquadra({ r, squadra, compatta = false, titolo = 'Com\'è andata la settimana', onChiudi }) {
  return (
    <section className="bg-white rounded-3xl p-5 mb-3 shadow-card" aria-label="Com'è andata la settimana della squadra">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-bold tracking-widest text-slate-500 uppercase">{titolo}</p>
        {onChiudi && (
          <button type="button" onClick={onChiudi} aria-label="Chiudi il riepilogo" className="cliccabile w-11 h-11 -mt-3 -mr-3 rounded-full text-slate-500 hover:bg-bordo flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        )}
      </div>
      <p className="font-display text-[40px] font-extrabold leading-none mt-2">
        {r.percentuale === null ? '—' : `${r.percentuale}%`}
        <span className="font-sans text-sm font-semibold text-slate-500 tracking-normal"> di presenze</span>
      </p>
      <p className="text-[15px] text-slate-600 mt-2">
        {r.segnati === 0 ? 'Le presenze di questa settimana non sono ancora segnate.'
          : `${r.presenti} presenze su ${r.segnati}, in ${r.sedute} ${r.sedute === 1 ? 'allenamento' : 'allenamenti'}.`}
      </p>
      <Confronto ora={r} prima={r.prima} inCorso={r.a >= dataLocale()} campoKm="metriMedi" unita="%" />

      <div className="grid grid-cols-3 gap-2 mt-4">
        <Casella valore={km(r.metriMedi)} etichetta="km a testa, in media" />
        <Casella valore={r.record.length} etichetta={r.record.length === 1 ? 'record personale' : 'record personali'} />
        <Casella valore={r.gare} etichetta={r.gare === 1 ? 'gara nuotata' : 'gare nuotate'} />
      </div>
      {r.seduteSenzaPiano > 0 && (
        <p className="text-[13px] text-slate-500 mt-3">
          {r.seduteSenzaPiano === 1 ? 'Un allenamento non è scritto' : `${r.seduteSenzaPiano} allenamenti non sono scritti`} (o non pubblicati) nell'app: quei km non sono contati.
        </p>
      )}
      {r.maiVisti.length > 0 && (
        <p className="text-sm text-amber-800 bg-amber-50 rounded-2xl px-4 py-3 mt-3">
          <b>Mai presenti questa settimana:</b> {elenco(r.maiVisti.map(nomeCorto))}<br />Magari basta un messaggio.
        </p>
      )}
      {compatta
        ? <Link to={`/riepilogo?settimana=${r.da}`} className="cliccabile flex items-center justify-center min-h-[48px] font-bold text-blue-600 bg-schiuma rounded-2xl mt-4">Vedi atleta per atleta</Link>
        : r.segnati > 0 && (
          <div className="mt-4">
            <CondividiTesto etichetta="Manda il riassunto alla squadra" testo={testoSquadra(r, `${squadra.nome}, settimana ${intervalloSettimana(r.da)}`)} />
            <p className="text-xs text-slate-500 text-center mt-2">Contiene i numeri della squadra e i record, non chi è mancato.</p>
          </div>
        )}
    </section>
  )
}

// Oggi del coach, da sabato a lunedì
export function SettimanaCoachOggi({ squadra, giorno }) {
  const { lunedi, titolo, chiudi } = useCardSettimana(giorno)
  const { dati } = useRiassuntoSquadra(squadra?.id, lunedi)
  if (!lunedi || !dati || (!dati.segnati && !dati.gare)) return null
  return <CardSquadra r={dati} squadra={squadra} compatta titolo={titolo} onChiudi={chiudi} />
}

const VISIBILI = 6
function Lista({ titolo, icona, righe }) {
  const [tutte, setTutte] = useState(false)
  if (!righe.length) return null
  return (
    <section aria-label={titolo} className="bg-white rounded-3xl p-5 mb-3 shadow-card">
      <p className="text-sm font-bold text-abisso mb-1 flex items-center gap-2">
        <Icona nome={icona} className="w-5 h-5 text-blue-600" /> {titolo}
      </p>
      <ul>
        {(tutte ? righe : righe.slice(0, VISIBILI)).map((x) => (
          <li key={x.k} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-x-3 py-2.5 border-t border-linea first:border-t-0">
            <span className="text-sm font-semibold text-abisso">{x.nome} <span className="font-medium text-slate-500">{x.sotto}</span></span>
            <b className="text-[15px] text-abisso tabular-nums">{x.tempo}</b>
            {x.meglio && <span className="text-[13px] font-bold text-stato-ok tabular-nums min-w-[48px] text-right">−{x.meglio}</span>}
          </li>
        ))}
      </ul>
      {righe.length > VISIBILI && (
        <button type="button" onClick={() => setTutte(!tutte)} className="cliccabile min-h-[44px] text-sm font-bold text-blue-600">
          {tutte ? 'Mostra meno' : `Mostra tutti (${righe.length})`}
        </button>
      )}
    </section>
  )
}

// record con o senza il nome dell'atleta (la stagione dell'atleta è solo sua)
export function RecordSquadra({ record, titolo = 'Record personali' }) {
  return (
    <Lista titolo={titolo} icona="medaglia" righe={record.map((x) => ({
      k: (x.atleta || '') + x.rif, nome: x.atleta || x.etichetta,
      sotto: `${x.atleta ? `${x.etichetta} ` : ''}${x.gara ? 'in gara' : `· ${x.tipo}`}`, tempo: secondiInTempo(x.sec), meglio: secondiInTempo(x.meglio),
    }))} />
  )
}

export function GareDellaSettimana({ gare }) {
  return (
    <Lista titolo="Gare nuotate" icona="coppa" righe={gare.map((x) => ({
      k: x.id, nome: x.atleta, sotto: `${x.distanza} ${String(x.stile || '').toLowerCase()}`, tempo: x.tempo,
    }))} />
  )
}

// Atleta per atleta: presenze, km, record
export function TabellaAtleti({ atleti }) {
  if (!atleti.length) return null
  return (
    <section aria-label="Atleta per atleta" className="bg-white rounded-3xl p-5 mb-3 shadow-card">
      <p className="font-bold mb-2">Atleta per atleta</p>
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-slate-500">
            <th className="text-left font-semibold pb-2">Nome</th>
            <th className="text-right font-semibold pb-2">Presenze</th>
            <th className="text-right font-semibold pb-2">Km</th>
            <th className="text-right font-semibold pb-2">Record</th>
          </tr>
        </thead>
        <tbody>
          {atleti.map((x) => (
            <tr key={x.id} className="border-t border-linea">
              <td className="py-2.5 pr-2 font-semibold text-abisso">
                <Link to={`/squadra/presenze/${x.id}`} className="inline-flex items-center min-h-[28px]">{nomeCorto(x)}</Link>
              </td>
              <td className="py-2.5 text-right">
                {x.presenti + x.assenti ? <>{x.presenti}<span className="text-slate-500">/{x.presenti + x.assenti}</span></> : <span className="text-slate-500">–</span>}
              </td>
              <td className="py-2.5 text-right">{x.metri ? km(x.metri) : <span className="text-slate-500">–</span>}</td>
              <td className="py-2.5 text-right">{x.record.length || <span className="text-slate-500">–</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
