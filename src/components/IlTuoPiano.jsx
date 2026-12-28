import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { prossimoRinnovo, ultimoGiornoRimborso } from '../lib/acquisti'
import { disdiciRinnovo, spiegaErrore } from '../lib/compra'
import { PIANI } from '../lib/presentazione'
import { GIORNI_RIMBORSO } from '../../supabase/functions/compra/checkout'

// Il piano comprato online: quando si rinnova, disdetta e recesso entro 14 giorni (migrazione 102). Per gli altri non compare.
const giorno = (d) => new Date(d).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })
const CHIARO = 'min-h-[44px] w-full rounded-campo bg-schiuma px-4 font-bold text-blue-700 disabled:opacity-50'

function Acquisto({ a, ricarica }) {
  const [conferma, setConferma] = useState('') // 'disdici' | 'recedi'
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')
  const nome = PIANI.find((p) => p.id === a.piano)?.nome
  const rinnovo = giorno(prossimoRinnovo(a.creato_il))
  const ultimo = ultimoGiornoRimborso(a.creato_il, GIORNI_RIMBORSO)
  const puoRecedere = !a.rimborso_chiesto_il && ultimo > new Date()

  async function esegui() {
    setInvio(true)
    setErrore('')
    try {
      if (conferma === 'disdici') await disdiciRinnovo(a.sessione)
      else {
        const { error } = await supabase.rpc('chiedi_rimborso', { p_sessione: a.sessione })
        if (error) throw new Error(error.message)
      }
      setConferma('')
      await ricarica()
    } catch (e) {
      setErrore(conferma === 'disdici' && e.message === 'non_disponibile' ? 'Non riesco a disdire adesso. Riprova tra poco.' : conferma === 'disdici' ? spiegaErrore(e.message) : e.message)
    }
    setInvio(false)
  }

  return (
    <div className="border-t border-slate-100 py-3 first:border-t-0">
      <p className="font-display text-xl font-extrabold text-abisso">{nome}</p>
      <p className="text-sm text-slate-500">
        {a.rimborso_chiesto_il ? `Rimborso chiesto il ${giorno(a.rimborso_chiesto_il)}. Ti avvisiamo quando è fatto.`
          : a.rinnovo_spento_il ? `Attivo fino al ${rinnovo}, poi non si rinnova.` : `Si rinnova il ${rinnovo}.`}
      </p>
      {conferma ? (
        <div className="mt-3 rounded-2xl bg-bordo p-4">
          <p className="mb-3 text-[15px] text-abisso">
            {conferma === 'disdici' ? `Il piano resta attivo fino al ${rinnovo}, poi non paghi più. Confermi?`
              : 'Recedi dal contratto e riavrai tutto l\'importo. A rimborso fatto il piano smette di funzionare: la squadra e i dati restano. Confermi?'}
          </p>
          <div className="flex gap-2">
            <button type="button" disabled={invio} onClick={esegui} className="min-h-[44px] flex-1 rounded-campo bg-blue-600 px-3 font-bold text-white disabled:opacity-50">
              {invio ? 'Un attimo…' : conferma === 'disdici' ? 'Conferma la disdetta' : 'Conferma il recesso'}
            </button>
            <button type="button" disabled={invio} onClick={() => { setConferma(''); setErrore('') }} className="min-h-[44px] rounded-campo bg-white px-4 font-bold text-slate-600">Annulla</button>
          </div>
        </div>
      ) : (
        <div className="mt-3 grid gap-2">
          {puoRecedere && <button type="button" onClick={() => setConferma('recedi')} className={CHIARO}>Recedi e chiedi il rimborso (entro il {giorno(ultimo)})</button>}
          {!a.rimborso_chiesto_il && !a.rinnovo_spento_il && a.abbonamento && <button type="button" onClick={() => setConferma('disdici')} className={CHIARO}>Disdici il rinnovo</button>}
        </div>
      )}
      {errore && <p role="alert" className="mt-3 rounded-xl bg-red-600 px-3 py-2 text-sm text-white">{errore}</p>}
    </div>
  )
}

export default function IlTuoPiano() {
  const { user } = useAuth()
  const [acquisti, setAcquisti] = useState([])
  const carica = useCallback(async () => {
    const { data } = await supabase.from('acquisti').select('sessione, piano, abbonamento, creato_il, rimborso_chiesto_il, rinnovo_spento_il')
      .eq('persona_id', user.id).eq('tipo', 'piano').eq('attivo', true).neq('abbonamento', 'omaggio').order('creato_il', { ascending: false })
    setAcquisti(data || [])
  }, [user.id])
  useEffect(() => { carica() }, [carica])

  if (!acquisti.length) return null
  return (
    <section className="mb-4 rounded-3xl bg-white p-5 shadow-card" aria-labelledby="il-tuo-piano">
      <h2 id="il-tuo-piano" className="text-sm font-bold text-slate-500">Il tuo piano</h2>
      <div>{acquisti.map((a) => <Acquisto key={a.sessione} a={a} ricarica={carica} />)}</div>
      <Link to="/condizioni" className="inline-flex min-h-[44px] items-center text-sm font-bold text-blue-700 underline">Condizioni di vendita</Link>
    </section>
  )
}
