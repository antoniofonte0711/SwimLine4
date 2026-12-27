import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

// In cima a Oggi: convocazioni a cui rispondere e il gruppo che ti aspetta (migrazione 99).
// Se le funzioni non ci sono ancora nella banca dati non compare niente.
export default function PerTe() {
  const [gare, setGare] = useState([])
  const [inviti, setInviti] = useState([])
  const [errore, setErrore] = useState('')

  const carica = useCallback(async () => {
    const [c, i] = await Promise.all([supabase.rpc('mie_convocazioni'), supabase.rpc('mi_aspettano')])
    setGare(Array.isArray(c.data) ? c.data : [])
    setInviti(Array.isArray(i.data) ? i.data : [])
  }, [])
  useEffect(() => { carica() }, [carica])

  async function rispondi(g, si) {
    const { error } = await supabase.rpc('rispondi_convocazione', { p_id: g.id, p_atleta: g.atleta_id, p_si: si })
    setErrore(error ? 'Non riesco a salvare la risposta: riprova.' : '')
    carica()
  }
  async function entra(i) {
    const { error } = await supabase.rpc('entra_da_lista', { p_id: i.id })
    if (error) return setErrore(error.message)
    window.location.reload()
  }

  if (!gare.length && !inviti.length) return null
  return (
    <div className="mb-3 flex flex-col gap-3">
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2">{errore}</p>}
      {inviti.map((i) => (
        <section key={i.id} className="bg-white text-abisso rounded-3xl p-4 shadow-card">
          <p className="font-bold">{i.societa || 'La squadra'} ti aspetta nel gruppo {i.squadra}</p>
          <button type="button" onClick={() => entra(i)} className="mt-2 w-full min-h-[46px] rounded-xl bg-blue-600 text-white font-extrabold">Chiedi di entrare</button>
        </section>
      ))}
      {gare.map((g) => (
        <section key={g.id + g.atleta_id} aria-label={`Convocazione ${g.nome}`} className="bg-white text-abisso rounded-3xl p-4 shadow-card">
          <p className="text-xs font-bold tracking-widest text-blue-700 uppercase">Convocazione{g.atleta ? ` · ${g.atleta}` : ''}</p>
          <p className="font-display text-xl font-extrabold">{g.nome}</p>
          <p className="text-sm text-slate-600 first-letter:uppercase">{new Date(g.data + 'T12:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}{g.luogo && ` · ${g.luogo}`}</p>
          {g.nota && <p className="text-sm text-slate-600">{g.nota}</p>}
          <div className="grid grid-cols-2 gap-2 mt-3" role="group" aria-label="La tua risposta">
            {[[true, 'Sì, ci sono', 'bg-emerald-600'], [false, 'No', 'bg-red-600']].map(([v, nome, colore]) => (
              <button key={nome} type="button" aria-pressed={g.risposta === v} onClick={() => rispondi(g, v)}
                className={`min-h-[48px] rounded-xl font-extrabold ${g.risposta === v ? `${colore} text-white` : 'bg-slate-100 text-slate-700'}`}>{g.risposta === v ? '✓ ' : ''}{nome}</button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
