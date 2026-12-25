import { useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { CERTIFICATI, GIORNI_AVVISO, daAvvisare, dataIt, nomeIntero, perUrgenza, statoCertificato } from '../../lib/segreteria'
import { BOTTONE, BOTTONE_PIENO, plurale, Scheda } from '../admin/ui'
import ChipCertificato from './ChipCertificato'

// Certificati medici: chi manca, chi è scaduto, chi scade presto, con l'avviso ad atleta e genitori
export default function Certificati({ squadra, dati, onCambiato }) {
  const [tutti, setTutti] = useState(false)
  const [invio, setInvio] = useState(false)
  const [esito, setEsito] = useState('')
  const [errore, setErrore] = useState('')

  const conta = (s) => dati.atleti.filter((a) => statoCertificato(a.certificato) === s).length
  const avvisabili = dati.atleti.filter((a) => daAvvisare(a))
  const righe = perUrgenza(dati.atleti).filter((a) => tutti || statoCertificato(a.certificato) !== 'ok')

  async function avvisa(atleti) {
    if (!window.confirm(atleti.length === 1 ? `Mandare l'avviso a ${atleti[0].nome} e ai suoi genitori?` : `Mandare l'avviso a ${atleti.length} atleti e ai loro genitori?`)) return
    setInvio(true)
    setErrore('')
    setEsito('')
    const { data, error } = await supabase.rpc('gestione_avvisa_certificato', { p_squadra: squadra.id, p_atleti: atleti.map((a) => a.id) })
    if (error) setErrore('Avviso non partito: ' + error.message)
    else setEsito(data ? `Avviso mandato a ${plurale(data, 'atleta', 'atleti')} e ai genitori collegati.` : 'Nessun avviso da mandare.')
    await onCambiato()
    setInvio(false)
  }

  // la data si salva quando si esce dal campo, non a ogni cifra scritta
  async function cambiaData(a, valore) {
    if ((valore || null) === (a.certificato || null)) return
    setErrore('')
    const { error } = await supabase.from('atleta_riferimenti')
      .upsert({ atleta_id: a.id, certificato_scadenza: valore || null, updated_at: new Date().toISOString() }, { onConflict: 'atleta_id' })
    if (error) setErrore('Non sono riuscito a salvare: ' + error.message)
    await onCambiato()
  }

  return (
    <>
      <div className="grid gap-3 grid-cols-2 xl:grid-cols-4">
        {Object.entries(CERTIFICATI).map(([k, nome]) => (
          <div key={k} className="bg-white border border-slate-200 rounded-2xl px-5 py-4">
            <b className="block font-display text-[28px] leading-none">{conta(k)}</b>
            <span className="text-sm text-slate-600">{nome}</span>
          </div>
        ))}
      </div>
      <Scheda titolo="Certificati medici" nota={`L'avviso arriva nell'app all'atleta e ai genitori collegati, al massimo una volta ogni ${GIORNI_AVVISO} giorni.`}
        azioni={(
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={tutti} onClick={() => setTutti(!tutti)} className={BOTTONE}>{tutti ? 'Nascondi chi è in regola' : 'Mostra anche chi è in regola'}</button>
            {avvisabili.length > 0 && <button type="button" disabled={invio} onClick={() => avvisa(avvisabili)} className={BOTTONE_PIENO}>{invio ? 'Mando…' : `Avvisa tutti (${avvisabili.length})`}</button>}
          </div>
        )}>
        {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mb-3">{errore}</p>}
        {esito && <p role="status" className="text-sm font-semibold text-emerald-700 bg-emerald-50 rounded-xl px-3 py-2 mb-3">{esito}</p>}
        {righe.length === 0 ? <p className="text-sm text-slate-500">{dati.atleti.length ? 'Tutti in regola.' : 'Ancora nessun atleta in questa squadra.'}</p> : (
          <div className="overflow-x-auto relative">
            <table className="w-full text-[15px]">
              <thead><tr className="text-left text-xs uppercase tracking-wide text-slate-500"><th className="py-2">Atleta</th><th>Stato</th><th>Scadenza</th><th>Genitori</th><th>Ultimo avviso</th><th><span className="sr-only">Azioni</span></th></tr></thead>
              <tbody>
                {righe.map((a) => (
                  <tr key={a.id} className="border-t border-slate-100">
                    <td className="py-2 pr-3 font-bold">{nomeIntero(a)}</td>
                    <td className="pr-3"><ChipCertificato scadenza={a.certificato} /></td>
                    <td className="pr-3 tabular-nums">
                      {dati.modifica ? (
                        <input key={a.certificato || ''} type="date" defaultValue={a.certificato || ''} aria-label={`Scadenza di ${nomeIntero(a)}`}
                          onBlur={(e) => cambiaData(a, e.target.value)} className="min-h-[40px] border border-slate-200 bg-bordo rounded-xl px-2.5 text-sm font-semibold" />
                      ) : dataIt(a.certificato) || '—'}
                    </td>
                    <td className="pr-3">{a.genitori || <span className="text-slate-500">Nessuno</span>}</td>
                    <td className="pr-3 text-slate-600">{a.avvisato_il ? new Date(a.avvisato_il).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }) : '—'}</td>
                    <td className="text-right">
                      {daAvvisare(a) && <button type="button" disabled={invio} aria-label={`Avvisa ${nomeIntero(a)}`} onClick={() => avvisa([a])} className="min-h-[40px] rounded-xl px-3 text-sm font-extrabold text-blue-600 hover:bg-schiuma">Avvisa</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Scheda>
    </>
  )
}
