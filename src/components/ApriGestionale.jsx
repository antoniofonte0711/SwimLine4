import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import Icona from './Icona'

// Nel Profilo di coach e capi società: la porta del gestionale da computer
export default function ApriGestionale() {
  const [si, setSi] = useState(false)
  useEffect(() => {
    let attivo = true
    supabase.rpc('gestisco_squadre').then(({ data }) => { if (attivo) setSi(data === true) })
    return () => { attivo = false }
  }, [])
  if (!si) return null
  return (
    <Link to="/gestione" className="bg-white rounded-3xl p-5 shadow-card mb-3 flex items-center gap-3">
      <Icona nome="gruppo" className="w-6 h-6 text-blue-600 shrink-0" />
      <span><b className="block text-abisso">Gestionale squadre</b><span className="text-xs text-slate-500">Atleti, certificati, presenze e codici. Si usa meglio dal computer.</span></span>
    </Link>
  )
}
