import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { PERMESSI_SQUADRA, creaPuo, ricaricaRegole, sceltaCoach, useRegole } from '../lib/regole'

// Il coach decide cosa vedono atleti e genitori della sua squadra (migrazione 78).
// Può solo spegnere: ciò che l'admin ha spento resta spento.
const GRUPPI = [['a_', 'Cosa vedono gli atleti'], ['g_', 'Cosa vedono i genitori']]
const VOCI = PERMESSI_SQUADRA.flatMap(([, , voci]) => voci)
// spente per tutta l'app dall'amministratore
const DA_APP = { a_punti: 'punti', a_vasca: 'vasca', g_orgoglio: 'orgoglio' }
// senza «Vedere l'allenamento del coach» non funzionano
const CON_ALLENAMENTO = ['a_tempi', 'a_vasca', 'a_difficolta']
const MANCA = 'Manca un aggiornamento del database (migrazione 78): la scelta non è stata salvata.'
const messaggio = (error) => (/function|schema cache/i.test(error.message) ? MANCA : error.message)

function Riga({ nome, nota, acceso, bloccato, onCambia }) {
  return (
    <button type="button" role="switch" aria-checked={acceso && !bloccato} disabled={bloccato} onClick={onCambia}
      className="cliccabile w-full flex items-center justify-between gap-3 min-h-[48px] py-1 text-left border-t border-slate-100 disabled:opacity-50">
      <span>
        <span className="block text-[15px] font-semibold">{nome}</span>
        {nota && <span className="block text-xs text-slate-500">{nota}</span>}
      </span>
      <span aria-hidden="true" className={`shrink-0 w-12 h-7 rounded-full p-0.5 transition-colors ${acceso && !bloccato ? 'bg-blue-600' : 'bg-slate-300'}`}>
        <span className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${acceso && !bloccato ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  )
}

export default function CosaVedonoGliAltri({ squadra }) {
  const { puo } = useRegole()
  const [righe, setRighe] = useState(null) // { permessi (admin), permessi_coach }
  const [aperto, setAperto] = useState('')
  const [errore, setErrore] = useState('')

  useEffect(() => {
    let attivo = true
    supabase.from('impostazioni_squadra').select('*').eq('squadra_id', squadra.id).maybeSingle()
      .then(({ data, error }) => {
        if (!attivo) return
        if (error) return setErrore(error.message)
        setRighe({ admin: data?.permessi || {}, coach: data?.permessi_coach || {} })
      })
    return () => { attivo = false }
  }, [squadra.id])

  if (!righe) return errore ? <p className="text-sm text-white bg-red-600 rounded-lg px-3 py-2 mb-3">{errore}</p> : null
  // permesso dall'admin (e dalle funzioni dell'app), senza guardare la scelta del coach
  const soloAdmin = creaPuo({ squadra: righe.admin, coach: { g_allenamento: true } })

  async function cambia(chiave, acceso) {
    const prima = righe
    setRighe({ ...righe, coach: { ...righe.coach, [chiave]: acceso } })
    setErrore('')
    const { error } = await supabase.rpc('coach_imposta_interruttore', { p_squadra: squadra.id, p_chiave: chiave, p_valore: acceso })
    if (error) {
      setRighe(prima)
      return setErrore(messaggio(error))
    }
    ricaricaRegole()
  }

  // la difficoltà è l'interruttore che il coach aveva già (migrazione 35): vale per tutta la squadra
  async function difficolta(acceso) {
    const prima = righe
    setRighe({ ...righe, admin: { ...righe.admin, c_difficolta: acceso } })
    setErrore('')
    const { error } = await supabase.rpc('imposta_funzione_squadra', { p_squadra: squadra.id, p_chiave: 'c_difficolta', p_valore: acceso })
    if (error) {
      setRighe(prima)
      return setErrore(messaggio(error))
    }
    ricaricaRegole()
  }

  return (
    <div className="bg-white rounded-3xl p-5 shadow-card mb-3">
      <p className="font-bold">Cosa vede la squadra</p>
      <p className="text-xs text-slate-500 mb-2">Accendi quello che vuoi mostrare, spegni il resto. Vale per tutta la squadra.</p>
      <Riga nome="Difficoltà dell'allenamento" nota={puo('difficolta') ? 'Il voto da 1 a 10, per tutti.' : 'Spenta dall’amministratore per tutta l’app.'}
        acceso={righe.admin.c_difficolta !== false} bloccato={!puo('difficolta')} onCambia={() => difficolta(righe.admin.c_difficolta === false)} />
      {GRUPPI.map(([prefisso, titolo]) => {
        const voci = VOCI.filter(([k]) => k.startsWith(prefisso))
        const spente = voci.filter(([k]) => !soloAdmin(k) || !sceltaCoach(righe.coach, k)).length
        return (
          <div key={prefisso} className="border-t border-slate-100">
            <button type="button" onClick={() => setAperto(aperto === prefisso ? '' : prefisso)} aria-expanded={aperto === prefisso}
              className="cliccabile w-full flex items-center justify-between gap-3 min-h-[52px] text-left">
              <span className="font-bold text-blue-600">{titolo}</span>
              <span className="text-xs text-slate-500">{spente ? `${spente} spente` : 'tutto acceso'} {aperto === prefisso ? '▴' : '▾'}</span>
            </button>
            {aperto === prefisso && voci.map(([k, nome]) => {
              const admin = !soloAdmin(k) || (DA_APP[k] && !puo(DA_APP[k]))
              const senzaPiano = CON_ALLENAMENTO.includes(k) && righe.coach.a_allenamento === false
              return (
                <Riga key={k} nome={nome} bloccato={admin || senzaPiano}
                  nota={admin ? 'Spento dall’amministratore' : senzaPiano ? 'Serve «Vedere l’allenamento del coach»' : ''}
                  acceso={sceltaCoach(righe.coach, k)} onCambia={() => cambia(k, !sceltaCoach(righe.coach, k))} />
              )
            })}
          </div>
        )
      })}
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-lg px-3 py-2 mt-2">{errore}</p>}
    </div>
  )
}
