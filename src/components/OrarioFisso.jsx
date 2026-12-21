import { useEffect, useState } from 'react'
import { dataLocale } from '../lib/lavori'
import { ORA_PRIMA, ORA_STESSO, SUBITO, orarioTesto, orarioValido } from '../lib/programmazione'
import { applicaOrario, daAggiornare, giaVisibili, leggiOrario, salvaOrario } from '../lib/orarioSquadra'
import ConEmoji from './ConEmoji'

const SCELTE = [['subito', 'Nessuno'], ['stesso', 'Il giorno stesso'], ['prima', 'La sera prima']]

// Calendario, solo coach: l'orario in cui atleti e genitori vedono ogni allenamento
export default function OrarioFisso({ squadra, giorno, onApplicato }) {
  const [dal, setDal] = useState(() => giorno || dataLocale())
  useEffect(() => { if (giorno) setDal(giorno) }, [giorno])
  const [orario, setOrario] = useState(SUBITO)
  const [bozza, setBozza] = useState(null) // la scelta mentre si modifica
  const [errore, setErrore] = useState('')
  const [ok, setOk] = useState('')
  const [invio, setInvio] = useState(false)

  useEffect(() => {
    let attivo = true
    setBozza(null)
    setOk('')
    leggiOrario(squadra.id).then((o) => { if (attivo) setOrario(o) })
    return () => { attivo = false }
  }, [squadra.id])

  const scegli = (modo) => setBozza(modo === 'subito' ? SUBITO : { modo, ora: bozza.ora || (modo === 'stesso' ? ORA_STESSO : ORA_PRIMA) })
  const completa = bozza && (bozza.modo === 'subito' || orarioValido(bozza))

  async function salva() {
    setInvio(true)
    setErrore('')
    const e = await salvaOrario(squadra.id, bozza)
    if (e) { setInvio(false); return setErrore(e) }
    setOrario(bozza)
    let messaggio = bozza.modo === 'subito' ? 'Orario fisso tolto.' : 'Salvato: vale per gli allenamenti che scrivi da ora.'
    if (bozza.modo !== 'subito') {
      const lista = await daAggiornare(squadra.id, bozza, dal)
      const visibili = giaVisibili(lista)
      const quanti = lista.length === 1 ? 'all\'allenamento già scritto' : `ai ${lista.length} allenamenti già scritti`
      const dalTesto = new Date(dal + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })
      const nota = visibili ? `\n\nAttenzione: ${visibili === 1 ? '1 la squadra lo vede già e si nasconderà' : `${visibili} la squadra li vede già e si nasconderanno`} fino a quell'ora.` : ''
      if (lista.length && window.confirm(`Applico l'orario anche ${quanti}, dal ${dalTesto} in poi?${nota}`)) {
        const e2 = await applicaOrario(lista)
        if (e2) setErrore('Orario salvato, ma non sono riuscito ad applicarlo a tutti: ' + e2)
        else messaggio = `Salvato e applicato anche ${quanti}.`
        window.dispatchEvent(new Event('allenamenti-cambiati'))
        onApplicato?.()
      }
    }
    setInvio(false)
    setBozza(null)
    setOk(messaggio)
  }

  return (
    <div className="bg-white rounded-3xl p-5 mb-3 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold">Orario di pubblicazione</p>
          <p className="text-xs text-slate-500">
            {orario.modo === 'subito' ? 'Nessun orario fisso: scegli ogni volta.' : `Atleti e genitori vedono ogni allenamento ${orarioTesto(orario)}.`}
          </p>
        </div>
        {!bozza && (
          <button onClick={() => { setBozza(orario); setErrore(''); setOk('') }}
            className="cliccabile shrink-0 min-h-[44px] text-sm font-bold px-4 rounded-full bg-blue-50 text-blue-600">Cambia</button>
        )}
      </div>

      {bozza && (
        <>
          <div className="grid grid-cols-3 gap-1.5 mt-3" role="group" aria-label="Orario di pubblicazione">
            {SCELTE.map(([k, n]) => (
              <button key={k} type="button" onClick={() => scegli(k)} aria-pressed={bozza.modo === k}
                className={`min-h-[44px] px-1 text-xs font-bold rounded-xl ${bozza.modo === k ? 'bg-blue-600 text-white' : 'bg-gray-100 text-slate-600'}`}>{n}</button>
            ))}
          </div>
          {bozza.modo !== 'subito' && (
            <label className="block mt-2 text-xs font-semibold text-slate-500"><ConEmoji>Ora</ConEmoji>
              <input type="time" value={bozza.ora} onChange={(e) => setBozza({ ...bozza, ora: e.target.value })}
                className="block w-full min-w-0 min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white" />
            </label>
          )}
          {bozza.modo !== 'subito' && (
            <label className="block mt-2 text-xs font-semibold text-slate-500"><ConEmoji>Vale dal giorno (anche per gli allenamenti già scritti, da lì in poi)</ConEmoji>
              <input type="date" value={dal} min={dataLocale()} onChange={(e) => e.target.value && setDal(e.target.value)}
                className="block w-full min-w-0 min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white" />
            </label>
          )}
          <p className="text-xs text-slate-500 mt-2">Sul singolo allenamento puoi sempre scegliere diversamente.</p>
          <div className="flex gap-2 mt-3">
            <button onClick={() => setBozza(null)} disabled={invio} className="cliccabile flex-1 min-h-[48px] text-sm font-bold rounded-2xl bg-gray-100 text-slate-600">Annulla</button>
            <button onClick={salva} disabled={invio || !completa}
              className="cliccabile flex-1 min-h-[48px] text-sm font-bold rounded-2xl bg-blue-600 text-white disabled:opacity-50">
              {invio ? 'Salvo…' : 'Salva'}
            </button>
          </div>
        </>
      )}
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-lg px-3 py-2 mt-2">{errore}</p>}
      {ok && <p role="status" className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2 mt-2">{ok}</p>}
    </div>
  )
}
