import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import AppShell from '../components/AppShell'
import { STILI, VASCHE, dataLocale, testoVasca, vascaDi } from '../lib/lavori'
import Piazzamento from '../components/Piazzamento'
import CommentoGara from '../components/CommentoGara'
import Parziali100 from '../components/Parziali100'
import { CondividiGara } from '../components/CondividiAllenamento'
import { AVVISO_VIDEO, VIDEO_ATTIVI, puoModificare } from '../lib/permessi'
import InputTempo from '../components/InputTempo'
import GareCoach from '../components/GareCoach'
import RiscaldamentiGara from '../components/RiscaldamentiGara'
import { useSearchParams } from 'react-router-dom'
import { useFigli, useFiglioScelto } from '../lib/famiglia'
import { aggiungiAlCalendario } from '../lib/ics'
import DalPiano from '../components/DalPiano'
import { useRegole } from '../lib/regole'
import { leggiPreferenze } from '../lib/preferenze'
import Schede from '../components/Schede'
import { ERRORE_TEMPO, erroreTempoImpossibile, normalizzaTempo, tempoPlausibile, tempoValido, passaggiCoerenti } from '../lib/tempo'
import { eDoppione, messaggioDoppione } from '../lib/gareDoppie'
import {
  leggiCoda, aggiungiInCoda, rimuoviDaCoda, sincronizza,
  salvaCache, leggiCache, erroreDiRete, useOnline,
} from '../lib/codaOffline'
import ConEmoji from '../components/ConEmoji'

const TABELLA = 'gare'
const VISTE = ['Nuova gara', 'Le mie gare', 'Riscaldamenti']
const DISTANZE = ['50', '100', '200', '400', '800', '1500']
const CAMPO = 'w-full min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white'
// modulo vuoto: la distanza parte da quella preferita (Profilo › Allenamento)
const vuoto = () => {
  const d = leggiPreferenze().distanzaGara
  return { nome_gara: '', data_gara: dataLocale(), distanza: DISTANZE.includes(d) ? d : '100', stile: 'Stile libero', vasca: 25, tempo: '', passaggi: [], file: null }
}

const formattaDataGara = (s) => (s ? new Date(s + 'T12:00:00').toLocaleDateString('it-IT') : '')

// Gare messe in calendario dal coach e non ancora nuotate, raggruppate per trofeo (nome + data)
function ProssimeGare({ gare }) {
  const oggi = dataLocale()
  const gruppi = new Map()
  gare.filter((g) => !g.tempo && !g.inAttesa && g.data_gara >= oggi).forEach((g) => {
    const k = `${g.nome_gara}||${g.data_gara}`
    if (!gruppi.has(k)) gruppi.set(k, [])
    gruppi.get(k).push(g)
  })
  const lista = [...gruppi.values()].sort((a, b) => a[0].data_gara.localeCompare(b[0].data_gara))
  if (!lista.length) return null
  return (
    <section className="mb-4">
      <h2 className="text-xs font-bold tracking-widest text-slate-500 uppercase px-1 mb-2">Prossime gare</h2>
      {lista.map((righe) => {
        // in ordine di orario (poi di programma): l'orario della scheda è quello della prima gara
        righe.sort((a, b) => String(a.orario || '99').localeCompare(String(b.orario || '99')) || (a.ordine ?? 0) - (b.ordine ?? 0))
        const g = righe[0]
        const conOrari = righe.some((r) => r.orario)
        const prove = righe.map((r) => `${r.distanza} m ${r.stile}${conOrari && r.orario ? ` (${r.orario.slice(0, 5)})` : ''}${r.partenza?.serie ? ` serie ${r.partenza.serie}, corsia ${r.partenza.corsia}` : ''}`).join(', ') + ` · ${testoVasca(vascaDi(righe[0]))}`
        return (
          <div key={g.id} className="bg-white rounded-3xl p-5 mb-2.5">
            <p className="font-display text-xl font-extrabold text-abisso">{g.nome_gara}</p>
            <p className="text-[15px] font-semibold text-blue-600 mt-0.5 first-letter:uppercase">
              {new Date(g.data_gara + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}
              {g.orario && ` · ore ${g.orario.slice(0, 5)}`}
            </p>
            {g.luogo && <p className="text-sm text-slate-600 mt-1">📍 {g.luogo}</p>}
            <p className="text-sm text-slate-600 mt-1">🏊 {prove}</p>
            {g.note && <p className="text-sm text-slate-500 mt-1">{g.note}</p>}
            <button onClick={() => aggiungiAlCalendario({ id: g.id, nome: g.nome_gara, data: g.data_gara, orario: g.orario?.slice(0, 5), luogo: g.luogo, note: g.note, dettagli: prove })}
              className="w-full mt-3 font-bold text-white bg-blue-600 rounded-2xl py-3 flex items-center justify-center gap-2 active:scale-[0.98] transition">
              📅 Aggiungi al calendario
            </button>
          </div>
        )
      })}
    </section>
  )
}

function GareAtleta() {
  const { user: io, ruolo } = useAuth()
  const genitore = ruolo === 'genitore'
  const { approvati, pronto: figliPronti } = useFigli()
  const [figlio, scegliFiglio] = useFiglioScelto(approvati)
  // il genitore guarda le gare del figlio scelto (sola lettura), l'atleta le sue
  const user = genitore ? { id: figlio?.atleta_id } : io
  const online = useOnline()
  const { puo, vede } = useRegole()
  const viste = (puoModificare(ruolo) && puo('a_gare') ? VISTE : VISTE.slice(1))
    .filter((v) => v !== 'Riscaldamenti' || genitore || vede('riscaldamento'))
  const [parametri] = useSearchParams()
  const [vista, setVista] = useState(parametri.get('vista') === 'riscaldamenti' ? 'Riscaldamenti' : viste[0])
  const [gare, setGare] = useState([])
  const [coda, setCoda] = useState([])
  const [form, setForm] = useState(vuoto)
  const [fileKey, setFileKey] = useState(0)
  const [errore, setErrore] = useState('')
  const [messaggio, setMessaggio] = useState('')
  const [salvando, setSalvando] = useState(false)

  const carica = useCallback(async () => {
    if (!user.id) return setGare([])
    if (!genitore && navigator.onLine) await sincronizza(supabase, TABELLA, user.id)
    setCoda(genitore ? [] : leggiCoda(TABELLA, user.id))
    const { data, error } = await supabase
      .from(TABELLA)
      .select('*')
      .eq('atleta_id', user.id)
      .order('data_gara', { ascending: false })
      .limit(300)
    if (!error && data) {
      setGare(data)
      salvaCache(TABELLA, user.id, data)
    } else {
      setGare(leggiCache(TABELLA, user.id))
    }
  }, [user.id, genitore])

  useEffect(() => {
    carica()
  }, [carica, online])

  // Passaggi: ogni 50 m (ogni 25 m nei 50)
  const d = Number(form.distanza)
  const passo = d <= 50 ? 25 : 50
  const nPassaggi = Math.max(0, Math.ceil(d / passo) - 1)

  function cambiaPassaggio(i, valore) {
    const p = [...form.passaggi]
    p[i] = valore
    setForm({ ...form, passaggi: p })
  }

  async function salva(e) {
    e.preventDefault()
    setErrore('')
    setMessaggio('')

    const tempo = normalizzaTempo(form.tempo)
    if (!tempoValido(tempo)) {
      setErrore(ERRORE_TEMPO)
      return
    }
    if (!tempoPlausibile(tempo, d)) {
      setErrore(erroreTempoImpossibile(d))
      return
    }
    const passaggi = []
    for (let i = 0; i < nPassaggi; i++) {
      const t = normalizzaTempo(form.passaggi[i])
      if (!t) continue
      if (passaggi.length < i) {
        setErrore(`Manca il passaggio ai ${(passaggi.length + 1) * passo} m: scrivili in ordine (puoi lasciare vuoti solo gli ultimi).`)
        return
      }
      if (!tempoValido(t)) {
        setErrore(`Passaggio ai ${(i + 1) * passo} m: ${ERRORE_TEMPO}`)
        return
      }
      if (!tempoPlausibile(t, (i + 1) * passo)) {
        setErrore(`Passaggio ai ${(i + 1) * passo} m: ${erroreTempoImpossibile((i + 1) * passo)}`)
        return
      }
      passaggi.push(t)
    }
    const incoerente = passaggiCoerenti(passaggi, tempo)
    if (incoerente) {
      setErrore(incoerente)
      return
    }
    if (form.file && !navigator.onLine) {
      setErrore('Sei offline: il video non si può caricare adesso. Togli il file oppure riprova con la connessione.')
      return
    }

    setSalvando(true)
    const id = crypto.randomUUID()

    let video_url = null
    if (form.file) {
      const percorso = `${user.id}/${Date.now()}_${form.file.name}`
      const { error } = await supabase.storage.from('video-allenamenti').upload(percorso, form.file)
      if (error) {
        setErrore('Caricamento del video non riuscito. Nulla è stato salvato, riprova.')
        setSalvando(false)
        return
      }
      video_url = supabase.storage.from('video-allenamenti').getPublicUrl(percorso).data.publicUrl
    }

    const record = {
      id,
      atleta_id: user.id,
      nome_gara: form.nome_gara || 'Gara senza nome',
      distanza: d,
      stile: form.stile,
      vasca: vascaDi(form),
      tempo,
      data_gara: form.data_gara,
      passaggi,
      created_at: new Date().toISOString(),
    }

    let inCoda = !navigator.onLine
    if (!inCoda) {
      const { error } = await supabase.from(TABELLA).insert(record)
      if (error) {
        if (erroreDiRete(error)) inCoda = true
        else {
          setErrore(eDoppione(error) ? messaggioDoppione(record) + ' Se è una gara messa dal coach, scrivi il tempo da Oggi.' : 'Non sono riuscito a salvare: ' + error.message)
          setSalvando(false)
          return
        }
      }
    }
    if (inCoda) aggiungiInCoda(TABELLA, record)
    else if (video_url) {
      // il video della gara finisce in automatico nella sezione Video
      await supabase.from('video').insert({
        atleta_id: user.id,
        tipo: 'gara',
        riferimento_id: id,
        data: form.data_gara,
        commento: `${d} m ${form.stile}, ${record.nome_gara}`,
        video_url,
        nome_file: form.file.name,
      })
    }

    setForm(vuoto())
    setFileKey((k) => k + 1)
    setCoda(leggiCoda(TABELLA, user.id))
    if (!inCoda) await carica()
    setMessaggio(inCoda ? 'Gara salvata sul telefono: parte appena torna la connessione.' : 'Gara salvata.')
    setSalvando(false)
  }

  async function elimina(gara) {
    if (!window.confirm('Vuoi eliminare questa gara?')) return
    if (gara.inAttesa) {
      rimuoviDaCoda(TABELLA, gara.id)
      setCoda(leggiCoda(TABELLA, user.id))
      return
    }
    const { error } = await supabase.from(TABELLA).delete().eq('id', gara.id)
    if (error) {
      window.alert('Non sono riuscito a eliminarla: ' + error.message)
      return
    }
    carica()
  }

  const tutte = [...coda.map((g) => ({ ...g, inAttesa: true })), ...gare].sort(
    (a, b) => String(b.data_gara).localeCompare(String(a.data_gara))
  )

  return (
    <AppShell titolo="Gare" attiva={['atleta', 'genitore'].includes(ruolo) ? 'gare' : 'funzioni'} indietro={['atleta', 'genitore'].includes(ruolo) ? undefined : '/funzioni'}>
      {!online && (
        <p className="text-sm bg-yellow-100 text-yellow-800 rounded-xl px-4 py-3 mb-3">
          📴 Sei offline: le gare vengono salvate sul telefono e inviate appena torna la connessione.
        </p>
      )}

      {genitore && figliPronti && !figlio && (
        <div className="bg-white rounded-3xl p-6 text-center mb-3">
          <p className="font-bold text-abisso mb-1">Nessun figlio collegato</p>
          <p className="text-sm text-slate-500">Collega tuo figlio dal Profilo per vedere le sue gare.</p>
        </div>
      )}
      {genitore && approvati.length > 1 && (
        <div className="flex gap-2 mb-3 overflow-x-auto" role="tablist" aria-label="Figlio">
          {approvati.map((f) => (
            <button key={f.atleta_id} role="tab" aria-selected={f.atleta_id === figlio?.atleta_id} onClick={() => scegliFiglio(f.atleta_id)}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold ${f.atleta_id === figlio?.atleta_id ? 'bg-blue-600 text-white' : 'bg-white text-slate-600'}`}>
              {f.nome}
            </button>
          ))}
        </div>
      )}

      <ProssimeGare gare={gare} />

      {viste.length > 1 && <Schede valore={vista} opzioni={viste} onCambia={setVista} etichetta="Gare" />}

      {vista === 'Nuova gara' && viste.includes('Nuova gara') && (
        <form onSubmit={salva} className="bg-white rounded-3xl p-5 shadow-card">
          <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Nome gara</ConEmoji></label>
          <input value={form.nome_gara} placeholder="Es. Trofeo d'Autunno"
            onChange={(e) => setForm({ ...form, nome_gara: e.target.value })} className={CAMPO + ' mb-3'} />

          <div className="grid grid-cols-2 gap-3 mb-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Data</ConEmoji></label>
              <input type="date" value={form.data_gara} required
                onChange={(e) => setForm({ ...form, data_gara: e.target.value })} className={CAMPO} />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Distanza (m)</ConEmoji></label>
              <select value={form.distanza} onChange={(e) => setForm({ ...form, distanza: e.target.value, passaggi: [] })} className={CAMPO}>
                {DISTANZE.map((x) => <option key={x}>{x}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Stile</ConEmoji></label>
              <select value={form.stile} onChange={(e) => setForm({ ...form, stile: e.target.value })} className={CAMPO}>
                {STILI.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Vasca</ConEmoji></label>
              <select value={vascaDi(form)} onChange={(e) => setForm({ ...form, vasca: Number(e.target.value) })} className={CAMPO}>
                {VASCHE.map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
              </select>
            </div>
          </div>

          <div className="mb-4">
            <InputTempo etichetta="Tempo finale" value={form.tempo} onChange={(v) => setForm({ ...form, tempo: v })} />
          </div>

          {nPassaggi > 0 && (
            <>
              <p className="text-sm text-slate-500 mb-2">Passaggi ogni {passo} m</p>
              <div className="grid grid-cols-2 gap-3 mb-4">
                {Array.from({ length: nPassaggi }, (_, i) => (
                  <div key={i}>
                    <InputTempo etichetta={`Ai ${(i + 1) * passo} m`} value={form.passaggi[i] || ''} vuotoOk
                      onChange={(v) => cambiaPassaggio(i, v)} />
                  </div>
                ))}
              </div>
            </>
          )}

          <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Video della gara (finisce anche nella sezione Video)</ConEmoji></label>
          <input key={fileKey} type="file" accept="video/*" className="w-full text-sm disabled:opacity-50" disabled={!VIDEO_ATTIVI || !puo('p_video')}
            onChange={(e) => setForm({ ...form, file: e.target.files[0] || null })} />
          {VIDEO_ATTIVI && !puo('p_video') && <DalPiano piano="Intermedio" className="mt-1">Caricare i video.</DalPiano>}
          {!VIDEO_ATTIVI && <p className="text-xs font-semibold text-amber-800 bg-amber-50 rounded-xl px-3 py-2 mt-1">{AVVISO_VIDEO}</p>}
          <div className="mb-4" />

          {errore && <p className="text-sm text-white bg-red-600 rounded-lg px-3 py-2 mb-3">{errore}</p>}
          {messaggio && <p className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2 mb-3">{messaggio}</p>}

          <button type="submit" disabled={salvando}
            className="w-full bg-blue-600 text-white font-bold rounded-2xl py-3.5 hover:bg-blue-700 active:scale-[0.98] transition shadow-lg shadow-blue-200 disabled:opacity-60">
            {salvando ? 'Salvataggio...' : 'Salva gara'}
          </button>
        </form>
      )}

      {vista === 'Riscaldamenti' && viste.includes('Riscaldamenti') && user.id && (
        <RiscaldamentiGara atletaId={user.id} soloLettura={genitore}
          prossime={gare.filter((g) => !g.tempo && g.data_gara >= dataLocale())} />
      )}

      {vista === 'Le mie gare' && (
        <>
          {tutte.length === 0 && <p className="text-center text-slate-500 py-8">Nessuna gara ancora 🏆</p>}
          {tutte.map((g) => (
            <div key={g.id} className="bg-white rounded-3xl p-5 mb-3 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-abisso">{g.nome_gara}</p>
                  <p className="text-sm text-slate-500 mt-0.5">
                    {formattaDataGara(g.data_gara)}
                    {g.inAttesa && <span className="ml-2 text-xs text-yellow-700 bg-yellow-100 px-2 py-0.5 rounded-full whitespace-nowrap">⏳ da inviare</span>}
                    {g.da_confermare && <span className="ml-2 text-xs text-yellow-700 bg-yellow-100 px-2 py-0.5 rounded-full whitespace-nowrap">da confermare dal coach</span>}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <p className="text-xl font-extrabold text-blue-600 tabular-nums">{g.tempo}</p>
                  {!genitore && <button onClick={() => elimina(g)} title="Elimina" aria-label="Elimina" className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-slate-500 hover:text-red-500 transition">🗑️</button>}
                </div>
              </div>
              {/* distanza e stile restano insieme: si va a capo solo tra un pezzo e l'altro */}
              <p className="text-sm font-semibold text-slate-600 mt-1">
                <span className="whitespace-nowrap">{g.distanza} m {g.stile}</span> · <span className="whitespace-nowrap">{testoVasca(vascaDi(g))}</span>
              </p>
              {g.passaggi?.length > 0 && <p className="text-xs text-slate-500 mt-2">Passaggi: {g.passaggi.join(' · ')}</p>}
              <Parziali100 g={g} />
              <Piazzamento g={g} />
              <CommentoGara g={g} />
              {!g.inAttesa && !g.da_confermare && vede('condividi') && <CondividiGara g={g} />}
            </div>
          ))}
        </>
      )}
    </AppShell>
  )
}

export default function Gare() {
  const { ruolo } = useAuth()
  return ruolo === 'coach' ? <GareCoach /> : <GareAtleta />
}
