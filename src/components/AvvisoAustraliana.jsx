import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { dataLocale } from '../lib/lavori'
import Icona from './Icona'

// In Oggi, il giorno della gara interna e la vigilia: un tocco e si è nel tabellone.
// Guardando proprio il giorno della gara non serve: ci sono già le batterie (AustralianaDelGiorno)
export default function AvvisoAustraliana({ squadraId, giorno }) {
  const [gara, setGara] = useState(null)
  useEffect(() => {
    if (!squadraId) return
    let attivo = true
    const domani = new Date()
    domani.setDate(domani.getDate() + 1)
    supabase.from('gare_australiane').select('id, nome, data').eq('squadra_id', squadraId)
      .gte('data', dataLocale()).lte('data', dataLocale(domani)).order('data').limit(1)
      .then(({ data }) => { if (attivo) setGara(data?.[0] || null) })
    return () => { attivo = false }
  }, [squadraId])
  if (!gara || gara.data === giorno) return null
  return (
    <Link to="/australiana" className="cliccabile bg-blue-600 text-white rounded-3xl p-4 mb-3 flex items-center gap-3 shadow-card">
      <Icona nome="medaglia" />
      <span className="flex-1 min-w-0">
        <span className="block font-bold truncate">{gara.nome}</span>
        <span className="block text-sm">{gara.data === dataLocale() ? 'Oggi: guarda batterie e tempi' : 'Domani: guarda le batterie'}</span>
      </span>
      <Icona nome="freccia" className="w-5 h-5 shrink-0" />
    </Link>
  )
}
