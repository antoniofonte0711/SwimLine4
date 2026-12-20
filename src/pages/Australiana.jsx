import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import AppShell from '../components/AppShell'
import Schede from '../components/Schede'
import InputData from '../components/InputData'
import { Gestione, MiaGara, Regole, Tabellone } from '../components/Australiana'
import { STILI, dataLocale } from '../lib/lavori'
import { ordinaPersone } from '../lib/persone'
import { useMiaSquadra } from '../lib/pianoSquadra'
import { leggiGare, useGaraDalVivo } from '../lib/useAustraliana'
import { MASSIMO, MINIMO, applica, sorteggia, statoVuoto } from '../lib/australiana'

const DISTANZE = [25, 50, 100, 200]
const CAMPO = 'w-full min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white'
const PRINCIPALE = 'cliccabile w-full min-h-[52px] rounded-2xl bg-blue-600 text-white font-bold px-4 disabled:opacity-50'
const SECONDARIO = 'cliccabile min-h-[44px] rounded-2xl bg-schiuma text-blue-600 text-sm font-bold px-4'
const dataLunga = (d) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })

function GaraAperta({ id, gestisce, onEliminata }) {
  const { user } = useAuth()
  const { gara, stato, fai, daSalvare, problema } = useGaraDalVivo(id)
  const [scheda, setScheda] = useState(null)
  if (gara === false) return <p className="text-center text-slate-500 py-8">Questa gara non c'è più.</p>
  if (!stato) return <p className="text-center text-slate-500 py-8">{problema ? 'Non riesco a leggere la gara: controlla la connessione. Riprovo da solo.' : 'Carico…'}</p>
  const nomi = Object.fromEntries(stato.atleti.map((a) => [a.id, a.nome]))
  const io = stato.atleti.find((a) => a.profilo === user.id)?.id
  const schede = [gestisce && 'Gestione', io && 'La mia gara', 'Tabellone', 'Regole'].filter(Boolean)
  const vista = schede.includes(scheda) ? scheda : schede[0]
  async function elimina() {
    if (!window.confirm(`Elimino "${gara.nome}" con tutti i tempi? Non si può annullare.`)) return
    const { data, error } = await supabase.from('gare_australiane').delete().eq('id', id).select('id')
    if (error || data?.length === 0) window.alert('Non eliminata: controlla la connessione e riprova.')
    else onEliminata()
  }
  return (
    <>
      <p className="px-1 mb-3 text-[15px] font-semibold text-slate-600"><span className="font-bold text-abisso">{gara.nome}</span> · {gara.distanza} m {gara.stile} · {dataLunga(gara.data)}</p>
      <Schede valore={vista} opzioni={schede} onCambia={setScheda} />
      {gestisce && daSalvare > 0 && problema && (
        <p role="alert" className="bg-amber-50 text-abisso rounded-2xl p-3 mb-3 text-sm font-semibold">
          {problema === 'rete'
            ? `Non ancora salvato (${daSalvare}): la connessione non va. I tempi restano su questo telefono e li rimando da solo.`
            : 'Non riesco a salvare: il tuo account non può modificare questa gara.'}
        </p>
      )}
      {!gestisce && problema && <p role="status" className="bg-amber-50 text-abisso rounded-2xl p-3 mb-3 text-sm font-semibold">Connessione assente: i tempi potrebbero non essere aggiornati.</p>}
      {vista === 'Gestione' && <Gestione stato={stato} nomi={nomi} fai={fai} onElimina={elimina} />}
      {vista === 'La mia gara' && <MiaGara stato={stato} io={io} nomi={nomi} />}
      {vista === 'Tabellone' && <Tabellone stato={stato} nomi={nomi} io={io} />}
      {vista === 'Regole' && <Regole />}
    </>
  )
}

function NuovaGara({ squadra, giorno, onCreata, onAnnulla }) {
  const [persone, setPersone] = useState([])
  const [scelti, setScelti] = useState([])
  const [extra, setExtra] = useState([]) // chi non è nell'app: solo il nome
  const [nome, setNome] = useState('')
  const [form, setForm] = useState({ nome: 'Australiana', data: giorno || dataLocale(), distanza: 50, stile: 'Stile libero' })
  const [errore, setErrore] = useState('')
  const [salvo, setSalvo] = useState(false)
  useEffect(() => {
    supabase.from('profiles').select('id, nome, cognome').in('role', ['atleta', 'admin']).eq('squadra_id', squadra.id).is('eliminato_il', null)
      .then(({ data, error }) => (error ? setErrore('Non riesco a leggere gli atleti della squadra: riprova, o scrivi i nomi a mano.') : setPersone(ordinaPersone(data))))
  }, [squadra.id])
  const totale = scelti.length + extra.length
  const tutti = persone.length > 0 && scelti.length === persone.length
  const nomeIntero = (p) => `${p.nome || ''} ${p.cognome || ''}`.trim()
  function aggiungi() {
    // si possono incollare anche più nomi: uno per riga, o separati da virgola
    const nuovi = nome.split(/[\n,;]+/).map((x) => x.trim().slice(0, 60)).filter(Boolean)
    setExtra([...extra, ...nuovi.map((n) => ({ id: crypto.randomUUID(), nome: n }))])
    setNome('')
  }
  async function crea(e) {
    e.preventDefault()
    setErrore('')
    if (nome.trim()) return setErrore('Hai scritto un nome e non l\'hai aggiunto: premi "Aggiungi" o cancellalo.')
    if (!form.data) return setErrore('Scrivi la data della gara.')
    if (totale < MINIMO || totale > MASSIMO) return setErrore(`Servono da ${MINIMO} a ${MASSIMO} atleti: adesso sono ${totale}.`)
    const atleti = [...persone.filter((p) => scelti.includes(p.id)).map((p) => ({ id: p.id, nome: nomeIntero(p), profilo: p.id })), ...extra]
    const stato = applica(statoVuoto(atleti), { tipo: 'crea', fase: 't1', batterie: sorteggia(atleti) })
    // l'id lo scelgo qui: così so quale gara aprire anche se la risposta tarda
    const id = crypto.randomUUID()
    setSalvo(true)
    const { error } = await supabase.from('gare_australiane')
      .insert({ id, squadra_id: squadra.id, ...form, nome: form.nome.trim() || 'Australiana', stato, versione: 0 })
    setSalvo(false)
    if (error) return setErrore('Gara non creata: controlla la connessione e riprova.')
    onCreata(id)
  }
  return (
    <form onSubmit={crea} className="space-y-3">
      <section className="bg-white rounded-3xl p-4 shadow-card grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold text-slate-600">Nome<input value={form.nome} maxLength={80} onChange={(e) => setForm({ ...form, nome: e.target.value })} className={CAMPO} /></label>
        <label className="text-sm font-semibold text-slate-600">Data<InputData valore={form.data} autoComplete="off" onChange={(data) => setForm((f) => ({ ...f, data }))} className={CAMPO} /></label>
        <label className="text-sm font-semibold text-slate-600">Distanza
          <select value={form.distanza} onChange={(e) => setForm({ ...form, distanza: Number(e.target.value) })} className={CAMPO}>{DISTANZE.map((d) => <option key={d} value={d}>{d} m</option>)}</select></label>
        <label className="text-sm font-semibold text-slate-600">Stile
          <select value={form.stile} onChange={(e) => setForm({ ...form, stile: e.target.value })} className={CAMPO}>{STILI.map((s) => <option key={s}>{s}</option>)}</select></label>
      </section>
      <section className="bg-white rounded-3xl p-4 shadow-card">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h2 className="font-bold text-abisso">Chi nuota? <span className={totale > MASSIMO ? 'text-stato-errore' : 'text-blue-600'}>{totale} su {MASSIMO}</span></h2>
          <button type="button" className={SECONDARIO} onClick={() => setScelti(tutti ? [] : persone.map((p) => p.id))}>{tutti ? 'Nessuno' : 'Tutti'}</button>
        </div>
        <div className="flex flex-wrap gap-2">
          {persone.map((p) => {
            const si = scelti.includes(p.id)
            return (
              <button key={p.id} type="button" aria-pressed={si} onClick={() => setScelti(si ? scelti.filter((x) => x !== p.id) : [...scelti, p.id])}
                className={`min-h-[44px] rounded-full px-4 text-sm font-bold ${si ? 'bg-blue-600 text-white' : 'bg-bordo text-slate-600'}`}>{nomeIntero(p)}</button>
            )
          })}
          {extra.map((p) => (
            <button key={p.id} type="button" aria-label={`Togli ${p.nome}`} onClick={() => setExtra(extra.filter((x) => x !== p))}
              className="min-h-[44px] rounded-full px-4 text-sm font-bold bg-blue-600 text-white">{p.nome} ×</button>
          ))}
        </div>
        <div className="flex gap-2 mt-3 items-start">
          <textarea value={nome} onChange={(e) => setNome(e.target.value)} rows={2} aria-label="Nomi di chi non è nell'app" placeholder="Chi non è nell'app: scrivi i nomi, uno per riga" className={CAMPO} />
          <button type="button" onClick={aggiungi} className={SECONDARIO}>Aggiungi</button>
        </div>
        {totale >= MINIMO && totale < MASSIMO && <p className="text-sm text-slate-600 mt-2">Il regolamento è fatto per 20. In {totale} funziona lo stesso, con i posti mancanti nelle batterie più basse.</p>}
      </section>
      {errore && <p role="alert" className="text-sm font-semibold text-stato-errore px-1">{errore}</p>}
      <button disabled={salvo} className={PRINCIPALE}>{salvo ? 'Creo…' : 'Sorteggia e crea la gara'}</button>
      <button type="button" onClick={onAnnulla} className={`${SECONDARIO} w-full`}>Annulla</button>
    </form>
  )
}

export default function Australiana() {
  const { isCoach } = useAuth()
  const { squadra, pronto } = useMiaSquadra()
  const [gare, setGare] = useState(null)
  const [errore, setErrore] = useState(false)
  const [scelta, setScelta] = useState(null)
  // ?nuova=2026-12-21 arriva da Oggi: apre il modulo con quel giorno già scritto
  const [parametri, setParametri] = useSearchParams()
  const richiesto = /^\d{4}-\d{2}-\d{2}$/.test(parametri.get('nuova') || '') ? parametri.get('nuova') : null
  const [apri, setApri] = useState(false)
  const nuova = isCoach && (apri || !!richiesto)
  const setNuova = (si) => { setApri(si); if (!si && richiesto) setParametri({}, { replace: true }) }
  const carica = useCallback(async () => {
    if (!squadra) return
    const { data, error } = await leggiGare(squadra.id)
    setErrore(!!error)
    if (!error) setGare(data || [])
  }, [squadra])
  useEffect(() => { carica() }, [carica])
  // chi aspetta la gara la vede comparire senza ricaricare
  useEffect(() => {
    if (gare?.length && !errore) return
    const t = setInterval(carica, 8000)
    return () => clearInterval(t)
  }, [gare, errore, carica])
  const aperta = gare?.find((g) => g.id === scelta) || gare?.[0]

  return (
    <AppShell titolo="Australiana" attiva="funzioni" indietro="/funzioni">
      {!pronto ? <p className="text-center text-slate-500 py-8">Carico…</p>
        : !squadra ? <p className="bg-white rounded-3xl p-5 text-center text-slate-600 shadow-card">Per vedere la gara devi essere in una squadra.</p>
        : !gare ? <p className="text-center text-slate-500 py-8">{errore ? 'Non riesco a leggere le gare: controlla la connessione. Riprovo da solo.' : 'Carico…'}</p>
        : nuova ? <NuovaGara squadra={squadra} giorno={richiesto} onAnnulla={() => setNuova(false)} onCreata={async (id) => { await carica(); setScelta(id); setNuova(false); window.scrollTo(0, 0) }} />
        : (
          <>
            {gare.length > 1 && (
              <select value={aperta.id} onChange={(e) => setScelta(e.target.value)} aria-label="Scegli la gara" className={`${CAMPO} mb-3`}>
                {gare.map((g) => <option key={g.id} value={g.id}>{g.nome} · {new Date(g.data + 'T12:00:00').toLocaleDateString('it-IT')}</option>)}
              </select>
            )}
            {aperta && <GaraAperta key={aperta.id} id={aperta.id} gestisce={isCoach} onEliminata={() => { setScelta(null); carica() }} />}
            {!aperta && <p className="bg-white rounded-3xl p-5 mb-3 text-center text-slate-600 shadow-card">{isCoach ? 'Nessuna gara ancora. Creala qui sotto.' : 'La gara non è ancora stata creata: comparirà qui da sola.'}</p>}
            {isCoach && <button type="button" onClick={() => setNuova(true)} className={aperta ? `${SECONDARIO} w-full mt-6` : PRINCIPALE}>+ Nuova gara</button>}
            {!aperta && <div className="mt-4"><Regole /></div>}
          </>
        )}
    </AppShell>
  )
}
