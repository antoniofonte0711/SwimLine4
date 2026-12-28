import { useEffect, useMemo, useState } from 'react'
import { coloreLavoro } from '../lib/lavori'
import { leggiAllenamento } from '../lib/leggiAllenamento'
import { giriSerie } from '../lib/pianoSquadra'
import { lavoriDaScegliere } from '../lib/tipiLavoro'
import { correggiLettura, ripartenzaStrana } from '../lib/letturaFoto/correggi'
import { useRegole } from '../lib/regole'
import { supabase } from '../lib/supabaseClient'
import DalPiano from './DalPiano'
import EtichettaRip from './EtichettaRip'
import { NotaCoach } from './PianoCard'

const ESEMPIO = `Riscaldamento
400 sl

8x100 sl B1 rip 1'30
3 giri di 400-300-200 A2
200 sciolto`

// Che cosa scrivere sul foglio: si legge prima di scattare
function CosaScrivere() {
  return (
    <p className="rounded-2xl bg-schiuma px-3 py-3 text-[13px] text-slate-600">
      Una riga per lavoro, in stampatello. Servono i <b className="text-abisso">metri</b>: dove stile e tipo di lavoro non sono scritti
      metto <b className="text-abisso">stile libero e A2</b>, e li puoi cambiare.
    </p>
  )
}

function ScegliFoto({ onFoto, rifai }) {
  const scelto = (e) => {
    const f = e.target.files?.[0]
    e.target.value = '' // la stessa foto si può riprovare
    if (f) onFoto(f)
  }
  return (
    <div className="grid grid-cols-2 gap-2 mt-3">
      {[[rifai ? 'Rifai la foto' : 'Scatta la foto', { capture: 'environment' }, rifai ? 'text-blue-600 bg-schiuma' : 'text-white bg-blue-600'], ['Dalla galleria', {}, 'text-blue-600 bg-schiuma']].map(([nome, extra, colori]) => (
        <label key={nome} className={`cliccabile flex items-center justify-center min-h-[48px] px-2 rounded-2xl font-bold text-center focus-within:ring-2 focus-within:ring-blue-400 ${colori}`}>
          {nome}
          <input type="file" accept="image/*" {...extra} onChange={scelto} className="sr-only" />
        </label>
      ))}
    </div>
  )
}

// Il coach incolla, detta o fotografa l'allenamento e vede subito i lavori riconosciuti; niente si aggiunge finché non lo dice lui.
// A riposo mostra i figli: una funzione che riceve apri('testo' | 'foto') e disegna i pulsanti.
export default function IncollaAllenamento({ squadraId, onAggiungi, children }) {
  const [modo, setModo] = useState(null) // null | 'testo' | 'foto'
  const [testo, setTesto] = useState('')
  const [foto, setFoto] = useState(null) // { url, fase, quanto, dubbi, errore }
  const [tipoComune, setTipoComune] = useState('A2') // per i lavori della foto che non dicono il tipo
  const [elenco, setElenco] = useState(false) // con la foto i lavori riconosciuti si aprono solo se li vuole vedere
  const [aggiunti, setAggiunti] = useState(0)
  const { righe: lette, avvisi, mancano, nonCapite } = useMemo(() => leggiAllenamento(testo), [testo])
  const daFoto = modo === 'foto'
  const { puo } = useRegole()
  // foto rimaste questa settimana con il piano della squadra (null = quante ne vuole). Senza rete non si ferma nessuno
  const [restano, setRestano] = useState(null)
  const contate = !puo('p_foto_tutte')
  const finite = daFoto && contate && restano === 0
  useEffect(() => {
    if (daFoto && contate) supabase.rpc('foto_rimaste', { p_squadra: squadraId }).then(({ data }) => setRestano(data ?? null))
  }, [daFoto, contate, squadraId])

  async function conferma() {
    onAggiungi(righe)
    if (daFoto) {
      setAggiunti(righe.length)
      if (contate) await supabase.rpc('foto_rimaste', { p_squadra: squadraId, p_usa: true })
    }
    chiudi()
  }

  useEffect(() => () => { if (foto?.url) URL.revokeObjectURL(foto.url) }, [foto?.url])

  const senzaTipo = new Set(daFoto ? mancano.filter((m) => m.campi.includes('tipo')).map((m) => m.i) : [])
  const righe = lette.map((r, i) => (senzaTipo.has(i) ? { ...r, tipo_lavoro: tipoComune } : r))
  const metri = righe.reduce((s, r) => s + r.distanza * r.ripetizioni * giriSerie(r), 0)

  const avvisiDi = (i) => {
    const suoi = avvisi.filter((a) => a.i === i).map((a) => a.testo)
    if (!daFoto) return suoi
    if (ripartenzaStrana(righe[i])) suoi.push(`Ripartenza strana per ${righe[i].distanza} m: controlla sulla foto`)
    return suoi.filter((t) => !t.startsWith('Tipo di lavoro non scritto')) // il tipo si sceglie una volta sola, sopra
  }
  const dubbie = (foto?.dubbi || []).filter((d) => testo.split('\n').includes(d.scritto))
  const strane = daFoto ? righe.filter(ripartenzaStrana) : []

  const chiudi = () => { setTesto(''); setFoto(null); setTipoComune('A2'); setElenco(false); setModo(null) }

  async function leggi(file) {
    const url = URL.createObjectURL(file)
    const mia = (f) => (f?.url === url ? f : null) // se intanto ha chiuso o cambiato foto, questa lettura non conta più
    setTesto('')
    setFoto({ url, fase: 'scarico', quanto: 0 })
    try {
      const { leggiFoto } = await import('../lib/letturaFoto/lettore')
      const { testo: t, dubbi } = correggiLettura(await leggiFoto(file, (a) => setFoto((f) => (mia(f) ? { ...f, ...a } : f))))
      setFoto((f) => {
        if (!mia(f)) return f
        setTesto(t)
        return { url, dubbi, errore: t ? '' : 'Non ho trovato scritte in questa foto. Riprova più da vicino e con più luce.' }
      })
    } catch (e) {
      console.error(e)
      setFoto((f) => (mia(f) ? { url, errore: navigator.onLine === false
        ? 'Sei senza rete: la prima volta serve per scaricare il lettore. Intanto puoi scrivere il testo qui sotto.'
        : 'Non sono riuscito a leggere la foto. Riprova, oppure scrivi il testo qui sotto.' } : f))
    }
  }

  if (!modo) {
    return (
      <div className="mb-3">
        {children((m) => { setAggiunti(0); setModo(m) })}
        {aggiunti > 0 && (
          <p role="status" className="mt-2 text-sm font-semibold text-green-700 bg-green-50 rounded-2xl px-3 py-2">
            {aggiunti === 1 ? '1 lavoro aggiunto' : `${aggiunti} lavori aggiunti`} dalla foto. Gli atleti non vedono ancora niente: pubblica con il pulsante in fondo.
          </p>
        )}
      </div>
    )
  }

  const leggendo = !!foto?.fase
  const titolo = daFoto ? 'Foto del foglio' : puo('p_voce') ? 'Incolla o detta' : 'Incolla il testo'
  const mostraTesto = !daFoto || (foto && !leggendo)
  return (
    <section aria-label={daFoto ? 'Allenamento dalla foto del foglio' : "Incolla o detta l'allenamento"} className="bg-white rounded-3xl p-4 mb-3 shadow-card">
      {daFoto
        ? <h3 className="font-display text-lg font-extrabold text-abisso leading-tight mb-2">{titolo}</h3>
        : <label htmlFor="testo-allenamento" className="block font-display text-lg font-extrabold text-abisso leading-tight">{titolo}</label>}

      {finite && <DalPiano piano={puo('p_foto') ? 'Intermedio' : 'Base'} limite className="">{puo('p_foto') ? 'Le 3 foto di questa settimana sono finite.' : 'La foto di questa settimana è già stata usata.'}</DalPiano>}
      {daFoto && !foto && !finite && <CosaScrivere />}
      {daFoto && contate && restano > 0 && <p className="text-xs font-semibold text-slate-600 mt-2">{restano === 1 ? 'Ti resta 1 foto' : `Ti restano ${restano} foto`} questa settimana.</p>}
      {daFoto && !foto && !finite && <p className="text-xs text-slate-500 mt-2">La foto resta sul telefono. La prima volta si scarica il lettore (circa 40 MB).</p>}
      {daFoto && foto && (
        <a href={foto.url} target="_blank" rel="noreferrer" aria-label="Apri la foto grande">
          <img src={foto.url} alt="Il foglio fotografato" className="w-full max-h-72 object-contain rounded-2xl bg-bordo" />
        </a>
      )}
      {leggendo && (
        <div role="status" className="mt-3">
          <p className="text-sm font-semibold text-abisso">{foto.fase === 'scarico' ? 'Preparo il lettore…' : 'Leggo il foglio…'}</p>
          <div className="h-2 mt-2 rounded-full bg-bordo overflow-hidden"><div className="h-full bg-blue-600" style={{ width: `${Math.round(foto.quanto * 100)}%` }} /></div>
        </div>
      )}
      {foto?.errore && <p role="alert" className="mt-3 text-[13px] font-semibold text-amber-900 bg-amber-100 rounded-2xl px-3 py-2">{foto.errore}</p>}
      {daFoto && !leggendo && !finite && <ScegliFoto onFoto={leggi} rifai={!!foto} />}

      {mostraTesto && (
        <>
          {daFoto
            ? <label htmlFor="testo-allenamento" className="block text-xs text-slate-500 mt-3 mb-2">Controlla con la foto e correggi qui.</label>
            : <p className="text-xs text-slate-500 mb-2">Una riga per lavoro.{puo('p_voce') && ' Per dettare tocca il microfono della tastiera.'}</p>}
          <textarea id="testo-allenamento" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder={ESEMPIO}
            rows={daFoto ? Math.min(14, Math.max(6, testo.split('\n').length + 1)) : 6} maxLength={4000}
            autoFocus={!daFoto} autoCapitalize="off" autoCorrect="off" spellCheck={false}
            className="w-full border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-base text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white" />
        </>
      )}
      {dubbie.length > 0 && (
        <p className="mt-2 rounded-2xl bg-amber-100 text-amber-900 px-3 py-2 text-[13px] break-words">
          <b>Guarda bene:</b> {dubbie.map((d) => d.scritto).join(' · ')}
        </p>
      )}
      {senzaTipo.size > 0 && !leggendo && (
        <label className="flex items-center gap-2 mt-2 text-[13px] font-semibold text-slate-600">
          <span className="flex-1">Tipo di lavoro dove non è scritto</span>
          <select value={tipoComune} onChange={(e) => setTipoComune(e.target.value)}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-[15px] font-semibold text-abisso">
            {lavoriDaScegliere({ coach: true }).map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </label>
      )}
      {daFoto && righe.length > 0 && (
        <button type="button" aria-expanded={elenco} onClick={() => setElenco(!elenco)}
          className="cliccabile min-h-[44px] mt-1 text-sm font-bold text-blue-600">
          {elenco ? 'Nascondi i lavori ▴' : 'Vedi i lavori ▾'}
        </button>
      )}
      {!elenco && strane.length > 0 && (
        <p className="text-[13px] font-semibold text-amber-900">Ripartenza strana in {strane.map((r) => `${r.ripetizioni} × ${r.distanza}`).join(', ')}: controlla.</p>
      )}

      <div aria-live="polite">
        {(!daFoto || elenco) && righe.length > 0 && (
          <ul className="mt-2">
            {righe.map((r, i) => {
              const inizioSerie = r.serie && righe[i - 1]?.serie?.id !== r.serie.id
              const suoi = avvisiDi(i)
              return (
                <li key={i} className={`py-2 border-b border-linea last:border-0 ${r.serie ? 'pl-3 border-l-4 border-l-blue-200' : ''}`}>
                  {inizioSerie && (
                    <p className="text-xs font-bold text-blue-700 mb-1">{r.serie.giri} giri{r.serie.recupero && ` · recupero ${r.serie.recupero}`}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <b className="text-[15px] text-abisso">{r.ripetizioni > 1 ? `${r.ripetizioni} × ` : ''}{r.distanza} {r.stile}</b>
                    <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md ${coloreLavoro(r.tipo_lavoro)}`}>{r.tipo_lavoro}</span>
                    <EtichettaRip lista={r.ripartenze || [r.ripartenza]} />
                  </div>
                  <NotaCoach testo={r.note} />
                  {suoi.map((a) => <p key={a} className="mt-1 text-[13px] font-semibold text-amber-900 bg-amber-100 rounded-lg px-2 py-1">{a}</p>)}
                </li>
              )
            })}
          </ul>
        )}
        {nonCapite.length > 0 && (
          <div className="mt-2 rounded-2xl bg-amber-100 text-amber-900 px-3 py-2 text-[13px]">
            <p className="font-bold">Non ho capito, quindi resta fuori:</p>
            {nonCapite.map((t, i) => <p key={i} className="break-words">{t}</p>)}
          </div>
        )}
      </div>

      <div className="flex gap-2 mt-3">
        <button type="button" onClick={chiudi} className="cliccabile min-h-[48px] px-4 rounded-2xl font-bold text-slate-600 bg-bordo">Annulla</button>
        <button type="button" disabled={!righe.length || leggendo} onClick={conferma}
          className="cliccabile flex-1 min-h-[48px] rounded-2xl font-bold text-white bg-blue-600 disabled:opacity-40">
          {righe.length ? `${daFoto ? 'Conferma' : 'Aggiungi'} ${righe.length === 1 ? '1 lavoro' : `${righe.length} lavori`} · ${metri.toLocaleString('it-IT')} m` : 'Aggiungi'}
        </button>
      </div>
    </section>
  )
}
