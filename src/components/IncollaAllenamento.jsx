import { useEffect, useMemo, useState } from 'react'
import { coloreLavoro } from '../lib/lavori'
import { leggiAllenamento } from '../lib/leggiAllenamento'
import { STILI_PIANO, giriSerie } from '../lib/pianoSquadra'
import { lavoriDaScegliere } from '../lib/tipiLavoro'
import { correggiLettura, ripartenzaStrana } from '../lib/letturaFoto/correggi'
import EtichettaRip from './EtichettaRip'
import { NotaCoach } from './PianoCard'

const ESEMPIO = `Riscaldamento
400 sl

8x100 sl B1 rip 1'30
3 giri di 400-300-200 A2
200 sciolto`

const NOMI = { tipo: 'tipo di lavoro', stile: 'stile' }
const CAMPO_RIGA = { tipo: 'tipo_lavoro', stile: 'stile' }
const PULSANTE = 'cliccabile w-full min-h-[48px] font-display text-base font-extrabold text-blue-600 bg-schiuma border-2 border-dashed border-blue-200 rounded-3xl'

// Che cosa scrivere sul foglio: si legge prima di scattare
function CosaScrivere() {
  return (
    <div className="rounded-2xl bg-schiuma px-3 py-3 text-[13px] text-slate-600">
      <p className="font-bold text-abisso">Obbligatori per ogni lavoro</p>
      <p>Metri, stile e tipo di lavoro. Se sul foglio mancano, te li chiedo prima di aggiungere.</p>
      <p className="font-bold text-abisso mt-2">Facoltativi</p>
      <p>Ripetizioni, ripartenza e note.</p>
      <p className="mt-2">Una riga per lavoro, in stampatello, con la foto dritta e senza ombre. Esempio: <b className="text-abisso whitespace-nowrap">8x100 sl B1 rip 1'30</b></p>
    </div>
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
export default function IncollaAllenamento({ onAggiungi }) {
  const [modo, setModo] = useState(null) // null | 'testo' | 'foto'
  const [testo, setTesto] = useState('')
  const [foto, setFoto] = useState(null) // { url, fase, quanto, dubbi, errore }
  const [scelte, setScelte] = useState({}) // tipo e stile scelti qui perché sul foglio mancavano
  const [aggiunti, setAggiunti] = useState(0)
  const { righe: lette, avvisi, mancano, nonCapite } = useMemo(() => leggiAllenamento(testo), [testo])
  const daFoto = modo === 'foto'

  useEffect(() => () => { if (foto?.url) URL.revokeObjectURL(foto.url) }, [foto?.url])

  // la chiave tiene la scelta attaccata al suo lavoro anche se il coach corregge il resto del testo
  const chiave = (i, campo) => `${i}|${lette[i].ripetizioni}x${lette[i].distanza}|${campo}`
  const righe = daFoto ? lette.map((r, i) => {
    const suoi = mancano.find((m) => m.i === i)?.campi || []
    return suoi.reduce((x, c) => (scelte[chiave(i, c)] ? { ...x, [CAMPO_RIGA[c]]: scelte[chiave(i, c)] } : x), r)
  }) : lette
  const daScegliere = daFoto ? mancano.flatMap(({ i, campi }) => campi.map((campo) => ({ i, campo }))) : []
  const aperti = daScegliere.filter(({ i, campo }) => !scelte[chiave(i, campo)])
  const senzaStile = aperti.filter((x) => x.campo === 'stile')
  const senzaTipo = aperti.filter((x) => x.campo === 'tipo')
  const scegliTutti = (lista, valore) => setScelte((s) => ({ ...s, ...Object.fromEntries(lista.map(({ i, campo }) => [chiave(i, campo), valore])) }))
  const metri = righe.reduce((s, r) => s + r.distanza * r.ripetizioni * giriSerie(r), 0)

  const avvisiDi = (i) => {
    const suoi = avvisi.filter((a) => a.i === i).map((a) => a.testo)
    if (!daFoto) return suoi
    if (ripartenzaStrana(righe[i])) suoi.push(`Ripartenza strana per ${righe[i].distanza} m: controlla sulla foto`)
    if (/\d/.test(righe[i].note)) suoi.push('Nella nota c\'è un numero: controlla che non sia una ripartenza')
    return suoi.filter((t) => !t.startsWith('Tipo di lavoro non scritto')) // qui il tipo lo si chiede
  }

  const chiudi = () => { setTesto(''); setFoto(null); setScelte({}); setModo(null) }

  async function leggi(file) {
    const url = URL.createObjectURL(file)
    const mia = (f) => (f?.url === url ? f : null) // se intanto ha chiuso o cambiato foto, questa lettura non conta più
    setTesto('')
    setScelte({})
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
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { setAggiunti(0); setModo('testo') }} className={PULSANTE}>✏️ Incolla o detta</button>
          <button type="button" onClick={() => { setAggiunti(0); setModo('foto') }} className={PULSANTE}>📷 Foto del foglio</button>
        </div>
        {aggiunti > 0 && (
          <p role="status" className="mt-2 text-sm font-semibold text-green-700 bg-green-50 rounded-2xl px-3 py-2">
            {aggiunti === 1 ? '1 lavoro aggiunto' : `${aggiunti} lavori aggiunti`} dalla foto. Gli atleti non vedono ancora niente: pubblica con il pulsante in fondo.
          </p>
        )}
      </div>
    )
  }

  const leggendo = !!foto?.fase
  const titolo = daFoto ? 'Foto del foglio' : 'Incolla o detta'
  const mostraTesto = !daFoto || (foto && !leggendo)
  return (
    <section aria-label={daFoto ? 'Allenamento dalla foto del foglio' : "Incolla o detta l'allenamento"} className="bg-white rounded-3xl p-4 mb-3 shadow-card">
      {daFoto
        ? <h3 className="font-display text-lg font-extrabold text-abisso leading-tight mb-2">{titolo}</h3>
        : <label htmlFor="testo-allenamento" className="block font-display text-lg font-extrabold text-abisso leading-tight">{titolo}</label>}

      {daFoto && !foto && <CosaScrivere />}
      {daFoto && !foto && <p className="text-xs text-slate-500 mt-2">La foto resta sul telefono: non viene inviata né salvata. La prima volta si scarica il lettore (circa 40 MB, meglio col Wi-Fi).</p>}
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
      {daFoto && !leggendo && <ScegliFoto onFoto={leggi} rifai={!!foto} />}

      {mostraTesto && (
        <>
          {daFoto
            ? <label htmlFor="testo-allenamento" className="block text-xs text-slate-500 mt-3 mb-2">Ecco cosa ho letto. Confrontalo con la foto e correggi qui se serve, una riga per lavoro.</label>
            : <p className="text-xs text-slate-500 mb-2">Una riga per lavoro. Per dettare tocca il microfono della tastiera.</p>}
          <textarea id="testo-allenamento" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder={ESEMPIO}
            rows={daFoto ? Math.min(14, Math.max(6, testo.split('\n').length + 1)) : 6} maxLength={4000}
            autoFocus={!daFoto} autoCapitalize="off" autoCorrect="off" spellCheck={false}
            className="w-full border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-base text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white" />
        </>
      )}
      {foto?.dubbi?.some((d) => testo.split('\n').includes(d.scritto)) && (
        <div className="mt-2 rounded-2xl bg-amber-100 text-amber-900 px-3 py-2 text-[13px]">
          <p className="font-bold">Non sono sicuro di queste righe, controllale sulla foto:</p>
          {foto.dubbi.filter((d) => testo.split('\n').includes(d.scritto)).map((d, i) => (
            <p key={i} className="break-words"><b>{d.scritto}</b>{d.letto !== d.scritto && ` (sul foglio leggo "${d.letto}")`}</p>
          ))}
        </div>
      )}

      <div aria-live="polite">
        {senzaStile.length > 1 && (
          <button type="button" onClick={() => scegliTutti(senzaStile, 'Stile libero')}
            className="cliccabile w-full min-h-[44px] mt-2 rounded-2xl text-sm font-bold text-blue-600 bg-schiuma">
            Stile libero nei {senzaStile.length} lavori senza stile
          </button>
        )}
        {senzaTipo.length > 1 && (
          <select value="" aria-label="Stesso tipo di lavoro per tutti quelli senza" onChange={(e) => e.target.value && scegliTutti(senzaTipo, e.target.value)}
            className="w-full min-h-[44px] mt-2 rounded-2xl border-0 px-3 text-sm font-bold text-blue-600 bg-schiuma">
            <option value="">Stesso tipo nei {senzaTipo.length} lavori senza tipo…</option>
            {lavoriDaScegliere({ coach: true }).map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        )}
        {righe.length > 0 && (
          <ul className="mt-2">
            {righe.map((r, i) => {
              const inizioSerie = r.serie && righe[i - 1]?.serie?.id !== r.serie.id
              const suoi = avvisiDi(i)
              const chiesti = daScegliere.filter((x) => x.i === i)
              const manca = (campo) => aperti.some((x) => x.i === i && x.campo === campo)
              return (
                <li key={i} className={`py-2 border-b border-linea last:border-0 ${r.serie ? 'pl-3 border-l-4 border-l-blue-200' : ''}`}>
                  {inizioSerie && (
                    <p className="text-xs font-bold text-blue-700 mb-1">{r.serie.giri} giri{r.serie.recupero && ` · recupero ${r.serie.recupero}`}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <b className="text-[15px] text-abisso">{r.ripetizioni > 1 ? `${r.ripetizioni} × ` : ''}{r.distanza} {manca('stile') ? 'm' : r.stile}</b>
                    {!manca('tipo') && <span className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md ${coloreLavoro(r.tipo_lavoro)}`}>{r.tipo_lavoro}</span>}
                    <EtichettaRip lista={r.ripartenze || [r.ripartenza]} />
                  </div>
                  <NotaCoach testo={r.note} />
                  {suoi.map((a) => <p key={a} className="mt-1 text-[13px] font-semibold text-amber-900 bg-amber-100 rounded-lg px-2 py-1">{a}</p>)}
                  {chiesti.map(({ campo }) => (
                    <label key={campo} className="flex items-center gap-2 mt-1.5 text-[13px] font-semibold text-slate-600">
                      <span className="w-28 shrink-0">{campo === 'tipo' ? 'Tipo di lavoro' : 'Stile'}</span>
                      <select value={scelte[chiave(i, campo)] || ''} onChange={(e) => setScelte((s) => ({ ...s, [chiave(i, campo)]: e.target.value }))}
                        className={`flex-1 min-w-0 min-h-[44px] rounded-xl border px-3 text-[15px] font-semibold text-abisso bg-white ${manca(campo) ? 'border-red-500' : 'border-slate-200'}`}>
                        <option value="">Scegli (obbligatorio)</option>
                        {(campo === 'tipo' ? lavoriDaScegliere({ coach: true }) : STILI_PIANO).map((v) => <option key={v} value={v}>{v}</option>)}
                      </select>
                    </label>
                  ))}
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

      {aperti.length > 0 && (
        <p role="status" className="mt-3 text-[13px] font-semibold text-red-700">
          Prima di aggiungere scegli: {['stile', 'tipo'].map((c) => [c, aperti.filter((x) => x.campo === c).length]).filter(([, n]) => n)
            .map(([c, n]) => `${NOMI[c]} in ${n === 1 ? '1 lavoro' : `${n} lavori`}`).join(', ')}.
        </p>
      )}
      <div className="flex gap-2 mt-3">
        <button type="button" onClick={chiudi} className="cliccabile min-h-[48px] px-4 rounded-2xl font-bold text-slate-600 bg-bordo">Annulla</button>
        <button type="button" disabled={!righe.length || leggendo || aperti.length > 0} onClick={() => { onAggiungi(righe); if (daFoto) setAggiunti(righe.length); chiudi() }}
          className="cliccabile flex-1 min-h-[48px] rounded-2xl font-bold text-white bg-blue-600 disabled:opacity-40">
          {righe.length ? `${daFoto ? 'Conferma' : 'Aggiungi'} ${righe.length === 1 ? '1 lavoro' : `${righe.length} lavori`} · ${metri.toLocaleString('it-IT')} m` : 'Aggiungi'}
        </button>
      </div>
    </section>
  )
}
