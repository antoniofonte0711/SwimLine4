import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { BOTTONE_PIENO, plurale, Salvato } from './ui'

const A_CHI = [['tutti', 'Tutti'], ['atleti', 'Atleti'], ['genitori', 'Genitori'], ['coach', 'Coach'], ['capi', 'Capi società']]
const SCELTA = 'mt-1 w-full min-h-[46px] border border-slate-300 rounded-xl px-3 text-[15px] bg-white'

// Manda il modello scelto e mostra gli invii con quanti l'hanno letto
export default function InviaModello({ modello, daSalvare, societa, societaFissa }) {
  const [dove, setDove] = useState('')
  const [a, setA] = useState('tutti')
  const [esito, setEsito] = useState('')
  const [invio, setInvio] = useState(false)
  const [storico, setStorico] = useState([])
  const id = societaFissa || dove
  const nomeSocieta = (x) => (x ? societa.find((s) => s.id === x)?.nome || 'Società eliminata' : 'Tutte le società')
  const nomeA = (x) => A_CHI.find((v) => v[0] === x)?.[1] || x

  const carica = useCallback(async () => {
    const { data } = await supabase.rpc('admin_invii', { p_societa: societaFissa || null })
    setStorico(data || [])
  }, [societaFissa])
  useEffect(() => { carica() }, [carica])

  async function invia() {
    if (!window.confirm(`Mandare "${modello.nome}" a: ${nomeA(a)}, ${nomeSocieta(id)}? Arriva subito e non si può ritirare.`)) return
    setInvio(true)
    setEsito('')
    const { data, error } = await supabase.rpc('admin_invia_modello', { p_modello: modello.id, p_societa: id || null, p_a: a })
    setInvio(false)
    if (error) return setEsito('Errore: ' + error.message)
    setEsito(`Mandato a ${plurale(data, 'persona', 'persone')}`)
    carica()
  }

  return (
    <>
      <section aria-label="Invio" className="bg-white border border-slate-200 rounded-2xl p-5">
        <h2 className="font-display text-[22px] font-extrabold">Invia</h2>
        <p className="text-sm text-slate-500 mb-3">Arriva come notifica nell’app. L’invio per email si accende con un servizio email.</p>
        <div className="flex items-end gap-3 flex-wrap">
          {!societaFissa && (
            <label className="text-sm font-bold text-slate-600 flex-1 min-w-[200px]">Società
              <select value={dove} onChange={(e) => setDove(e.target.value)} className={SCELTA}>
                <option value="">Tutte le società</option>
                {societa.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </label>
          )}
          <label className="text-sm font-bold text-slate-600 flex-1 min-w-[180px]">A chi
            <select value={a} onChange={(e) => setA(e.target.value)} className={SCELTA}>
              {A_CHI.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
          </label>
          <button type="button" onClick={invia} disabled={!modello || daSalvare || invio} className={BOTTONE_PIENO + ' disabled:opacity-50'}>{invio ? 'Mando…' : 'Invia'}</button>
        </div>
        {daSalvare && <p className="text-sm font-semibold text-amber-800 mt-2">Prima salva le modifiche.</p>}
        <div className="mt-2"><Salvato stato={esito} /></div>
      </section>

      <section aria-label="Inviati" className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        <h2 className="font-display text-[22px] font-extrabold px-5 pt-4">Inviati</h2>
        {storico.length === 0 ? <p className="px-5 pb-4 text-sm text-slate-500">Non hai ancora mandato niente.</p> : (
          <table className="w-full text-sm mt-2 min-w-[640px]">
            <thead><tr className="text-left text-xs font-extrabold uppercase text-slate-500">
              <th className="px-5 py-2">Modello</th><th className="px-2 py-2">A</th><th className="px-2 py-2">Quando</th><th className="px-5 py-2 w-[220px]">Letti</th>
            </tr></thead>
            <tbody>
              {storico.map((i) => (
                <tr key={i.id} className="border-t border-slate-100">
                  <td className="px-5 py-3"><b className="block">{i.nome}</b><span className="text-slate-500">{i.oggetto}</span></td>
                  <td className="px-2 py-3">{nomeA(i.a)}{!societaFissa && ` · ${nomeSocieta(i.societa_id)}`}</td>
                  <td className="px-2 py-3 whitespace-nowrap">{new Date(i.creato_il).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="px-5 py-3">
                    <span className="font-bold">{Number(i.lette)} di {i.persone}</span>
                    <span aria-hidden="true" className="block mt-1 h-1.5 rounded-full bg-slate-200 overflow-hidden"><span className="block h-full bg-emerald-600" style={{ width: `${(Number(i.lette) / i.persone) * 100}%` }} /></span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}
