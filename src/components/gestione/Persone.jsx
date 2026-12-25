import { useState } from 'react'
import { Copia, messaggioIngresso } from '../admin/NuovaSocieta'
import { BOTTONE_PIENO, Scheda } from '../admin/ui'

const PIANO_B = 'min-h-[40px] rounded-xl px-3 text-sm font-extrabold bg-slate-100 text-slate-600'
const RUOLI = { atleta: 'Atleta', genitore: 'Genitore', admin: 'Atleta' }

// Chi c'è in squadra: richieste da approvare, spostamenti, codice per entrare e coach
export default function Persone({ squadra, sorelle, massimo, fai }) {
  const [cerca, setCerca] = useState('')
  const persone = squadra.persone.filter((p) => p.nome.toLowerCase().includes(cerca.trim().toLowerCase()))
  const attesaCoach = squadra.coach.filter((c) => c.stato === 'in_attesa')

  return (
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
  )
}
