import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { Marchio, Scritta } from '../components/Logo'
import { Copia, messaggioIngresso } from '../components/admin/NuovaSocieta'
import { BOTTONE_PIENO, plurale, Scheda, Scheletro } from '../components/admin/ui'

const PIANO_B = 'min-h-[40px] rounded-xl px-3 text-sm font-extrabold bg-slate-100 text-slate-600'
const RUOLI = { atleta: 'Atleta', genitore: 'Genitore', admin: 'Atleta' }

// Gestionale da computer (migrazione 92): il coach gestisce le sue squadre, il capo quelle della società
export default function Gestione() {
  const [squadre, setSquadre] = useState(null)
  const [massimo, setMassimo] = useState(0)
  const [errore, setErrore] = useState('')
  const [nuova, setNuova] = useState('')
  const [cerca, setCerca] = useState('')
  const [parametri, setParametri] = useSearchParams()

  const carica = useCallback(async () => {
    const [{ data, error }, soc] = await Promise.all([supabase.rpc('gestione_dati'), supabase.rpc('mia_societa')])
    if (error) setErrore('Non riesco a caricare le squadre: riprova tra poco.')
    setSquadre(data || [])
    setMassimo(soc.data?.massimo || 0)
  }, [])
  useEffect(() => { carica() }, [carica])

  async function fai(rpc, args, domanda) {
    if (domanda && !window.confirm(domanda)) return false
    setErrore('')
    const { error } = await supabase.rpc(rpc, args)
    if (error) setErrore(error.message)
    await carica()
    return !error
  }

  const squadra = squadre?.find((s) => s.id === parametri.get('squadra')) || squadre?.[0]
  const sorelle = squadra ? squadre.filter((s) => s.id !== squadra.id && s.societa_id && s.societa_id === squadra.societa_id) : []
  const gruppi = [...new Map((squadre || []).map((s) => [s.societa_id || '', s.societa || 'Le mie squadre'])).entries()]
  const persone = (squadra?.persone || []).filter((p) => p.nome.toLowerCase().includes(cerca.trim().toLowerCase()))
  const atleti = squadra?.persone.filter((p) => p.ruolo !== 'genitore').length || 0
  const attesaCoach = squadra?.coach.filter((c) => c.stato === 'in_attesa') || []
  const daFare = (s) => s.richieste.length + s.coach.filter((c) => c.stato === 'in_attesa').length

  return (
    <div className="min-h-screen bg-bordo text-abisso">
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between gap-3">
        <span className="flex items-center gap-3 font-display text-[22px] font-extrabold">
          <Marchio className="w-11 h-11" /><Scritta className="h-6" /><span>Gestionale</span>
        </span>
        <Link to="/dashboard" className="min-h-[44px] rounded-xl px-4 bg-schiuma text-blue-600 font-extrabold text-sm flex items-center">Torna all'app</Link>
      </header>

      {!squadre ? <div className="p-6"><Scheletro righe={6} /></div> : !squadra ? (
        <p className="p-10 text-center text-slate-600">{errore || 'Non gestisci ancora nessuna squadra.'}</p>
      ) : (
        <div className="flex flex-col lg:flex-row gap-6 p-6 max-w-[1440px] mx-auto">
          <nav aria-label="Le squadre" className="lg:w-[270px] shrink-0 self-start w-full bg-white border border-slate-200 rounded-2xl overflow-hidden">
            {gruppi.map(([id, nome]) => (
              <div key={id}>
                <p className="px-4 pt-4 pb-2 text-xs font-extrabold uppercase tracking-wide text-slate-500">{nome}</p>
                {squadre.filter((s) => (s.societa_id || '') === id).map((s) => (
                  <button key={s.id} type="button" onClick={() => { setParametri({ squadra: s.id }); setCerca('') }} aria-current={s.id === squadra.id ? 'page' : undefined}
                    className={`w-full flex items-center gap-2 min-h-[52px] px-4 text-left font-semibold border-t border-slate-100 ${s.id === squadra.id ? 'bg-schiuma text-blue-600' : 'hover:bg-slate-50'}`}>
                    <span className="mr-auto">{s.nome}</span>
                    {daFare(s) > 0 && <span className="min-w-[24px] h-6 px-1.5 rounded-full bg-blue-600 text-white text-xs font-extrabold flex items-center justify-center" aria-label={`${daFare(s)} da approvare`}>{daFare(s)}</span>}
                  </button>
                ))}
              </div>
            ))}
            {squadra.capo && massimo > 0 && (
              <form className="p-3 border-t border-slate-100" onSubmit={async (e) => { e.preventDefault(); if (await fai('capo_crea_squadra', { p_nome: nuova })) setNuova('') }}>
                <input value={nuova} onChange={(e) => setNuova(e.target.value)} maxLength={60} aria-label="Nome della nuova squadra" placeholder="Nuova squadra"
                  className="w-full min-h-[44px] border border-slate-200 bg-bordo rounded-xl px-3 text-sm font-semibold mb-2" />
                <button type="submit" disabled={nuova.trim().length < 2} className={BOTTONE_PIENO + ' w-full disabled:opacity-50'}>+ Aggiungi squadra</button>
              </form>
            )}
          </nav>

          <main className="flex-1 min-w-0 flex flex-col gap-5">
            <div>
              <h1 className="font-display text-[34px] font-extrabold leading-tight">{squadra.nome}</h1>
              <p className="text-slate-600">{plurale(atleti, 'atleta', 'atleti')} · {plurale(squadra.persone.length - atleti, 'genitore', 'genitori')} · {squadra.capo ? 'sei il capo della società' : 'sei il coach'}</p>
            </div>
            {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2">{errore}</p>}

            <div className="flex flex-col xl:flex-row gap-5 items-start">
              <div className="flex-1 min-w-0 w-full flex flex-col gap-5">
                {squadra.persone_si && (squadra.richieste.length > 0 || attesaCoach.length > 0) && (
                  <Scheda titolo="Da approvare">
                    {[...squadra.richieste.map((r) => ({ ...r, tipo: RUOLI[r.ruolo] || r.ruolo, ok: () => fai('rispondi_domanda', { p_richiesta: r.id, p_accetta: true }), no: () => fai('rispondi_domanda', { p_richiesta: r.id, p_accetta: false }, `Rifiutare ${r.nome}?`) })),
                      ...attesaCoach.map((c) => ({ ...c, tipo: 'Coach', ok: () => fai('rispondi_coach_squadra', { p_squadra: squadra.id, p_coach: c.id, p_accetta: true }, `${c.nome} vedrà gli atleti di ${squadra.nome}. Approvare?`), no: () => fai('rispondi_coach_squadra', { p_squadra: squadra.id, p_coach: c.id, p_accetta: false }, `Rifiutare ${c.nome}?`) }))].map((x) => (
                      <div key={x.id} className="flex items-center gap-3 border-t border-slate-100 first:border-t-0 py-2">
                        <span className="mr-auto"><b>{x.nome}</b> <span className="text-sm text-slate-500">· {x.tipo}</span></span>
                        <button type="button" onClick={x.ok} className={BOTTONE_PIENO}>Approva</button>
                        <button type="button" onClick={x.no} className={PIANO_B}>Rifiuta</button>
                      </div>
                    ))}
                  </Scheda>
                )}

                <Scheda titolo="Persone">
                  <input type="search" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Cerca per nome…" aria-label="Cerca per nome"
                    className="w-full max-w-sm min-h-[44px] border border-slate-200 bg-bordo rounded-xl px-3 text-sm font-semibold mb-3" />
                  {persone.length === 0 ? <p className="text-sm text-slate-500">{squadra.persone.length ? 'Nessuno con questo nome.' : 'Ancora nessuno: manda il codice a chi deve entrare.'}</p> : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-[15px]">
                        <thead><tr className="text-left text-xs uppercase tracking-wide text-slate-500"><th className="py-2">Nome</th><th>Ruolo</th><th className="text-right">Azioni</th></tr></thead>
                        <tbody>
                          {persone.map((p) => (
                            <tr key={p.id} className="border-t border-slate-100">
                              <td className="py-2 font-bold">{p.nome}</td>
                              <td className="text-slate-600">{RUOLI[p.ruolo] || p.ruolo}</td>
                              <td>
                                {squadra.persone_si && (
                                  <div className="flex justify-end gap-2">
                                    {sorelle.length > 0 && (
                                      <select value="" aria-label={`Sposta ${p.nome}`} className="min-h-[40px] border border-slate-300 rounded-xl px-2 text-sm font-semibold bg-white"
                                        onChange={(e) => fai('gestione_sposta', { p_persona: p.id, p_squadra: e.target.value }, `Spostare ${p.nome} in ${sorelle.find((s) => s.id === e.target.value)?.nome}?`)}>
                                        <option value="" disabled>Sposta in…</option>
                                        {sorelle.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                                      </select>
                                    )}
                                    <button type="button" onClick={() => fai('togli_da_squadra', { p_persona: p.id }, `Togliere ${p.nome} da ${squadra.nome}? I suoi tempi restano.`)}
                                      className="min-h-[40px] rounded-xl px-3 text-sm font-extrabold text-red-700 bg-red-50">Togli</button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Scheda>
              </div>

              <aside className="w-full xl:w-[320px] shrink-0 flex flex-col gap-5">
                {squadra.codice && (
                  <Scheda titolo="Codice per entrare" nota={squadra.societa_id ? 'Vale per tutta la società.' : 'Vale per questa squadra.'}>
                    <p className="font-display text-[32px] font-extrabold tracking-widest text-center bg-schiuma rounded-2xl py-2 mb-3 select-all">{squadra.codice}</p>
                    <Copia testo={messaggioIngresso(squadra.societa || squadra.nome, squadra.codice)} classe={BOTTONE_PIENO + ' w-full'}>Copia il messaggio</Copia>
                  </Scheda>
                )}
                <Scheda titolo="Coach">
                  {squadra.coach.filter((c) => c.stato !== 'in_attesa').map((c) => (
                    <p key={c.id} className="py-1"><b>{c.nome}</b> <span className="text-sm text-slate-500">· {c.stato === 'primo' ? 'primo coach' : 'secondo coach'}</span></p>
                  ))}
                  {!squadra.coach.some((c) => c.stato === 'primo') && (squadra.codice_titolare ? (
                    <p className="text-sm text-slate-600">Nessun primo coach. Codice titolare: <b className="tracking-widest select-all">{squadra.codice_titolare.slice(0, 4)}-{squadra.codice_titolare.slice(4)}</b></p>
                  ) : squadra.capo && massimo > 0 ? (
                    <button type="button" onClick={() => fai('capo_codice_titolare', { p_squadra: squadra.id })} className={BOTTONE_PIENO}>Crea codice per il coach</button>
                  ) : <p className="text-sm text-slate-500">Nessun primo coach.</p>)}
                </Scheda>
              </aside>
            </div>
          </main>
        </div>
      )}
    </div>
  )
}
