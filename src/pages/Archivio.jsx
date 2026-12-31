import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { caricaTutto } from '../lib/caricaTutto'
import { useAuth } from '../context/AuthContext'
import AppShell from '../components/AppShell'
import Piazzamento from '../components/Piazzamento'
import ParzialiGara from '../components/ParzialiGara'
import SceltaFiglio, { useAtletaVisto } from '../components/SceltaFiglio'
import { SenzaSquadra } from '../components/PianoCard'
import { useMiaSquadra } from '../lib/pianoSquadra'
import { raggruppaArchivio } from '../lib/archivio'
import { ordinaPersone } from '../lib/persone'
import { dataLocale } from '../lib/lavori'
import ConEmoji from '../components/ConEmoji'

const CAMPO = 'w-full min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white'
const dataIt = (s) => new Date(s + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })

// Archivio gare: coach e admin vedono la squadra, l'atleta le sue, il genitore quelle del figlio. Sola lettura.
export default function Archivio() {
  const { ruolo } = useAuth()
  const coach = ruolo === 'coach' || ruolo === 'admin'
  const visto = useAtletaVisto()
  const { squadra, pronto: squadraPronta } = useMiaSquadra()
  const [atleti, setAtleti] = useState([])
  const [scelto, setScelto] = useState('')
  const [gare, setGare] = useState(null) // null = sto caricando
  const [errore, setErrore] = useState(false)
  const [aperte, setAperte] = useState({})

  useEffect(() => {
    let attivo = true
    async function carica() {
      let persone = []
      let ids = visto.atletaId ? [visto.atletaId] : []
      if (coach) {
        if (!squadra) return
        const { data, error } = await supabase.from('profiles').select('id, nome, cognome').in('role', ['atleta', 'admin']).eq('squadra_id', squadra.id).is('eliminato_il', null)
        if (error) return attivo && setErrore(true)
        persone = ordinaPersone(data)
        ids = persone.map((a) => a.id)
      }
      const r = ids.length
        ? await caricaTutto(() => supabase.from('gare').select('*').in('atleta_id', ids).lte('data_gara', dataLocale()))
        : { data: [] }
      if (!attivo) return
      setErrore(!!r.error)
      setAtleti(persone)
      setGare(r.data || [])
    }
    setGare(null)
    setErrore(false)
    carica()
    return () => { attivo = false }
  }, [coach, squadra?.id, visto.atletaId]) // eslint-disable-line react-hooks/exhaustive-deps

  const manifestazioni = useMemo(
    () => raggruppaArchivio((gare || []).filter((g) => !scelto || g.atleta_id === scelto), dataLocale()),
    [gare, scelto],
  )
  const nome = (id) => { const a = atleti.find((x) => x.id === id); return a ? `${a.nome} ${a.cognome}` : '' }
  const ordine = (a, b) => a.data_gara.localeCompare(b.data_gara) || nome(a.atleta_id).localeCompare(nome(b.atleta_id), 'it')
    || String(a.orario || '').localeCompare(String(b.orario || ''))

  const aspetta = coach ? !squadraPronta || (squadra && gare === null) : !visto.pronto || gare === null

  return (
    <AppShell titolo="Archivio gare" attiva="funzioni" indietro="/funzioni">
      {!coach && <SceltaFiglio visto={visto} cosa="le sue gare" />}
      {errore ? <p role="alert" className="text-sm text-white bg-red-600 rounded-2xl px-4 py-3">Non riesco a leggere le gare. Controlla la connessione e riapri la pagina.</p>
        : coach && squadraPronta && !squadra ? <SenzaSquadra />
        : aspetta ? <p className="text-center text-slate-500 py-8">Carico…</p>
        : (
          <>
            {coach && atleti.length > 0 && (
              <div className="bg-white rounded-3xl p-5 mb-3 shadow-card">
                <label htmlFor="archivio-atleta" className="block text-xs text-slate-500 mb-1"><ConEmoji>Atleta</ConEmoji></label>
                <select id="archivio-atleta" value={scelto} onChange={(e) => setScelto(e.target.value)} className={CAMPO}>
                  <option value="">Tutta la squadra</option>
                  {atleti.map((a) => <option key={a.id} value={a.id}>{a.nome} {a.cognome}</option>)}
                </select>
              </div>
            )}
            {!manifestazioni.length && <p className="text-center text-slate-500 py-8">Nessuna gara passata.</p>}
            {manifestazioni.map((m, i) => {
              const aperta = aperte[m.chiave] ?? i === 0
              return (
                <section key={m.chiave} className="bg-white rounded-3xl p-5 mb-3 shadow-card">
                  <button type="button" aria-expanded={aperta} onClick={() => setAperte({ ...aperte, [m.chiave]: !aperta })}
                    className="w-full min-h-[44px] flex items-center justify-between gap-3 text-left">
                    <span className="min-w-0">
                      <span className="block font-display text-lg font-extrabold text-abisso">{m.nome}</span>
                      <span className="block text-xs text-slate-500">
                        {m.da === m.a ? dataIt(m.da) : `${dataIt(m.da)} – ${dataIt(m.a)}`} · {m.righe.length} {m.righe.length === 1 ? 'gara' : 'gare'}
                      </span>
                    </span>
                    <span aria-hidden="true" className="text-slate-500">{aperta ? '▲' : '▼'}</span>
                  </button>
                  {aperta && [...m.righe].sort(ordine).map((g) => (
                    <div key={g.id} className="py-3 border-t border-gray-100">
                      <div className="flex items-start justify-between gap-3">
                        <span className="min-w-0">
                          {coach && <span className="block font-semibold truncate">{nome(g.atleta_id)}</span>}
                          <span className="block text-sm font-bold text-blue-700">{g.distanza} m {g.stile}</span>
                          {m.da !== m.a && <span className="block text-xs text-slate-500">{dataIt(g.data_gara)}</span>}
                        </span>
                        <span className="shrink-0 text-right">
                          {g.tempo ? <b className="text-blue-600 tabular-nums">{g.tempo}</b> : <span className="text-xs text-slate-500">senza tempo</span>}
                          {g.tempo && g.da_confermare && <span className="block text-xs text-yellow-700">da confermare</span>}
                        </span>
                      </div>
                      <ParzialiGara g={g} />
                      <Piazzamento g={g} />
                    </div>
                  ))}
                </section>
              )
            })}
          </>
        )}
    </AppShell>
  )
}
