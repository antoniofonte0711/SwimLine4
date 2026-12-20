import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { useGaraDalVivo } from '../lib/useAustraliana'
import { Adesso, TurnoInCorso } from './Australiana'

// L'australiana di un giorno: null = non c'è (o non si sa ancora). Si ricontrolla da sola: chi ha già Oggi aperto la vede comparire
export function useAustralianaDelGiorno(squadraId, giorno) {
  const [gara, setGara] = useState(null)
  useEffect(() => {
    let attivo = true
    setGara(null)
    if (!squadraId) return
    const leggi = () => supabase.from('gare_australiane').select('id, nome, data').eq('squadra_id', squadraId).eq('data', giorno)
      .order('created_at', { ascending: false }).limit(1)
      .then(({ data, error }) => { if (attivo && !error) setGara((g) => (g?.id === data?.[0]?.id ? g : data?.[0] || null)) })
    leggi()
    const t = setInterval(() => { if (document.visibilityState === 'visible') leggi() }, 15000)
    return () => { attivo = false; clearInterval(t) }
  }, [squadraId, giorno])
  return gara?.data === giorno ? gara : null
}

// In Oggi, il giorno della gara: tutte le batterie del turno in corso, con la propria evidenziata
export default function AustralianaDelGiorno({ id, gestisce }) {
  const { user } = useAuth()
  const { gara, stato, fai, daSalvare, problema } = useGaraDalVivo(id)
  if (!stato) return problema ? <p className="bg-white rounded-3xl p-5 mb-3 text-center text-slate-600 shadow-card">Non riesco a leggere la gara: controlla la connessione. Riprovo da solo.</p> : null
  const nomi = Object.fromEntries(stato.atleti.map((a) => [a.id, a.nome]))
  const io = stato.atleti.find((a) => a.profilo === user.id)?.id
  return (
    <section aria-label={gara.nome} className="mb-4">
      <h2 className="font-display text-2xl font-extrabold text-abisso px-1">{gara.nome}</h2>
      <p className="px-1 mb-3 text-[15px] font-semibold text-slate-600">Una gara estratta a ogni turno</p>
      {io && <Adesso stato={stato} io={io} nomi={nomi} />}
      {gestisce && <p className="px-1 mb-2 text-sm font-semibold text-slate-600">Scrivi i tempi qui sotto: finito un turno, chi si qualifica passa da solo.</p>}
      {gestisce && daSalvare > 0 && problema && <p role="status" className="bg-amber-50 text-abisso rounded-2xl p-3 mb-3 text-sm font-semibold">Non ancora salvato ({daSalvare}): i tempi restano su questo telefono e li rimando da solo.</p>}
      <TurnoInCorso stato={stato} io={io} nomi={nomi} fai={gestisce ? fai : undefined} />
      <Link to="/australiana" className="cliccabile w-full min-h-[52px] rounded-2xl bg-blue-600 text-white font-bold px-4 flex items-center justify-center">
        {gestisce ? 'Gestisci la gara e scrivi i tempi' : 'Vedi tutti i turni e le regole'}
      </Link>
    </section>
  )
}
