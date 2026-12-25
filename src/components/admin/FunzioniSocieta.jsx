import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { DA_ACCENDERE, PERMESSI_SQUADRA, ricaricaRegole, sceltaCoach } from '../../lib/regole'
import { Gruppo, Interruttore, Interruttori, Salvato } from './ui'

// Gli stessi interruttori del gruppo, ma per tutti i gruppi della società insieme
export default function FunzioniSocieta({ squadre }) {
  const [righe, setRighe] = useState(null)
  const [stato, setStato] = useState('')
  const ids = squadre.map((s) => s.id).join(',')

  const carica = useCallback(async () => {
    const { data, error } = await supabase.from('impostazioni_squadra').select('squadra_id, permessi, permessi_coach').in('squadra_id', ids.split(','))
    if (error) return setStato('Errore: ' + error.message)
    setRighe(Object.fromEntries((data || []).map((r) => [r.squadra_id, r])))
  }, [ids])
  useEffect(() => { if (ids) carica() }, [carica, ids])

  if (!ids) return <p className="text-sm text-slate-500">Prima crea un gruppo.</p>
  if (!righe) return <Salvato stato={stato} />

  const vale = (id, k, base) => {
    const p = righe[id]?.permessi || {}
    return /^[ag]_/.test(k) ? !!(p[k] ?? (DA_ACCENDERE.includes(k) || base)) && sceltaCoach(righe[id]?.permessi_coach || {}, k) : !!(p[k] ?? base)
  }

  async function cambia(k, acceso) {
    setStato('Salvo…')
    for (const s of squadre) {
      const { error } = await supabase.from('impostazioni_squadra')
        .upsert({ squadra_id: s.id, permessi: { ...(righe[s.id]?.permessi || {}), [k]: acceso }, aggiornato: new Date().toISOString() }, { onConflict: 'squadra_id' })
      if (error) { await carica(); return setStato('Errore: ' + error.message) }
      if (acceso && /^[ag]_/.test(k)) {
        const { error: e } = await supabase.rpc('coach_imposta_interruttore', { p_squadra: s.id, p_chiave: k, p_valore: true })
        if (e) { await carica(); return setStato('Errore: ' + e.message) }
      }
    }
    await carica()
    ricaricaRegole()
    setStato('Salvato')
  }

  return (
    <>
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="font-display text-[34px] font-extrabold leading-tight mr-auto">Funzioni</h1>
        <Salvato stato={stato} />
      </div>
      <p className="text-sm text-slate-500 -mt-3">Valgono per tutti i gruppi di questa società.</p>
      {PERMESSI_SQUADRA.map(([titolo, nota, voci]) => (
        <Gruppo key={titolo} titolo={titolo} nota={nota}>
          <Interruttori>
            {voci.map(([k, nome, base]) => {
              const accesi = squadre.filter((s) => vale(s.id, k, base)).length
              const misto = accesi > 0 && accesi < squadre.length
              return <Interruttore key={k} etichetta={misto ? `${nome} (solo in alcuni gruppi)` : nome} acceso={accesi === squadre.length} onCambia={(v) => cambia(k, v)} />
            })}
          </Interruttori>
        </Gruppo>
      ))}
    </>
  )
}
