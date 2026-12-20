import { useState } from 'react'
import { normalizzaTempo, tempoValido } from '../lib/tempo'
import {
  FINALI, MASSIMO, NP, TURNI, arriviFinale, classifica, componi, corsiaDi, daCreare, esito, inCorso, mancanti,
  PROVE, estrai, provaDi, nomeBatteria, nomeFase, pariDaDecidere, percorso, ripescaggioDaRifare, sorteggia, tempoDi, vincitore,
} from '../lib/australiana'

const CAMPO = 'min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white'
const PRINCIPALE = 'cliccabile w-full min-h-[52px] rounded-2xl bg-blue-600 text-white font-bold px-4'
const SECONDARIO = 'cliccabile min-h-[44px] rounded-2xl bg-schiuma text-blue-600 text-sm font-bold px-4'
const TUTTE = [...TURNI, ...FINALI.arg, ...FINALI.oro]

// La gara estratta per un turno: il coach la estrae o la sceglie, tutti la vedono
export function Prova({ stato, fase, fai }) {
  const p = provaDi(stato, fase)
  if (!fai) {
    return p
      ? <p className="mx-1 mb-2 inline-block rounded-full bg-blue-600 text-white font-display font-extrabold text-lg px-4 py-1.5">{p}</p>
      : <p className="px-1 mb-2 text-sm font-semibold text-slate-500">Gara da estrarre</p>
  }
  return (
    <div className="bg-white rounded-3xl p-3 mb-3 shadow-card flex flex-wrap items-center gap-2">
      <span className="text-sm font-semibold text-slate-600">Gara del turno</span>
      <select aria-label="Gara del turno" value={p} onChange={(e) => fai({ tipo: 'prova', fase, testo: e.target.value })}
        className={`${CAMPO} flex-1 min-w-[180px] ${p ? '' : 'text-slate-500'}`}>
        <option value="">Da estrarre</option>
        {[...new Set([...PROVE, ...(p ? [p] : [])])].map((x) => <option key={x}>{x}</option>)}
      </select>
      <button type="button" className={SECONDARIO} onClick={() => fai({ tipo: 'prova', fase, testo: estrai(stato) })}>Estrai a caso</button>
    </div>
  )
}
const SPIEGA = {
  t1: 'Batterie a sorteggio. Non esce nessuno: i tempi di tutti decidono chi va in A, B, C e D.',
  t2: 'L\'ultimo scende di una batteria, il primo sale. Non esce nessuno.',
  t3: 'Escono il 5° di C e il 5° di D. 4° e 5° di A, 4° di B e i primi di C e D vanno al ripescaggio.',
  rip: 'Non esce nessuno: l\'arrivo decide in quale batteria si nuota il Turno 4.',
  t4: 'Da A passano in 3 e da B in 2: Finale Oro. Da C passano in 3 e da D in 2: Finale Argento.',
}
const spiega = (f) => SPIEGA[f] || 'A ogni giro esce l\'ultimo, finché ne resta uno.'
const coloreEsito = (e) => {
  if (e === 'Eliminato') return 'bg-slate-100 text-slate-600'
  if (/^(Sale|Finale|Vince|Passa)/.test(e)) return 'bg-emerald-50 text-stato-ok'
  if (/^(Scende|Ripescaggio)/.test(e)) return 'bg-amber-50 text-stato-attenzione'
  return 'bg-schiuma text-blue-600'
}

// Casella del tempo: si salva uscendo dalla casella (o con Invio), solo se il tempo è scritto bene
function CasellaTempo({ valore, nome, onSalva }) {
  const salvato = valore === NP ? '' : valore
  const [testo, setTesto] = useState(null) // null = non sto scrivendo
  const [errore, setErrore] = useState(false)
  function esci() {
    if (testo === null) return
    const t = normalizzaTempo(testo)
    if (t && !tempoValido(t)) return setErrore(true)
    setErrore(false)
    setTesto(null)
    if (t !== salvato) onSalva(t)
  }
  function invio(e) {
    if (e.key !== 'Enter') return
    const campi = [...document.querySelectorAll('input[data-tempo]')]
    const dopo = campi[campi.indexOf(e.currentTarget) + 1]
    if (dopo) dopo.focus()
    else e.currentTarget.blur()
  }
  const scritto = testo ?? salvato
  const capito = testo !== null ? normalizzaTempo(testo) : ''
  // ' e " come negli allenamenti: due tasti sotto la casella mentre si scrive (non tolgono il cursore dalla casella)
  const tasto = (c, nomeTasto) => (
    <button key={c} type="button" aria-label={`Inserisci ${nomeTasto}`} tabIndex={-1}
      onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}
      onClick={() => { setErrore(false); setTesto((testo ?? salvato) + c) }}
      className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-slate-600 font-bold">{c}</button>
  )
  return (
    <div className="flex flex-col items-end">
      <input data-tempo value={scritto} placeholder={valore === NP ? 'NP' : 'tempo'} aria-label={`Tempo di ${nome}`}
        aria-invalid={errore || undefined} inputMode="decimal" autoComplete="off" enterKeyHint="next"
        onChange={(e) => { setErrore(false); setTesto(e.target.value) }} onBlur={esci} onKeyDown={invio}
        className={`w-[88px] min-h-[44px] border rounded-campo px-1 text-center text-[16px] font-bold tabular-nums text-abisso focus:outline-none focus:ring-2 ${errore ? 'border-red-500 ring-2 ring-red-200' : 'border-slate-200 bg-bordo focus:ring-blue-400 focus:bg-white'}`} />
      {testo !== null && (
        <span className="flex items-center gap-1 mt-1">
          {capito && capito !== testo && tempoValido(capito) && <span className="text-xs text-slate-500 mr-1">{capito}</span>}
          {tasto("'", 'minuti')}{tasto('"', 'secondi')}
        </span>
      )}
      {errore && <span role="alert" className="text-xs text-red-600 mt-1 max-w-[150px] text-right">Scrivilo come 59"50 oppure 1'22"34</span>}
    </div>
  )
}

function Batteria({ stato, fase, indice, nomi, io, fai }) {
  const [aperto, setAperto] = useState(null)
  const ids = stato.batterie[fase][indice]
  const corsia = (id) => corsiaDi(ids.indexOf(id))
  const tutti = ids.length > 0 && ids.every((id) => tempoDi(stato, fase, id))
  const ordine = classifica(stato, fase, ids)
  // chi scrive i tempi li vede sempre per corsia; gli altri, a batteria finita, per arrivo
  const righe = fai || !tutti ? [...ids].sort((a, b) => corsia(a) - corsia(b)) : ordine
  const altri = stato.batterie[fase].flat().filter((id) => !ids.includes(id))
  const mia = !!io && ids.includes(io)
  return (
    <section className={`rounded-3xl p-4 shadow-card ${mia ? 'bg-schiuma ring-[3px] ring-inset ring-blue-600' : 'bg-white'}`}>
      <div className="flex items-center justify-between gap-2 mb-1">
        <h3 className="font-display text-lg font-extrabold text-abisso">{nomeBatteria(fase, indice)}</h3>
        {mia && <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-600 text-white">La tua</span>}
      </div>
      {!ids.length && <p className="text-sm text-slate-500">Nessuno in questa batteria.</p>}
      <ul className={`divide-y ${mia ? 'divide-blue-200' : 'divide-slate-100'}`}>
        {righe.map((id) => {
          const t = tempoDi(stato, fase, id)
          const e = esito(stato, fase, indice, id)
          return (
            <li key={id} className="py-2">
              <div className="flex items-center gap-2">
                <span className={`w-9 h-9 shrink-0 rounded-campo font-extrabold flex items-center justify-center ${id === io ? 'bg-blue-600 text-white' : mia ? 'bg-white text-blue-600' : 'bg-schiuma text-blue-600'}`}><span className="sr-only">Corsia </span>{corsia(id)}</span>
                <span className="flex-1 min-w-0">
                  {fai ? (
                    <button type="button" onClick={() => setAperto(aperto === id ? null : id)} aria-expanded={aperto === id}
                      className="flex w-full min-h-[44px] items-center gap-1 text-left text-[15px] font-bold text-abisso">
                      <span className="min-w-0 break-words leading-tight">{nomi[id]}</span><span className="text-slate-400" aria-hidden="true">⋯</span>
                    </button>
                  ) : <span className={`block text-[15px] font-bold break-words ${id === io ? 'text-blue-600' : 'text-abisso'}`}>{nomi[id]}{id === io && ' (tu)'}</span>}
                  {tutti && (
                    <span className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-slate-500">{t === NP ? 'Non partito' : `${ordine.indexOf(id) + 1}°`}</span>
                      {e && <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${coloreEsito(e)}`}>{e}</span>}
                    </span>
                  )}
                </span>
                {fai ? (
                  <>
                    <CasellaTempo valore={t} nome={nomi[id]} onSalva={(valore) => fai({ tipo: 'tempo', fase, id, valore })} />
                    <button type="button" aria-label={`${nomi[id]} non partito`} aria-pressed={t === NP} disabled={!!stato.ritirati[id]}
                      onClick={() => fai({ tipo: 'tempo', fase, id, valore: t === NP ? '' : NP })}
                      className={`w-11 h-11 shrink-0 rounded-campo text-xs font-extrabold ${t === NP ? 'bg-abisso text-white' : 'bg-bordo text-slate-500'}`}>NP</button>
                  </>
                ) : <span className="text-[16px] font-bold tabular-nums text-abisso">{t}</span>}
              </div>
              {fai && aperto === id && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className={SECONDARIO} onClick={() => { fai({ tipo: 'ritira', id, si: !stato.ritirati[id] }); setAperto(null) }}>
                    {stato.ritirati[id] ? 'Riammetti' : 'Ritirato dalla gara'}
                  </button>
                  {altri.length > 0 && (
                    <select value="" aria-label={`Scambia ${nomi[id]} con`} className={`${CAMPO} flex-1 min-w-[160px]`}
                      onChange={(ev) => { fai({ tipo: 'scambia', fase, a: id, b: ev.target.value }); setAperto(null) }}>
                      <option value="">Scambia batteria con…</option>
                      {altri.map((x) => <option key={x} value={x}>{nomi[x]}</option>)}
                    </select>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// Pari tempo che decide qualcosa: si toccano gli atleti nell'ordine di arrivo
function Spareggio({ gruppo, fase, nomi, fai }) {
  const [ordine, setOrdine] = useState([])
  const restano = gruppo.filter((id) => !ordine.includes(id))
  function tocca(id) {
    const n = [...ordine, id]
    if (restano.length > 2) return setOrdine(n)
    fai({ tipo: 'spareggio', fase, ordine: [...n, ...restano.filter((x) => x !== id)] })
  }
  return (
    <section className="bg-amber-50 rounded-3xl p-4" role="alert">
      <p className="font-bold text-abisso">Stesso tempo: chi è arrivato {ordine.length ? 'subito dopo' : 'prima'}?</p>
      <p className="text-sm text-slate-600 mb-2">Da questo arrivo dipende chi passa. Se non si è visto, fate uno spareggio o tirate a sorte.</p>
      <div className="flex flex-wrap gap-2">
        {restano.map((id) => <button key={id} type="button" onClick={() => tocca(id)} className="cliccabile min-h-[44px] rounded-2xl bg-white text-abisso font-bold px-4 shadow-card">{nomi[id]}</button>)}
      </div>
    </section>
  )
}

function ClassificaTurno1({ stato, nomi, io }) {
  const ids = stato.batterie.t1.flat()
  if (!ids.every((id) => tempoDi(stato, 't1', id))) return null
  return (
    <section className="bg-white rounded-3xl p-4 shadow-card">
      <h3 className="font-display text-lg font-extrabold text-abisso mb-1">Classifica del Turno 1</h3>
      <ol className="text-[15px]">
        {classifica(stato, 't1', ids).map((id, i) => (
          <li key={id} className={`flex justify-between gap-2 py-1 ${i && i % 5 === 0 ? 'border-t-2 border-blue-200' : ''} ${id === io ? 'text-blue-600' : 'text-abisso'}`}>
            <span className="font-semibold min-w-0 break-words">{i + 1}° {nomi[id]}</span>
            <span className="font-bold tabular-nums">{tempoDi(stato, 't1', id)}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Podio({ stato, nomi }) {
  const finali = ['oro', 'arg'].filter((k) => vincitore(stato, k))
  if (!finali.length) return null
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 mb-3">
      {finali.map((k) => (
        <section key={k} className="bg-white rounded-3xl p-5 shadow-card">
          <h2 className="font-display text-xl font-extrabold text-abisso">{k === 'oro' ? 'Finale Oro' : 'Finale Argento'}</h2>
          <p className="text-xs font-bold tracking-widest text-slate-500 uppercase mt-1">Podio</p>
          <ol className="mt-2 space-y-2">
            {arriviFinale(stato, k).slice(0, 3).map((id, i) => (
              <li key={id} className={`flex items-center gap-3 rounded-2xl px-3 min-h-[52px] ${['bg-amber-100', 'bg-slate-100', 'bg-orange-100'][i]}`}>
                <span className="text-2xl" aria-hidden="true">{['🥇', '🥈', '🥉'][i]}</span>
                <span className={`font-extrabold text-abisso ${i ? 'text-base' : 'text-lg'}`}><span className="sr-only">{i + 1}° </span>{nomi[id]}</span>
              </li>
            ))}
          </ol>
          {arriviFinale(stato, k).length > 3 && (
            <p className="mt-2 text-sm text-slate-600">{arriviFinale(stato, k).slice(3).map((id, i) => `${i + 4}° ${nomi[id]}`).join(' · ')}</p>
          )}
        </section>
      ))}
    </div>
  )
}

export function Tabellone({ stato, nomi, io }) {
  return (
    <>
      <Podio stato={stato} nomi={nomi} />
      {TUTTE.filter((f) => stato.batterie[f]).reverse().map((f) => (
        <div key={f} className="mb-5">
          <h2 className="font-display text-xl font-extrabold text-abisso px-1">{nomeFase(f)}</h2>
          <p className="text-sm text-slate-600 px-1 mb-2">{spiega(f)}</p>
          <Prova stato={stato} fase={f} />
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {stato.batterie[f].map((_, i) => <Batteria key={i} stato={stato} fase={f} indice={i} nomi={nomi} io={io} />)}
            {f === 't1' && <ClassificaTurno1 stato={stato} nomi={nomi} io={io} />}
          </div>
        </div>
      ))}
    </>
  )
}

export function Gestione({ stato, nomi, fai: salva, onElimina }) {
  const aperte = inCorso(stato)
  const nuove = daCreare(stato)
  const create = TUTTE.filter((f) => stato.batterie[f])
  const [scelta, setScelta] = useState(null)
  const [tardi, setTardi] = useState('')
  const fase = stato.batterie[scelta] ? scelta : aperte[0] || create.at(-1)
  const mancano = mancanti(stato, fase).length
  // scritto l'ultimo tempo si resta qui a ricontrollare: al turno dopo si va con il tasto
  const fai = (azione) => { setScelta(fase); salva(azione) }
  const pronti = aperte.filter((f) => f !== fase && TUTTE.indexOf(f) > TUTTE.indexOf(fase))
  const pari = mancano ? [] : pariDaDecidere(stato, fase)
  const iniziato = Object.keys(stato.tempi.t1 || {}).length > 0
  function crea(f, rifai = false) {
    const daChiedere = rifai && (f !== 't1' || iniziato)
    if (daChiedere && !window.confirm(`${nomeFase(f)}: rifaccio le batterie. I tempi di questo turno e di quelli dopo si cancellano. Continuo?`)) return
    salva({ tipo: 'crea', fase: f, batterie: f === 't1' ? sorteggia(stato.atleti) : componi(stato, f), rifai })
    setScelta(f)
    window.scrollTo(0, 0)
  }
  function aggiungi(e) {
    e.preventDefault()
    if (!tardi.trim()) return
    fai({ tipo: 'aggiungi', atleta: { id: crypto.randomUUID(), nome: tardi.trim().slice(0, 60) } })
    setTardi('')
  }
  return (
    <>
      <Podio stato={stato} nomi={nomi} />
      <div className="flex gap-2 overflow-x-auto pb-2 mb-1" role="group" aria-label="Turni">
        {create.map((f) => (
          <button key={f} type="button" aria-pressed={f === fase} onClick={() => setScelta(f)}
            className={`shrink-0 min-h-[44px] rounded-full px-4 text-sm font-bold ${f === fase ? 'bg-blue-600 text-white' : 'bg-white text-slate-600'}`}>
            {nomeFase(f)}{aperte.includes(f) && <span aria-label=", in corso"> •</span>}
          </button>
        ))}
      </div>
      {ripescaggioDaRifare(stato) && (
        <div role="alert" className="bg-amber-50 rounded-3xl p-4 mb-3">
          <p className="text-sm font-semibold text-abisso mb-2">Hai corretto il Turno 3: al ripescaggio vanno persone diverse. Va rinuotato con i nomi giusti.</p>
          <button type="button" className={PRINCIPALE} onClick={() => crea('rip', true)}>Rifai il ripescaggio</button>
        </div>
      )}
      {!mancano && !pari.length && pronti.length > 0 && (
        <div className="space-y-2 mb-3">
          <p className="text-sm font-semibold text-stato-ok px-1">Tempi completi: chi si è qualificato è già passato. Controllali, poi vai avanti.</p>
          {pronti.map((f) => <button key={f} type="button" className={PRINCIPALE} onClick={() => { setScelta(f); window.scrollTo(0, 0) }}>Vai a: {nomeFase(f)}</button>)}
        </div>
      )}
      {nuove.length > 0 && (
        <div className="space-y-2 mb-3">
          {nuove.map((f) => <button key={f} type="button" className={PRINCIPALE} onClick={() => crea(f)}>Crea {nomeFase(f)}</button>)}
        </div>
      )}
      <h2 className="font-display text-xl font-extrabold text-abisso px-1">{nomeFase(fase)}</h2>
      <p className="text-sm text-slate-600 px-1 mb-2">{spiega(fase)}{mancano > 0 && <b className="text-abisso"> Tempi da scrivere: {mancano}.</b>}</p>
      <Prova stato={stato} fase={fase} fai={fai} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {pari.map((g) => <Spareggio key={g.join()} gruppo={g} fase={fase} nomi={nomi} fai={fai} />)}
        {stato.batterie[fase].map((_, i) => <Batteria key={fase + i} stato={stato} fase={fase} indice={i} nomi={nomi} fai={fai} />)}
        {fase === 't1' && <ClassificaTurno1 stato={stato} nomi={nomi} />}
      </div>
      {fase === 't1' && !Object.keys(stato.tempi.t2 || {}).length && stato.atleti.length < MASSIMO && (
        <form onSubmit={aggiungi} className="flex gap-2 mt-3">
          <input value={tardi} onChange={(e) => setTardi(e.target.value)} maxLength={60} aria-label="Nome di chi arriva in ritardo" placeholder="Chi arriva in ritardo: nome" className={`${CAMPO} flex-1 min-w-0`} />
          <button className={SECONDARIO}>Aggiungi</button>
        </form>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        {(fase === 't1' || componi(stato, fase)) && <button type="button" className={SECONDARIO} onClick={() => crea(fase, true)}>{fase === 't1' ? 'Sorteggia di nuovo' : 'Rifai questo turno'}</button>}
        <button type="button" onClick={onElimina} className="cliccabile min-h-[44px] rounded-2xl text-stato-errore text-sm font-bold px-4">Elimina la gara</button>
      </div>
    </>
  )
}

// Il turno che si nuota adesso (o l'ultimo finito): tutte le sue batterie. Con le due finali insieme, tutte e due
export function TurnoInCorso({ stato, nomi, io, fai }) {
  const aperte = inCorso(stato)
  const fasi = aperte.length ? aperte : TUTTE.filter((f) => stato.batterie[f]).slice(-1)
  return (
    <>
      <Podio stato={stato} nomi={nomi} />
      {fasi.map((f) => (
        <div key={f} className="mb-3">
          <h3 className="font-display text-xl font-extrabold text-abisso px-1">{nomeFase(f)}</h3>
          <p className="text-sm text-slate-600 px-1 mb-2">{spiega(f)}</p>
          <Prova stato={stato} fase={f} fai={fai} />
          <div className="grid grid-cols-1 gap-3">
            {stato.batterie[f].map((_, i) => <Batteria key={i} stato={stato} fase={f} indice={i} nomi={nomi} io={io} fai={fai} />)}
          </div>
        </div>
      ))}
    </>
  )
}

const FINE = { Eliminato: 'La tua gara finisce qui', Vince: 'Hai vinto!' }
// Riquadro blu: dove nuoto adesso, oppure com'è andata
export function Adesso({ stato, io, nomi }) {
  const strada = percorso(stato, io)
  const adesso = strada.filter((x) => !x.tempo).at(-1)
  const conNome = adesso && /^t\d$/.test(adesso.fase) // ripescaggio e finali hanno una batteria sola
  return (
      <section className="bg-blue-600 text-white rounded-3xl p-5 mb-3 shadow-card" aria-live="polite">
        <p className="text-sm font-semibold">{nomi[io]}</p>
        {adesso ? (
          <>
            <p className="font-display text-2xl font-extrabold">{nomeFase(adesso.fase)}</p>
            <p className="text-lg font-bold">{conNome && `${nomeBatteria(adesso.fase, adesso.batteria)}, `}corsia {adesso.corsia}</p>
          </>
        ) : <p className="font-display text-2xl font-extrabold">{FINE[strada.at(-1)?.esito] || strada.at(-1)?.esito || 'Aspetta gli altri tempi'}</p>}
      </section>
  )
}

export function MiaGara({ stato, io, nomi }) {
  const strada = percorso(stato, io)
  return (
    <>
      <Adesso stato={stato} io={io} nomi={nomi} />
      <ul className="space-y-2">
        {strada.filter((x) => x.tempo).reverse().map((x) => (
          <li key={x.fase} className="bg-white rounded-3xl p-4 shadow-card flex items-center gap-3">
            <span className="flex-1 min-w-0">
              <span className="block font-bold text-abisso">{nomeFase(x.fase)}</span>
              <span className="block text-sm text-slate-500">Corsia {x.corsia}{x.posto && x.tempo !== NP ? `, ${x.posto}° in batteria` : ''}</span>
              {x.esito && <span className={`inline-block mt-1 text-xs font-bold px-2 py-0.5 rounded-full ${coloreEsito(x.esito)}`}>{x.esito}</span>}
            </span>
            <span className="text-lg font-extrabold tabular-nums text-abisso">{x.tempo}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

const REGOLE = [
  ['Turno 1: il sorteggio', 'Si sorteggiano 4 batterie. Non esce nessuno. I tempi di tutti si mettono in fila: i primi 5 vanno in batteria A, poi B, C e D.'],
  ['Turno 2: si sale e si scende', 'L\'ultimo di A scambia il posto con il primo di B. Lo stesso tra B e C e tra C e D. Non esce nessuno.'],
  ['Turno 3: i primi che escono', 'Si nuota nelle batterie nuove. Il 5° di C e il 5° di D sono eliminati: restano in 18.'],
  ['Ripescaggio', 'Nuotano 4° e 5° di A, 4° di B, 1° di C e 1° di D. Nessuno esce: il 1° va in batteria A, il 2° in B, il 3° in C, 4° e 5° in D.'],
  ['Turno 4: chi va in finale', 'Dalla A passano i primi 3 e dalla B i primi 2: Finale Oro. Dalla C i primi 3 e dalla D i primi 2: Finale Argento. Gli altri hanno finito.'],
  ['Finali', 'Si parte in 5 e a ogni giro esce l\'ultimo: 5, 4, 3, 2. Chi resta vince.'],
  ['Chi non parte', 'Chi non parte o è squalificato conta come ultimo. In finale esce lui, e gli altri passano al giro dopo.'],
  ['Corsie', 'Il primo della lista sta al centro (corsia 3), poi 4, 2, 5 e 1. Nel Turno 1 decide il sorteggio.'],
]
export const Regole = () => (
  <ol className="space-y-2">
    {REGOLE.map(([t, x]) => (
      <li key={t} className="bg-white rounded-3xl p-4 shadow-card"><p className="font-bold text-abisso">{t}</p><p className="text-[15px] text-slate-600">{x}</p></li>
    ))}
  </ol>
)
