import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Reorder, AnimatePresence, motion, useDragControls } from 'framer-motion'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { coloreLavoro, distanzaDaTipo } from '../lib/lavori'
import { lavoriDaScegliere } from '../lib/tipiLavoro'
import { ricaricaTipiLavoro, useTipiLavoro } from '../lib/useTipiLavoro'
import PiuStili from './PiuStili'
import EtichettaRip from './EtichettaRip'
import { A_SCELTA, RIGA_VUOTA, STILI_COACH, STILI_PIANO, aScelta, abbinaTempi, addGiorni, blocchiPiano, metriPiano, minutiPiano, perGiro, riassuntoVarianti, tempiDaTogliere, tempiPerRiga } from '../lib/pianoSquadra'
import { normalizzaRipartenza, ripartenzaValida, ripartenzeCheScalano } from '../lib/tempo'
import { caselleDiRiga, haTratti, pezziDiRiga, ripetizioniDiRiga, trattiPuliti } from '../lib/varianti'
import { useRegole } from '../lib/regole'
import PianoCard from './PianoCard'
import Difficolta from './Difficolta'
import { FormLavoro } from './GestioneLavori'
import { AvvisoProgrammato, QuandoSiVede } from './Programmazione'
import { leggiOrario } from '../lib/orarioSquadra'
import PeriodoSettimana from './PeriodoSettimana'
import { SUBITO, momentoDa, programmato, sceltaCompleta, sceltaDa, statoPiano } from '../lib/programmazione'
import ConEmoji from './ConEmoji'
import Icona from './Icona'
import IncollaAllenamento from './IncollaAllenamento'

const CAMPO = 'w-full min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white'
const GG = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab']
const STATO = { nuovo: 'Nuovo', bozza: 'Bozza', pubblicato: 'Pubblicato' }
const DISTANZE = [25, 50, 75, 100, 200, 400, 800]
const ANIMA = {
  initial: { opacity: 0, y: 16, scale: 0.97 }, animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, scale: 0.9, transition: { duration: 0.15 } },
  whileDrag: { scale: 1.03, boxShadow: '0 18px 40px rgba(37,99,235,0.25)', zIndex: 20 },
  transition: { type: 'spring', stiffness: 500, damping: 38 },
}

export const nuovaRiga = (extra = {}) => ({ ...RIGA_VUOTA, ...extra, _id: crypto.randomUUID() })
// Nell'editor le righe di una serie a giri tengono le ripetizioni di un solo giro (si moltiplicano al salvataggio)
const conId = (lista) => lista.map((r) => ({ ...r, _id: r._id || crypto.randomUUID(), ...(r.serie && { ripetizioni: perGiro(r) }) }))
// Ripetizioni di un giro di una riga dell'editor (qui sono già per giro: perGiro vale solo sulle righe salvate)
const ripGiro = (r) => Math.max(1, Number(r.ripetizioni) || 1)
// Stato del form in forma confrontabile, per capire se ci sono modifiche non salvate
const fotografia = (titolo, righe, vis, categorie = [], quando = SUBITO) => JSON.stringify({ titolo, vis, categorie, quando, righe: righe.map(({ _id, ...r }) => r) })
// Chiave di un blocco (riga singola o serie a giri) per riordinarli
// (per la serie si usa la sua prima riga: unica anche se due pezzi avessero lo stesso id di serie)
const chiaveBlocco = (b) => (b.serie ? 's:' + b.righe[0].riga._id : b.riga._id)

// Campo ripartenza: si scrive come si vuole (130, 1:30...) e uscendo diventa 1'30"; rosso solo se non si capisce
function InputRipartenza({ value, onChange, etichetta, placeholder = `Es. 1'30"` }) {
  return (
    <div>
      <label className="block text-xs text-slate-500 mb-1"><ConEmoji testo={etichetta} /></label>
      <input value={value ?? ''} placeholder={placeholder} inputMode="decimal" autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onBlur={(e) => onChange(normalizzaRipartenza(e.target.value))}
        className={`${CAMPO} ${ripartenzaValida(normalizzaRipartenza(value)) ? '' : 'border-red-400'}`} />
    </div>
  )
}

// Ripartenza che scala: dalla prima ripartenza, tot secondi in meno (o in più) a ogni ripetizione.
// Riempie le caselle "ripartenza di ogni ripetizione", che poi si possono ritoccare a mano.
const PASSI = [-10, -5, 5, 10]
function ScalaRipartenza({ base, rip, onScala }) {
  const valida = !!base && ripartenzaValida(normalizzaRipartenza(base))
  return (
    <PulsantiScala titolo={`Scala a ogni ripetizione${valida ? `, partendo da ${normalizzaRipartenza(base)}` : ''}`}
      avviso={!valida && 'Scrivi prima la ripartenza (sopra): da lì calcolo le altre.'}
      onPasso={(p) => { const lista = ripartenzeCheScalano(base, p, rip); if (lista.length) onScala(lista) }} />
  )
}

// Pulsanti −10" −5" +5" +10" e una casella per altri secondi; se manca la ripartenza di partenza, al loro posto l'avviso
function PulsantiScala({ titolo, avviso, onPasso, ogni = 'ripetizione', classe = 'mb-3 bg-schiuma' }) {
  const [passo, setPasso] = useState('')
  const applica = onPasso
  return (
    <div className={`rounded-2xl p-3 ${classe}`}>
      <p className="text-xs font-bold text-blue-700 mb-2">{titolo}</p>
      {avviso ? (
        <p className="text-xs text-slate-600">{avviso}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {PASSI.map((p) => (
            <button key={p} type="button" onClick={() => applica(p)} aria-label={`${Math.abs(p)} secondi ${p < 0 ? 'in meno' : 'in più'} a ogni ${ogni}`}
              className="cliccabile min-h-[40px] px-3 rounded-full bg-white text-sm font-bold text-blue-700">
              {p > 0 ? '+' : '−'}{Math.abs(p)}"
            </button>
          ))}
          <span className="flex items-center gap-1">
            <input type="text" inputMode="numeric" value={passo} placeholder="-3" aria-label={`Altri secondi a ogni ${ogni} (meno davanti per scendere)`}
              onChange={(e) => setPasso(e.target.value.replace(/[^\d-]/g, '').slice(0, 4))}
              className="w-16 min-h-[40px] rounded-full bg-white px-3 text-center text-sm font-bold text-abisso" />
            <button type="button" disabled={!Number(passo)} onClick={() => applica(Number(passo))}
              className="cliccabile min-h-[40px] px-3 rounded-full bg-blue-600 text-sm font-bold text-white disabled:opacity-40">Applica</button>
          </span>
        </div>
      )}
    </div>
  )
}

function Frecce({ su, giu, primo, ultimo }) {
  return (
    <div className="flex gap-2">
      <button onClick={su} disabled={primo} aria-label="Sposta su"
        className="w-11 h-11 rounded-full bg-gray-100 text-slate-600 font-bold disabled:opacity-30 active:scale-90 transition">↑</button>
      <button onClick={giu} disabled={ultimo} aria-label="Sposta giù"
        className="w-11 h-11 rounded-full bg-gray-100 text-slate-600 font-bold disabled:opacity-30 active:scale-90 transition">↓</button>
    </div>
  )
}

// Pulsante a pillola delle scelte del pannello (distanza, tipo, stile)
function Pillola({ attiva, onClick, children, etichetta }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={attiva} aria-label={etichetta}
      className={`cliccabile min-h-[44px] min-w-[52px] px-3.5 rounded-full text-[15px] font-bold transition active:scale-95 ${
        attiva ? 'bg-blue-600 text-white' : 'bg-bordo text-slate-600'
      }`}>
      {children}
    </button>
  )
}

// Scelte a pillole con "+" per scriverne una che non c'è
function Scelte({ titolo, valori, valore, onScegli, testo = (v) => v, tipoCampo = 'text', segnaposto }) {
  const [scrivi, setScrivi] = useState(false)
  const [nuovo, setNuovo] = useState('')
  const lista = valori.includes(valore) || valore === '' || valore == null ? valori : [...valori, valore]
  const conferma = () => {
    const v = tipoCampo === 'number' ? Number(nuovo) : nuovo.trim()
    if (v) onScegli(v)
    setScrivi(false)
    setNuovo('')
  }
  return (
    <div className="mb-4">
      <p className="text-xs font-bold tracking-widest text-slate-500 uppercase mb-2">{titolo}</p>
      <div className="flex flex-wrap gap-2">
        {lista.map((v) => <Pillola key={v} attiva={v === valore} onClick={() => onScegli(v)}>{testo(v)}</Pillola>)}
        {!scrivi && <Pillola onClick={() => setScrivi(true)} etichetta={`Aggiungi ${titolo.toLowerCase()}`}>+</Pillola>}
      </div>
      {scrivi && (
        <div className="flex gap-2 mt-2">
          <input autoFocus type={tipoCampo} inputMode={tipoCampo === 'number' ? 'numeric' : undefined} value={nuovo}
            onChange={(e) => setNuovo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && conferma()}
            placeholder={segnaposto} className={CAMPO} />
          <button type="button" onClick={conferma} className="shrink-0 min-h-[46px] px-4 rounded-2xl bg-blue-600 text-white font-bold">OK</button>
        </div>
      )}
    </div>
  )
}

// Vasche da cronometrare: per ogni ripetizione il coach tocca i pezzi che contano per i tempi
// (nel misto i 4 stili, negli altri stili le vasche). L'atleta poi scrive solo quei tempi.
function VascheDaCronometrare({ r, rip, onCambia }) {
  const misti = (j) => (ripetizioniDiRiga(r)[j]?.stile || r.stile) === 'Misti'
  const ripetizioni = Array.from({ length: rip }, (_, j) => j)
  if (!ripetizioni.some((j) => pezziDiRiga(r, j).length)) return null
  if (!r.tratti) {
    return (
      <button type="button" onClick={() => onCambia({ vasca: 25, scelte: [] })}
        className="cliccabile w-full min-h-[48px] mb-4 rounded-2xl text-sm font-bold text-blue-600 bg-schiuma">
        Scegli le vasche da cronometrare (es. un 50 forte nel 200 misto)
      </button>
    )
  }
  const scelte = r.tratti.scelte || []
  const tocca = (j, k) => {
    const lista = Array.from({ length: rip }, (_, x) => [...(scelte[x] || [])])
    lista[j] = lista[j].includes(k) ? lista[j].filter((x) => x !== k) : [...lista[j], k].sort((a, b) => a - b)
    onCambia({ ...r.tratti, scelte: lista })
  }
  // 1ª ripetizione → 1° pezzo, 2ª → 2°…: il caso del misto con uno stile forte diverso ogni volta
  const aScalare = () => onCambia({ ...r.tratti, scelte: ripetizioni.map((j) => (pezziDiRiga(r, j).length ? [j % pezziDiRiga(r, j).length] : [])) })
  const anteprima = caselleDiRiga({ ...r, ripetizioni: rip })
  return (
    <div className="bg-gray-50 rounded-2xl p-3 mb-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-600">Vasche da cronometrare</p>
        <button type="button" onClick={() => onCambia(undefined)} className="text-xs font-semibold text-red-600 px-2 min-h-[36px]">Togli</button>
      </div>
      <p className="text-xs text-slate-500 mb-2">
        Tocca i pezzi di cui vuoi il tempo. Nel misto l'ordine è delfino, dorso, rana, stile; le vasche vicine fanno un tratto solo.
      </p>
      {ripetizioni.some((j) => !misti(j)) && (
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs text-slate-500">Vasca</span>
          {[25, 50].map((v) => (
            <Pillola key={v} attiva={(Number(r.tratti.vasca) || 25) === v} onClick={() => onCambia({ ...r.tratti, vasca: v, scelte: [] })}>{v} m</Pillola>
          ))}
        </div>
      )}
      <div className="space-y-2">
        {ripetizioni.map((j) => {
          const pezzi = pezziDiRiga(r, j)
          return (
            <div key={j} className="flex items-start gap-2">
              <span className="w-8 shrink-0 pt-3 text-sm font-bold text-slate-500">{j + 1}ª</span>
              {pezzi.length ? (
                <div className={misti(j) ? 'flex-1 grid grid-cols-4 gap-1.5' : 'flex flex-wrap gap-1.5'}>
                  {pezzi.map((p, k) => {
                    const attiva = (scelte[j] || []).includes(k)
                    return (
                      <button key={k} type="button" onClick={() => tocca(j, k)} aria-pressed={attiva}
                        aria-label={`Ripetizione ${j + 1}: ${misti(j) ? `${p.distanza} m ${p.nome}` : `vasca ${k + 1}`}`}
                        className={`cliccabile min-h-[44px] min-w-[44px] px-1.5 rounded-xl text-[13px] font-bold transition active:scale-95 ${
                          attiva ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 border border-slate-200'
                        }`}>
                        {misti(j) ? p.nome : k + 1}
                      </button>
                    )
                  })}
                </div>
              ) : <span className="pt-3 text-xs text-slate-400">non si divide</span>}
            </div>
          )
        })}
      </div>
      {rip > 1 && (
        <button type="button" onClick={aScalare} className="cliccabile min-h-[44px] mt-2 text-sm font-semibold text-blue-600">
          Uno diverso per ripetizione (1ª il primo, 2ª il secondo…)
        </button>
      )}
      <p className="text-xs text-slate-500 mt-2">
        {anteprima.length ? `Tempi da scrivere: ${anteprima.map((c) => c.breve).join(' · ')}` : 'Nessuna vasca scelta: si scrive il tempo di ogni ripetizione intera.'}
      </p>
    </div>
  )
}

// Il pannello che sale dal basso per compilare un lavoro: pulsanti grandi al posto delle tendine
// tipiPersonali: senza squadra (riscaldamenti dell'atleta) i tipi scritti a mano, es. "Metà e metà forte"
export function FoglioLavoro({ r, i, n, inSerie, semplice = false, squadraId, tipiPersonali = [], cambia, cambiaTipo, onSu, onGiu, primo, ultimo, onTogli, onChiudi }) {
  const [altro, setAltro] = useState(!!(r.note || r.minuti || Array.isArray(r.ripartenze)))
  const [nuovoTipo, setNuovoTipo] = useState(false)
  const [tipoScritto, setTipoScritto] = useState('')
  const tipi = lavoriDaScegliere({ coach: true, tieni: r.tipo_lavoro })
  tipiPersonali.forEach((t) => { if (!tipi.some((x) => x.toLowerCase() === t.toLowerCase())) tipi.push(t) })
  // Tipo scritto a mano (senza squadra): vale per questo lavoro e si ritrova nei prossimi riscaldamenti
  function confermaTipoScritto() {
    const v = tipoScritto.trim().replace(/\s+/g, ' ').slice(0, 30)
    if (v) cambiaTipo(i, tipi.find((x) => x.toLowerCase() === v.toLowerCase()) || v.charAt(0).toUpperCase() + v.slice(1))
    setTipoScritto('')
    setNuovoTipo(false)
  }
  const rip = Math.min(50, Math.max(1, Number(r.ripetizioni) || 1))
  const personali = Array.isArray(r.ripartenze)
  const variante = Array.isArray(r.stili) || Array.isArray(r.note_rip)
  const cambiaVariante = (campo, j, v) => {
    const lista = Array.from({ length: rip }, (_, k) => r[campo]?.[k] ?? '')
    lista[j] = v
    cambia(i, campo, lista)
  }
  const cambiaRipartenza = (j, v) => {
    const lista = Array.from({ length: rip }, (_, k) => r.ripartenze?.[k] ?? '')
    lista[j] = v
    cambia(i, 'ripartenze', lista)
  }
  // Tipo di lavoro nuovo, solo per questa squadra: poi è subito scelto
  async function salvaTipo(v) {
    const { error } = await supabase.from('tipi_lavoro').insert({
      squadra_id: squadraId, sigla: v.sigla, descrizione: v.descrizione, peso: v.peso, gruppo: v.gruppo, colore: v.colore,
    })
    if (error) return error.code === '23505' ? `Esiste già un lavoro chiamato "${v.sigla}".` : 'Non sono riuscito a salvare: ' + error.message
    ricaricaTipiLavoro()
    cambiaTipo(i, v.sigla)
    setNuovoTipo(false)
    return ''
  }

  // Esc chiude il pannello
  useEffect(() => {
    const tasto = (e) => e.key === 'Escape' && onChiudi()
    window.addEventListener('keydown', tasto)
    return () => window.removeEventListener('keydown', tasto)
  }, [onChiudi])

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onChiudi}>
      <motion.div role="dialog" aria-modal="true" aria-label={`Lavoro ${n}`} onClick={(e) => e.stopPropagation()}
        initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 36 }}
        className="w-full max-w-md sm:max-w-xl bg-white rounded-t-[28px] max-h-[90vh] overflow-y-auto px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto mb-3" />
        <div className="flex items-center justify-between mb-1">
          <p className="font-display text-xl font-extrabold text-abisso">{inSerie ? `${n}° della serie` : `Lavoro ${n}`}</p>
          <Frecce su={onSu} giu={onGiu} primo={primo} ultimo={ultimo} />
        </div>
        <button type="button" onClick={onChiudi} className="cliccabile min-h-[44px] mb-2 -ml-1 px-1 text-sm font-bold text-blue-600">← Indietro</button>

        <p className="text-xs font-bold tracking-widest text-slate-500 uppercase mb-2">{inSerie ? 'Ripetizioni per giro' : 'Ripetizioni'}</p>
        <div className="flex items-center gap-3 mb-4">
          <button type="button" onClick={() => cambia(i, 'ripetizioni', Math.max(1, rip - 1))} disabled={rip <= 1} aria-label="Una ripetizione in meno"
            className="cliccabile w-12 h-12 rounded-full bg-schiuma text-blue-600 text-2xl font-bold disabled:opacity-30">−</button>
          <input type="number" min="1" max="50" inputMode="numeric" value={r.ripetizioni} aria-label="Ripetizioni"
            onChange={(e) => cambia(i, 'ripetizioni', e.target.value)}
            className="w-20 min-h-[48px] text-center font-display text-3xl font-extrabold text-abisso bg-bordo rounded-2xl" />
          <button type="button" onClick={() => cambia(i, 'ripetizioni', Math.min(50, rip + 1))} disabled={rip >= 50} aria-label="Una ripetizione in più"
            className="cliccabile w-12 h-12 rounded-full bg-schiuma text-blue-600 text-2xl font-bold disabled:opacity-30">+</button>
        </div>

        <Scelte titolo="Distanza" valori={DISTANZE} valore={Number(r.distanza) || ''} testo={(v) => `${v}`}
          onScegli={(v) => cambia(i, 'distanza', v)} tipoCampo="number" segnaposto="Metri, es. 150" />

        <div className="mb-4">
          <p className="text-xs font-bold tracking-widest text-slate-500 uppercase mb-2">Tipo</p>
          <div className="flex flex-wrap gap-2">
            {tipi.map((t) => (
              <Pillola key={t} attiva={t === r.tipo_lavoro} onClick={() => cambiaTipo(i, t)}>{t}</Pillola>
            ))}
            {!nuovoTipo && <Pillola onClick={() => setNuovoTipo(true)} etichetta="Aggiungi un tipo di lavoro">+</Pillola>}
          </div>
          {nuovoTipo && squadraId && (
            <FormLavoro esistenti={[]} conSquadra onSalva={salvaTipo} onAnnulla={() => setNuovoTipo(false)} />
          )}
          {nuovoTipo && !squadraId && (
            <div className="mt-2">
              <div className="flex gap-2">
                <input autoFocus value={tipoScritto} maxLength={30} aria-label="Nuovo tipo di lavoro"
                  onChange={(e) => setTipoScritto(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); confermaTipoScritto() } }}
                  placeholder="Es. Metà e metà forte" className={CAMPO} />
                <button type="button" onClick={confermaTipoScritto} disabled={!tipoScritto.trim()}
                  className="shrink-0 px-4 min-h-[46px] font-bold text-white bg-blue-600 rounded-2xl disabled:opacity-40">OK</button>
              </div>
              <p className="text-xs text-slate-500 mt-1">Resta tra i tuoi tipi: lo ritrovi nei prossimi riscaldamenti.</p>
              <button type="button" onClick={() => { setNuovoTipo(false); setTipoScritto('') }} className="min-h-[44px] text-sm font-bold text-slate-600">Annulla</button>
            </div>
          )}
        </div>

        <Scelte titolo="Stile" valori={STILI_PIANO} valore={r.stile} segnaposto="Es. Pinne" onScegli={(v) => {
          cambia(i, 'stile', v)
          // "A scelta" vale per tutto il lavoro: niente stili diversi per ripetizione né vasche da cronometrare
          if (v === A_SCELTA) { cambia(i, 'stili', undefined); cambia(i, 'tratti', null) }
        }} />
        {aScelta(r) && (
          <p className="-mt-2 mb-4 rounded-2xl bg-schiuma px-3 py-2 text-xs font-semibold text-blue-700">
            Ogni atleta, scrivendo i tempi, sceglie lo stile che ha fatto. Il tempo va nella categoria di quello stile.
          </p>
        )}

        {rip > 1 && !aScelta(r) && (variante ? (
          <div className="bg-gray-50 rounded-2xl p-3 mb-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-600">Stile e nota di ogni ripetizione</p>
              <button type="button" onClick={() => { cambia(i, 'stili', undefined); cambia(i, 'note_rip', undefined) }} className="text-xs font-semibold text-red-600 px-2 min-h-[36px]">Togli</button>
            </div>
            <p className="text-xs text-slate-500 mb-2">Dove non scegli nulla vale lo stile generale ({r.stile}). Esempio: 1ª Stile libero "forte", 2ª Proprio stile "piano".</p>
            <div className="space-y-2">
              {Array.from({ length: rip }, (_, j) => (
                <div key={j} className="grid grid-cols-[2rem_1fr_1fr] gap-2 items-center">
                  <span className="text-sm font-bold text-slate-500">{j + 1}ª</span>
                  <select value={r.stili?.[j] || ''} aria-label={`Stile della ripetizione ${j + 1}`}
                    onChange={(e) => cambiaVariante('stili', j, e.target.value)} className={CAMPO}>
                    <option value="">Come sopra</option>
                    {STILI_COACH.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <input value={r.note_rip?.[j] || ''} placeholder="forte, piano…" aria-label={`Nota della ripetizione ${j + 1}`}
                    onChange={(e) => cambiaVariante('note_rip', j, e.target.value)} className={CAMPO} />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => { cambia(i, 'stili', []); cambia(i, 'note_rip', []) }}
            className="cliccabile w-full min-h-[48px] mb-4 rounded-2xl text-sm font-bold text-blue-600 bg-schiuma">
            Stili diversi nelle ripetizioni (es. 2 stile e 2 proprio stile)
          </button>
        ))}

        {!inSerie && !semplice && !aScelta(r) && <VascheDaCronometrare r={r} rip={rip} onCambia={(v) => cambia(i, 'tratti', v)} />}

        <InputRipartenza etichetta="Ripartenza (facoltativa)" value={r.ripartenza} onChange={(v) => cambia(i, 'ripartenza', v)} />

        {!altro ? (
          <button type="button" onClick={() => setAltro(true)} className="min-h-[44px] mt-2 text-sm font-semibold text-blue-600">
            + Note, durata del lavoro, ripartenze diverse o che scalano
          </button>
        ) : (
          <div className="mt-3 space-y-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Note (recupero, ritmo...)</ConEmoji></label>
              <input value={r.note} onChange={(e) => cambia(i, 'note', e.target.value)} placeholder={'Es. rec 20", gambe veloci'} className={CAMPO} />
            </div>
            {!inSerie && (
              <div>
                <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Durata lavoro (min)</ConEmoji></label>
                <input type="number" min="1" step="1" inputMode="numeric" value={r.minuti ?? ''} placeholder="Es. 10"
                  onChange={(e) => cambia(i, 'minuti', e.target.value)} className={CAMPO} />
              </div>
            )}
            {!inSerie && rip > 1 && (personali ? (
              <div className="bg-gray-50 rounded-2xl p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-600">Ripartenza di ogni ripetizione</p>
                  <button onClick={() => cambia(i, 'ripartenze', undefined)} className="text-xs font-semibold text-red-600 px-2 min-h-[36px]">Togli</button>
                </div>
                <ScalaRipartenza base={r.ripartenza || r.ripartenze?.[0]} rip={rip} onScala={(lista) => cambia(i, 'ripartenze', lista)} />
                <p className="text-xs text-slate-500 mb-2">Le caselle vuote usano la ripartenza generale. Puoi correggere ogni casella a mano.</p>
                <div className="grid grid-cols-3 gap-2">
                  {Array.from({ length: rip }, (_, j) => (
                    <InputRipartenza key={j} etichetta={`${j + 1}° ${r.distanza || ''}`} value={r.ripartenze[j]}
                      placeholder={r.ripartenza || `1'30"`} onChange={(v) => cambiaRipartenza(j, v)} />
                  ))}
                </div>
              </div>
            ) : (
              <button onClick={() => cambia(i, 'ripartenze', [])} className="text-sm font-semibold text-blue-600 min-h-[44px] text-left">
                + Ripartenza diversa per ogni ripetizione (anche che scala di tot secondi)
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-[1fr_2fr] gap-2 mt-5">
          {onTogli
            ? <button type="button" onClick={onTogli} className="font-bold text-red-600 bg-red-50 rounded-2xl min-h-[52px]">Togli</button>
            : <span />}
          <button type="button" onClick={onChiudi} className="font-display text-lg font-extrabold text-white bg-blue-600 rounded-2xl min-h-[52px]">Fatto</button>
        </div>
      </motion.div>
    </div>
  )
}

// Un lavoro in una riga leggibile ("4 × 400 Stile libero", sotto il tipo per esteso): toccandolo si apre il pannello,
// il cestino a destra lo toglie subito (si può annullare)
function RigaBreve({ r, onApri, onTogli, maniglia }) {
  const sotto = [riassuntoVarianti(r), haTratti(r) && `⏱ ${caselleDiRiga(r).map((c) => c.breve).join(', ')}`, r.note].filter(Boolean).join(' · ')
  const descrizione = `${Number(r.ripetizioni) > 1 ? `${r.ripetizioni} × ` : ''}${r.distanza} ${r.stile}`
  return (
    <div className="flex items-center gap-1">
      {maniglia}
      <button type="button" onClick={onApri} aria-label={`Modifica ${descrizione}, ${r.tipo_lavoro}`}
        className="cliccabile flex-1 min-w-0 min-h-[60px] flex flex-col justify-center text-left py-1.5">
        <span className="block text-[17px] text-abisso truncate">
          <b className="font-display font-extrabold">{Number(r.ripetizioni) > 1 ? `${r.ripetizioni} × ` : ''}{r.distanza}</b> {r.stile}
        </span>
        <span className="flex items-center gap-1.5 mt-0.5 min-w-0">
          <span className={`shrink-0 text-[11px] font-extrabold px-2 py-0.5 rounded-md ${coloreLavoro(r.tipo_lavoro)}`}>{r.tipo_lavoro}</span>
          <PiuStili r={r} />
          <EtichettaRip className="shrink-0" perGiro={r.serie ? ripGiro(r) : 1}
            lista={(Array.isArray(r.ripartenze) && r.ripartenze.some(Boolean) ? r.ripartenze.map((x) => x || r.ripartenza) : [r.ripartenza]).map(normalizzaRipartenza)} />
          {sotto && <span className="text-[13px] text-slate-500 truncate">{sotto}</span>}
        </span>
      </button>
      {onTogli && (
        <button type="button" onClick={onTogli} aria-label={`Togli ${descrizione}`}
          className="cliccabile shrink-0 w-11 h-11 rounded-full text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center">
          <Cestino />
        </button>
      )}
    </div>
  )
}

function Cestino() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h16" /><path d="M10 11v6M14 11v6" /><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" /><path d="M9 7V4.5h6V7" />
    </svg>
  )
}

function Maniglia({ controlli }) {
  return (
    <span onPointerDown={(e) => controlli.start(e)} style={{ touchAction: 'none' }} aria-hidden="true"
      className="w-7 shrink-0 text-xl text-slate-300 cursor-grab active:cursor-grabbing select-none text-center">⠿</span>
  )
}

// Un lavoro singolo nella lista: si trascina dalla maniglia ⠿ (o con le frecce nel pannello)
export function RigaLavoro({ chiave, r, onApri, onTogli }) {
  const controlli = useDragControls()
  return (
    <Reorder.Item as="div" value={chiave} dragListener={false} dragControls={controlli} {...ANIMA}
      className="relative bg-white rounded-3xl pl-2 pr-1.5 py-1 mb-2 shadow-card">
      <RigaBreve r={r} onApri={onApri} onTogli={onTogli} maniglia={<Maniglia controlli={controlli} />} />
    </Reorder.Item>
  )
}

// Riquadro di conferma al centro dello schermo, con lo sfondo scurito
function Conferma({ titolo, testo, si, no, bottone = 'Sì, togli' }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={no}>
      <div role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl text-center">
        <p className="text-3xl mb-2">⚠️</p>
        <p className="font-bold text-lg mb-2">{titolo}</p>
        <p className="text-sm text-slate-600 mb-5">{testo}</p>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={no} className="font-bold text-slate-600 bg-gray-100 rounded-2xl py-3">Annulla</button>
          <button onClick={si} className="font-bold text-white bg-red-600 rounded-2xl py-3">{bottone}</button>
        </div>
      </div>
    </div>
  )
}

// Numero di giri: si scrive o si usano − e +; vale quando esci dal campo
function CampoGiri({ giri, annulli, onGiri }) {
  const [testo, setTesto] = useState(String(giri))
  useEffect(() => setTesto(String(giri)), [giri, annulli])
  const conferma = () => {
    const n = Math.round(Number(testo))
    if (n >= 1 && n <= 20 && n !== giri) onGiri(n)
    else setTesto(String(giri))
  }
  const tasto = 'w-10 shrink-0 rounded-xl bg-white border border-gray-200 text-blue-600 font-bold text-lg disabled:opacity-30 active:scale-90 transition'
  return (
    <div>
      <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Giri</ConEmoji></label>
      <div className="flex gap-1">
        <button onClick={() => onGiri(giri - 1)} disabled={giri <= 1} aria-label="Togli un giro" className={tasto}>−</button>
        <input type="number" min="1" max="20" inputMode="numeric" value={testo} onChange={(e) => setTesto(e.target.value)}
          onBlur={conferma} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} className={`${CAMPO} text-center !px-1 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none`} />
        <button onClick={() => onGiri(giri + 1)} disabled={giri >= 20} aria-label="Aggiungi un giro" className={tasto}>+</button>
      </div>
    </div>
  )
}

// Serie a giri: un gruppo di lavori nuotati in sequenza e ripetuti N volte (es. 3 giri di 400-300-200).
// Il Giro 1 definisce i lavori (si toccano per aprirli); ogni altro giro ha la sua casella, dove si può cambiare la ripartenza.
function SerieGiri({ chiave, serie, righe, annulli, cambiaSerie, cambiaGiri, cambiaRipGiro, scalaSerie, aggiungiInSerie, sciogli, onApri, onTogli }) {
  const controlli = useDragControls()
  const giri = Math.max(1, Number(serie.giri) || 1)
  const conBase = righe.some(({ riga }) => ripartenzaValida(normalizzaRipartenza(riga.ripartenza)) && riga.ripartenza)
  return (
    <Reorder.Item as="div" value={chiave} dragListener={false} dragControls={controlli} {...ANIMA}
      className="relative bg-blue-50/60 border-2 border-blue-200 rounded-3xl p-3 mb-2 shadow-sm">
      <div className="flex items-center gap-1 mb-3">
        <Maniglia controlli={controlli} />
        <p className="text-blue-700 text-sm font-bold">Serie a giri</p>
      </div>
      {/* sul telefono i giri stanno da soli in alto, recupero e durata sotto a metà larghezza */}
      <div className="grid grid-cols-2 sm:grid-cols-[8.5rem_1fr_1fr] gap-2 mb-1 px-1">
        <div className="col-span-2 max-w-[12rem] sm:col-span-1 sm:max-w-none">
          <CampoGiri giri={giri} annulli={annulli} onGiri={(n) => cambiaGiri(serie.id, n)} />
        </div>
        <InputRipartenza etichetta="Recupero tra i giri" placeholder={'Es. 20"'} value={serie.recupero}
          onChange={(v) => cambiaSerie(serie.id, 'recupero', v)} />
        <div>
          <label className="block text-xs text-slate-500 mb-1"><ConEmoji>Durata (min)</ConEmoji></label>
          <input type="number" min="1" step="1" inputMode="numeric" value={serie.minuti ?? ''} placeholder="Es. 45"
            onChange={(e) => cambiaSerie(serie.id, 'minuti', e.target.value)} className={CAMPO} />
        </div>
      </div>
      <p className="text-sm font-bold text-blue-700 px-1 mt-3 mb-2">Giro 1 · tocca un lavoro per cambiarlo</p>
      {righe.map(({ riga, indice }) => (
        <div key={riga._id} className="bg-white rounded-2xl pl-3 pr-1.5 py-0.5 mb-2">
          <RigaBreve r={riga} onApri={() => onApri(riga._id)} onTogli={righe.length > 1 ? () => onTogli(indice) : null} />
        </div>
      ))}
      <div className="flex items-center justify-between gap-2 px-1 mb-3">
        <button onClick={() => aggiungiInSerie(serie.id)} className="min-h-[44px] text-sm font-semibold text-blue-600">+ Lavoro nella serie</button>
        <button onClick={() => sciogli(serie.id)} className="min-h-[44px] text-sm text-slate-500">Sciogli serie</button>
      </div>
      {giri > 1 && (
        <PulsantiScala titolo="Ripartenze che scalano a ogni giro" ogni="giro" classe="mb-3 bg-white border border-blue-100"
          avviso={!conBase && 'Scrivi la ripartenza dei lavori del Giro 1: da lì calcolo quelle degli altri giri.'}
          onPasso={(p) => scalaSerie(serie.id, p)} />
      )}
      <AnimatePresence initial={false}>
        {Array.from({ length: giri - 1 }, (_, x) => x + 1).map((g) => (
          <motion.div key={g} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden">
            <div className="bg-white border border-blue-100 rounded-2xl p-3 mb-2">
              <div className="flex items-center justify-between mb-1">
                <p className="text-sm font-bold text-blue-700">Giro {g + 1}</p>
                {g === giri - 1 && (
                  <button onClick={() => cambiaGiri(serie.id, giri - 1)} className="text-xs text-red-500 min-h-[36px]">✕ Togli giro</button>
                )}
              </div>
              <p className="text-xs text-slate-500 mb-2">Stessi lavori del Giro 1. Cambia la ripartenza solo se in questo giro è diversa.</p>
              {righe.map(({ riga, indice }) => Array.from({ length: ripGiro(riga) }, (_, k) => {
                const j = g * ripGiro(riga) + k
                return (
                  <div key={`${riga._id}-${k}`} className="grid grid-cols-[1fr_7rem] items-end gap-2 mb-1">
                    <p className="text-sm text-slate-600 pb-2.5">
                      {riga.distanza} m {riga.stile}{ripGiro(riga) > 1 ? ` (${k + 1})` : ''}
                      <span className="text-xs text-slate-500"> · {riga.tipo_lavoro}</span>
                    </p>
                    <InputRipartenza etichetta="Ripartenza" placeholder={riga.ripartenza || 'Es. 1\'30"'}
                      value={riga.ripartenze?.[j]} onChange={(v) => cambiaRipGiro(indice, j, v)} />
                  </div>
                )
              }))}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
      <button onClick={() => cambiaGiri(serie.id, giri + 1)} disabled={giri >= 20}
        className="w-full min-h-[44px] text-sm font-bold text-blue-600 bg-white border border-dashed border-blue-300 rounded-2xl disabled:opacity-40">
        + Aggiungi giro
      </button>
    </Reorder.Item>
  )
}

// I modi per aggiungere lavori, in una card sola: quello di tutti i giorni in evidenza, gli altri tre sotto, più leggeri.
function AggiungiLavori({ incolla, vuoto, onLavoro, onSerie, onTesto, onFoto }) {
  const altri = [['giri', 'Serie a giri', onSerie], incolla && ['matita', incolla, onTesto], ['fotocamera', 'Foto del foglio', onFoto]].filter(Boolean)
  return (
    <div className="bg-white rounded-3xl p-4 pb-2 shadow-card">
      {vuoto && (
        <div className="mb-3">
          <p className="font-display text-lg font-extrabold text-abisso leading-tight">Ancora nessun lavoro</p>
          <p className="text-xs text-slate-500">Se vuoi solo segnare il giorno, basta la categoria qui sopra.</p>
        </div>
      )}
      <button type="button" onClick={onLavoro}
        className="cliccabile w-full min-h-[48px] flex items-center justify-center gap-2 text-[15px] font-bold text-blue-600 bg-schiuma rounded-2xl">
        <Icona nome="piu" className="w-5 h-5" spessore={2.2} />
        Aggiungi lavoro
      </button>
      <div className={`grid ${incolla ? 'grid-cols-3' : 'grid-cols-2'} gap-1 mt-2`}>
        {altri.map(([icona, nome, onTocca]) => (
          <button key={nome} type="button" onClick={onTocca}
            className="cliccabile min-h-[60px] px-1 flex flex-col items-center justify-center gap-1 text-[13px] leading-tight font-semibold text-slate-600">
            <Icona nome={icona} className="w-5 h-5 text-slate-400" spessore={1.7} />
            {nome}
          </button>
        ))}
      </div>
    </div>
  )
}

// Il coach prepara l'allenamento di un giorno per la squadra (non un allenamento per sé).
// onChiudi (facoltativo): chi apre l'editor (la home) lo richiude dopo Pubblica, Bozza o Esci.
// La categoria del giorno: la sceglie il coach (di solito una, con + quante ne vuole). Compare nel calendario.
function CategoriaGiorno({ scelte, onCambia }) {
  const [apri, setApri] = useState(false)
  const libere = lavoriDaScegliere({ coach: true }).filter((s) => !scelte.includes(s))
  return (
    <div className="bg-white rounded-3xl p-4 mb-3 shadow-card">
      <div className="flex items-start gap-3 mb-3">
        <span aria-hidden="true" className="shrink-0 w-11 h-11 rounded-2xl bg-blue-50 flex items-center justify-center text-2xl">📅</span>
        <div className="min-w-0">
          <p className="font-display text-lg font-extrabold text-abisso leading-tight">Categoria del giorno</p>
          <p className="text-xs text-slate-500">Compare nel calendario. Non serve scrivere l'allenamento: puoi segnare solo la categoria.</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {scelte.map((s) => (
          <button key={s} type="button" onClick={() => onCambia(scelte.filter((x) => x !== s))} aria-label={`Togli la categoria ${s}`}
            className={`min-h-[44px] px-4 rounded-full text-sm font-bold ${coloreLavoro(s)}`}>{s} <span aria-hidden="true">×</span></button>
        ))}
        <button type="button" onClick={() => setApri(!apri)} aria-expanded={apri}
          className="cliccabile min-h-[44px] px-4 rounded-full text-sm font-bold text-blue-600 bg-schiuma">
          + {scelte.length ? 'Aggiungi categoria' : 'Scegli la categoria'}
        </button>
      </div>
      {apri && (
        <div className="flex flex-wrap gap-1.5 mt-2" role="group" aria-label="Categorie disponibili">
          {libere.map((s) => (
            <button key={s} type="button" onClick={() => { onCambia([...scelte, s]); setApri(false) }}
              className={`min-h-[40px] px-3 rounded-full text-xs font-bold ${coloreLavoro(s)}`}>{s}</button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function EditorAllenamento({ squadra, giorno, onChiudi }) {
  const { user } = useAuth()
  useTipiLavoro() // i lavori accesi per questa squadra (anche quelli aggiunti dal coach)
  const { puo } = useRegole()
  const navigate = useNavigate()
  const [titolo, setTitolo] = useState('')
  const [categorie, setCategorie] = useState([])
  const [righe, setRighe] = useState([])
  const [vis, setVis] = useState('squadra')
  const [quando, setQuando] = useState(SUBITO)      // da quando lo vedono atleti e genitori
  const [salvatoDal, setSalvatoDal] = useState(null) // il momento salvato nella banca dati
  const [orarioFisso, setOrarioFisso] = useState(SUBITO)
  const [stato, setStato] = useState('nuovo')
  const [extra, setExtra] = useState([])
  const [errore, setErrore] = useState('')
  const [ok, setOk] = useState('')
  // Dopo la pubblicazione si vede la vista compatta; "Modifica" riapre l'editor
  const [modifica, setModifica] = useState(true)
  const [salvato, setSalvato] = useState(() => fotografia('', [], 'squadra'))
  const [tempi, setTempi] = useState([])         // tempi già registrati dagli atleti in questo giorno
  const [conferma, setConferma] = useState(null) // { titolo, testo, bottone?, si, no } quando un cambio chiede conferma
  const [iniziali, setIniziali] = useState([])   // le righe com'erano salvate: per capire se il coach ha cambiato uno stile
  const [annulli, setAnnulli] = useState(0)      // riporta il campo Giri al valore di prima dopo "Annulla"
  const [aperto, setAperto] = useState(null)     // _id del lavoro aperto nel pannello
  const [opzioni, setOpzioni] = useState(false)
  const [tolto, setTolto] = useState(null)       // { riga, i } l'ultimo lavoro tolto, per "Annulla"

  async function caricaTempi() {
    const { data: atleti } = await supabase.from('profiles').select('id').eq('squadra_id', squadra.id)
    const ids = (atleti || []).map((a) => a.id)
    if (!ids.length) return setTempi([])
    const { data } = await supabase.from('allenamenti').select('id, atleta_id, tipo_lavoro, distanza, stile, passaggi')
      .in('atleta_id', ids).eq('data_allenamento', giorno).order('created_at')
    setTempi(data || [])
  }

  async function carica() {
    caricaTempi()
    const { data } = await supabase.from('allenamenti_squadra').select('*').eq('squadra_id', squadra.id).eq('data', giorno).maybeSingle()
    const t = data?.titolo || ''
    const r = data?.righe?.length ? conId(data.righe) : []
    const v = data?.visibilita || 'squadra'
    const c = Array.isArray(data?.categorie) ? data.categorie : []
    setTitolo(t)
    setCategorie(c)
    setRighe(r)
    setIniziali(r)
    setVis(v)
    const fisso = await leggiOrario(squadra.id)
    setOrarioFisso(fisso)
    // un allenamento nuovo parte con l'orario fisso della squadra, se il coach l'ha impostato
    const q = data ? sceltaDa(data.visibile_dal, giorno) : fisso
    setQuando(q)
    setSalvatoDal(data?.visibile_dal || null)
    setSalvato(fotografia(t, r, v, c, q))
    setStato(data ? (data.pubblicato ? 'pubblicato' : 'bozza') : 'nuovo')
    return data
  }

  useEffect(() => {
    let attivo = true
    setErrore('')
    setOk('')
    setExtra([])
    setAperto(null)
    setModifica(true)
    carica().then(() => { if (attivo) setModifica(true) })
    return () => { attivo = false }
  }, [giorno, squadra.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // La categoria del giorno si salva da sola, senza premere Salva (come il periodo della settimana).
  // Giorno già salvato: cambia solo la categoria. Giorno nuovo: nasce una bozza con la sola categoria.
  async function cambiaCategorie(nuove) {
    const prima = categorie
    setCategorie(nuove)
    setErrore('')
    const { error } = stato === 'nuovo'
      ? await supabase.from('allenamenti_squadra').insert({
        squadra_id: squadra.id, coach_id: squadra.coach_id || user.id, data: giorno, categorie: nuove, righe: [],
        visibilita: 'squadra', pubblicato: false, visibile_dal: null,
      })
      : await supabase.from('allenamenti_squadra').update({ categorie: nuove }).eq('squadra_id', squadra.id).eq('data', giorno)
    if (error) {
      setCategorie(prima)
      return setErrore('Non sono riuscito a salvare la categoria: ' + error.message)
    }
    if (stato === 'nuovo') setStato('bozza')
    window.dispatchEvent(new Event('allenamenti-cambiati'))
    // la categoria è già salvata: non conta come modifica da salvare
    setSalvato((f) => { const o = JSON.parse(f); o.categorie = nuove; return JSON.stringify(o) })
  }

  function tornaIndietro() {
    const altro = extra.length > 0 || fotografia(titolo, righe, vis, categorie, quando) !== salvato
    if (altro && !window.confirm('Hai cambiato altro oltre alla categoria e non è salvato. Tornare indietro senza salvarlo?')) return
    if (onChiudi) return onChiudi()
    navigate('/calendario')
  }

  const modificato = extra.length > 0 || fotografia(titolo, righe, vis, categorie, quando) !== salvato

  // Esce dalla modifica scartando ciò che non hai salvato (chiede conferma se c'è qualcosa da perdere)
  async function esci() {
    if (modificato && !window.confirm('Ci sono modifiche non salvate. Uscire senza salvare?')) return
    setErrore('')
    setOk('')
    setExtra([])
    if (onChiudi) return onChiudi()
    if (stato === 'nuovo') return navigate('/dashboard')
    await carica()
    setModifica(false)
  }

  const blocchi = blocchiPiano(righe)
  const chiavi = blocchi.map(chiaveBlocco)
  // Ricostruisce le righe dall'ordine dei blocchi (una serie si sposta tutta insieme)
  const riordina = (nuove) => {
    const perChiave = Object.fromEntries(blocchi.map((b) => [chiaveBlocco(b), b.serie ? b.righe.map((x) => x.riga) : [b.riga]]))
    setRighe(nuove.flatMap((k) => perChiave[k]))
  }
  const sposta = (chiave, verso) => {
    const i = chiavi.indexOf(chiave)
    const j = i + verso
    if (j < 0 || j >= chiavi.length) return
    const copia = [...chiavi]
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
    riordina(copia)
  }
  // Dentro una serie si scambia solo con la riga vicina della stessa serie
  const spostaInSerie = (i, verso) => {
    const j = i + verso
    if (righe[j]?.serie?.id !== righe[i].serie?.id) return
    const copia = [...righe]
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
    setRighe(copia)
  }

  const cambia = (i, campo, v) => setRighe((rr) => rr.map((r, k) => (k === i ? { ...r, [campo]: v } : r)))
  const cambiaTipo = (i, tipo) => {
    const d = distanzaDaTipo(tipo)
    setRighe((rr) => rr.map((r, k) => (k === i ? { ...r, tipo_lavoro: tipo, distanza: d ?? r.distanza } : r)))
  }
  const cambiaSerie = (id, campo, v) =>
    setRighe(righe.map((r) => (r.serie?.id === id ? { ...r, serie: { ...r.serie, [campo]: v } } : r)))
  // Ripartenza di una ripetizione in un giro (posizione j = giro × per giro + k)
  const cambiaRipGiro = (i, j, v) => setRighe(righe.map((r, k) => {
    if (k !== i) return r
    const lista = Array.from({ length: Math.max(j + 1, r.ripartenze?.length || 0) }, (_, x) => r.ripartenze?.[x] ?? '')
    lista[j] = v
    return { ...r, ripartenze: lista }
  }))
  // Ripartenze che scalano a ogni giro: giro g = ripartenza del Giro 1 + passo × g, per ogni lavoro della serie che ne ha una
  const scalaSerie = (id, passo) => setRighe(righe.map((r) => {
    if (r.serie?.id !== id || !r.ripartenza) return r
    const giri = Math.max(1, Number(r.serie.giri) || 1)
    const perGiroLista = ripartenzeCheScalano(r.ripartenza, passo, giri)
    if (!perGiroLista.length) return r
    return { ...r, ripartenze: Array.from({ length: giri * ripGiro(r) }, (_, j) => perGiroLista[Math.floor(j / ripGiro(r))]) }
  }))
  // Cambia il numero di giri: le caselle si aggiungono in fondo e si tolgono dall'ultima
  const applicaGiri = (id, n) => setRighe(righe.map((r) => {
    if (r.serie?.id !== id) return r
    const ripartenze = Array.isArray(r.ripartenze) ? r.ripartenze.slice(0, ripGiro(r) * n) : r.ripartenze
    return { ...r, ripartenze, serie: { ...r.serie, giri: n } }
  }))
  const cambiaGiri = (id, n) => {
    const nella = righe.map((r, i) => ({ r, i })).filter(({ r }) => r.serie?.id === id)
    const prima = Math.max(1, Number(nella[0]?.r.serie.giri) || 1)
    if (n >= prima) return applicaGiri(id, n)
    // Giri che spariscono: hanno già tempi degli atleti o ripartenze cambiate?
    const abbinati = Object.values(abbinaTempi(righe, tempi))
    const atleti = abbinati.filter((lista) => nella.some(({ r, i }) =>
      (lista[i]?.passaggi || []).slice(ripGiro(r) * n).some(Boolean))).length
    const ripCambiate = nella.some(({ r }) => (r.ripartenze || []).slice(ripGiro(r) * n).some(Boolean))
    if (!atleti && !ripCambiate) return applicaGiri(id, n)
    const quali = prima - n === 1 ? `il giro ${prima}` : `i giri dal ${n + 1} al ${prima}`
    const dati = [
      atleti && `${atleti === 1 ? '1 atleta ha' : `${atleti} atleti hanno`} già inserito i tempi`,
      ripCambiate && 'ci sono ripartenze già scritte',
    ].filter(Boolean).join(' e ')
    setConferma({
      si: () => applicaGiri(id, n),
      no: () => setAnnulli((x) => x + 1),
      titolo: prima - n === 1 ? 'Togliere questo giro?' : 'Togliere questi giri?',
      testo: `Sei sicuro di voler togliere ${quali}? È già compilato: ${dati}. Togliendolo, quei dati non verranno più mostrati.`,
    })
  }
  // Un lavoro nuovo in fondo: si apre subito il pannello per compilarlo
  const aggiungiLavoro = () => {
    const nuova = nuovaRiga({ ripetizioni: '', distanza: '' }) // parte vuota: il coach scrive lui ripetizioni e metri
    setRighe([...righe, nuova])
    setAperto(nuova._id)
  }
  const aggiungiSerie = () => {
    const serie = { id: crypto.randomUUID(), giri: 3, recupero: '', minuti: '' }
    setRighe([...righe, nuovaRiga({ ripetizioni: 1, distanza: 200, serie }), nuovaRiga({ ripetizioni: 1, distanza: 100, serie })])
  }
  const aggiungiInSerie = (id) => {
    const ultima = righe.findLastIndex((r) => r.serie?.id === id)
    const copia = [...righe]
    const nuova = nuovaRiga({ ripetizioni: 1, distanza: righe[ultima].distanza, serie: righe[ultima].serie })
    copia.splice(ultima + 1, 0, nuova)
    setRighe(copia)
    setAperto(nuova._id)
  }
  // La serie torna righe normali, con le ripetizioni di tutti i giri (i metri non cambiano)
  const sciogli = (id) => setRighe(righe.map((r) => {
    if (r.serie?.id !== id) return r
    const { serie, ...resto } = r
    return { ...resto, ripetizioni: (Number(r.ripetizioni) || 1) * (Number(serie.giri) || 1) }
  }))
  // Toglie subito un lavoro; per qualche secondo compare "Annulla" per rimetterlo dov'era
  const togli = (i) => {
    setTolto({ riga: righe[i], i })
    setRighe(righe.filter((_, k) => k !== i))
  }
  const rimetti = () => {
    if (!tolto) return
    const copia = [...righe]
    copia.splice(Math.min(tolto.i, copia.length), 0, tolto.riga)
    setRighe(copia)
    setTolto(null)
  }
  useEffect(() => {
    if (!tolto) return
    const t = setTimeout(() => setTolto(null), 6000)
    return () => clearTimeout(t)
  }, [tolto])
  // Tutti i giorni, weekend compreso: le due settimane dopo la data scelta
  const prossimi = Array.from({ length: 14 }, (_, i) => addGiorni(giorno, i + 1))
  const toggleExtra = (d) => setExtra((e) => (e.includes(d) ? e.filter((x) => x !== d) : [...e, d]))

  // Righe come si salvano: nelle serie le ripetizioni diventano il totale di tutti i giri
  const righeSalvate = (lista) => lista.map((r) => {
    if (!r.serie) return r
    const giri = Math.max(1, Number(r.serie.giri) || 1)
    return { ...r, ripetizioni: (Number(r.ripetizioni) || 1) * giri, serie: { ...r.serie, giri } }
  })

  // confermato: il coach ha già detto sì a cancellare i tempi di un lavoro a cui ha cambiato lo stile
  async function salva(pubblica, confermato = false) {
    setErrore('')
    setOk('')
    if (vis === 'squadra' && !sceltaCompleta(quando)) return setErrore('Quando lo vedono atleti e genitori: scrivi giorno e ora, oppure scegli "Subito".')
    const storta = righe.findIndex((r) => !(Number(r.distanza) >= 25))
    if (storta >= 0) {
      setErrore(`Lavoro ${storta + 1}: scegli la distanza (da 25 metri in su).`)
      return
    }
    const ripTroppe = righe.findIndex((r) => { const n = Number(r.ripetizioni); return !(Number.isInteger(n) && n >= 1 && n <= 50) })
    if (ripTroppe >= 0) {
      setErrore(`Lavoro ${ripTroppe + 1}: le ripetizioni vanno da 1 a 50.`)
      return
    }
    // La ripartenza si salva (e si mostra) sempre nel formato standard, anche se non sei uscito dal campo
    const ordinate = righe.map((r) => ({
      ...r,
      ripartenza: normalizzaRipartenza(r.ripartenza),
      ...(Array.isArray(r.ripartenze) && {
        // in una serie ce n'è una per ogni ripetizione di ogni giro
        ripartenze: Array.from({ length: Math.min(50, Math.max(1, Number(r.ripetizioni) || 1)) * (r.serie ? Math.max(1, Number(r.serie.giri) || 1) : 1) },
          (_, k) => normalizzaRipartenza(r.ripartenze[k])),
      }),
      ...(r.serie && { serie: { ...r.serie, recupero: normalizzaRipartenza(r.serie.recupero) } }),
    }))
    const ripStorta = ordinate.findIndex((r) => !ripartenzaValida(r.ripartenza))
    if (ripStorta >= 0) {
      setErrore(`Lavoro ${ripStorta + 1}: scrivi la ripartenza come 1'30" (oppure 45" sotto il minuto), o lasciala vuota.`)
      return
    }
    for (let k = 0; k < ordinate.length; k++) {
      const j = (ordinate[k].ripartenze || []).findIndex((x) => !ripartenzaValida(x))
      if (j >= 0) {
        setErrore(`Lavoro ${k + 1}, ripetizione ${j + 1}: scrivi la ripartenza come 1'30" (oppure 45" sotto il minuto), o lasciala vuota.`)
        return
      }
    }
    const serieStorta = ordinate.findIndex((r) => r.serie && !ripartenzaValida(r.serie.recupero))
    if (serieStorta >= 0) {
      setErrore(`Lavoro ${serieStorta + 1}: scrivi il recupero tra i giri come 20" oppure 1'00", o lascialo vuoto.`)
      return
    }
    // Delle ripartenze personalizzate si tengono solo quelle scritte (i vuoti in fondo non servono)
    const soloScritte = (lista) => {
      const l = [...(lista || [])]
      while (l.length && !l[l.length - 1]) l.pop()
      return l.length ? l : null
    }
    const pulite = righeSalvate(ordinate).map((r) => ({
      tipo_lavoro: r.tipo_lavoro,
      distanza: Number(r.distanza),
      ripetizioni: Number(r.ripetizioni) || 1,
      stile: r.stile,
      note: r.note || '',
      minuti: !r.serie && Number(r.minuti) > 0 ? Number(r.minuti) : null,
      ripartenza: r.ripartenza || null,
      ripartenze: Number(r.ripetizioni) > 1 ? soloScritte(r.ripartenze) : null,
      // stile e nota di ogni ripetizione (non nelle serie a giri), tagliati al numero di ripetizioni attuale
      stili: perGiro(r) > 1 ? soloScritte((r.stili || []).slice(0, perGiro(r))) : null,
      note_rip: perGiro(r) > 1 ? soloScritte((r.note_rip || []).map((x) => (x || '').trim()).slice(0, perGiro(r))) : null,
      // vasche da cronometrare (non nelle serie a giri): solo i pezzi che esistono ancora dopo le modifiche
      tratti: trattiPuliti(r),
      ...(r.serie && {
        serie: {
          id: r.serie.id, giri: r.serie.giri, recupero: r.serie.recupero || null,
          minuti: Number(r.serie.minuti) > 0 ? Number(r.serie.minuti) : null,
        },
      }),
    }))
    // Stile cambiato in un lavoro che ha già dei tempi: quei tempi erano di un altro stile e non valgono più
    // (resterebbero nel lavoro, anche nei passaggi sbagliati). Si cancellano, dopo una conferma, e vanno riscritti.
    const prima = righeSalvate(iniziali)
    const dopo = righeSalvate(ordinate)
    const perRiga = Object.values(tempiPerRiga(prima, tempi))
    const daTogliere = []
    const atletiToccati = new Set()
    const lavoriToccati = []
    dopo.forEach((r, k) => {
      const i = prima.findIndex((x) => x._id === r._id)
      if (i < 0) return
      perRiga.forEach((lista) => {
        const via = tempiDaTogliere(prima[i], r, lista[i])
        if (!via.length) return
        daTogliere.push(...via)
        atletiToccati.add(via[0].atleta_id)
        if (!lavoriToccati.includes(k)) lavoriToccati.push(k)
      })
    })
    if (daTogliere.length && !confermato) {
      const nAtleti = atletiToccati.size === 1 ? '1 atleta ha' : `${atletiToccati.size} atleti hanno`
      const quali = lavoriToccati.map((k) => `${dopo[k].ripetizioni > 1 ? `${dopo[k].ripetizioni}×` : ''}${dopo[k].distanza} ${prima.find((x) => x._id === dopo[k]._id).stile}`).join(', ')
      return setConferma({
        titolo: 'Cambiare lo stile?',
        testo: `${nAtleti} già scritto i tempi di ${quali}. Con lo stile nuovo quei tempi non valgono più: verranno cancellati e andranno riscritti.`,
        bottone: 'Sì, cambia',
        si: () => salva(pubblica, true),
      })
    }
    const giorni = [giorno, ...extra]
    const dal = (data) => (vis === 'squadra' ? momentoDa(quando, data) : null)
    const { error } = await supabase.from('allenamenti_squadra').upsert(
      giorni.map((data) => ({
        squadra_id: squadra.id, coach_id: squadra.coach_id || user.id, data, // se entra l'admin il piano risulta del coach della squadra
        titolo: titolo.trim() || null, categorie, righe: pulite, visibilita: vis, pubblicato: pubblica, visibile_dal: dal(data),
      })),
      { onConflict: 'squadra_id,data' }
    )
    if (error) return setErrore('Non sono riuscito a salvare: ' + error.message)
    setIniziali(ordinate)
    if (daTogliere.length) {
      const { error: errTempi } = await supabase.from('allenamenti').delete().in('id', daTogliere.map((e) => e.id))
      if (errTempi) {
        caricaTempi()
        return setErrore('Allenamento salvato, ma non sono riuscito a cancellare i tempi dello stile vecchio: ' + errTempi.message)
      }
      caricaTempi()
    }
    setSalvatoDal(dal(giorno))
    const inAttesa = programmato({ pubblicato: pubblica, visibilita: vis, visibile_dal: dal(giorno) })
    const messaggio = !pubblica ? 'Bozza salvata.'
      : vis !== 'squadra' ? 'Salvato: lo vedi solo tu.'
        : inAttesa ? (giorni.length > 1 ? `Programmato su ${giorni.length} giorni.` : 'Allenamento programmato.')
          : giorni.length > 1 ? `Pubblicato alla squadra su ${giorni.length} giorni.` : 'Pubblicato alla squadra.'
    if (onChiudi) return onChiudi(messaggio)
    setStato(pubblica ? 'pubblicato' : 'bozza')
    setRighe(ordinate)
    setSalvato(fotografia(titolo, ordinate, vis, categorie, quando))
    setModifica(true)
    window.dispatchEvent(new Event('allenamenti-cambiati'))
    setExtra([])
    setOk(messaggio)
  }

  async function elimina() {
    if (!window.confirm('Eliminare l\'allenamento di questo giorno?')) return
    const { error } = await supabase.from('allenamenti_squadra').delete().eq('squadra_id', squadra.id).eq('data', giorno)
    if (error) return setErrore('Non sono riuscito a eliminare: ' + error.message)
    if (onChiudi) return onChiudi('Allenamento eliminato.')
    setTitolo('')
    setRighe([])
    setSalvato(fotografia('', [], vis, [], orarioFisso))
    setCategorie([])
    setQuando(orarioFisso)
    setSalvatoDal(null)
    setStato('nuovo')
    setModifica(true)
    setOk('Allenamento eliminato.')
  }

  const salvatoPiano = { squadra_id: squadra.id, data: giorno, pubblicato: stato === 'pubblicato', visibilita: vis, visibile_dal: salvatoDal }

  if (stato !== 'nuovo' && !modifica) {
    return (
      <>
        <div className="flex items-center justify-between mb-2 px-1">
          <p className="font-bold">Allenamento di {squadra.nome}</p>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-600">
            {statoPiano(salvatoPiano)}
          </span>
        </div>
        <AvvisoProgrammato piano={salvatoPiano} onMostrato={() => { carica(); setOk('Ora atleti e genitori lo vedono.') }} />
        <PianoCard piano={{ titolo: titolo || 'Allenamento', righe: righeSalvate(righe) }} />
        {ok && <p className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2 mb-3">{ok}</p>}
        <button onClick={() => setModifica(true)} className="w-full font-bold text-blue-600 bg-blue-50 rounded-2xl py-3 mb-3">Modifica</button>
        {stato === 'pubblicato' && (
          <div className="text-right">
            <Link to={`/risultati?data=${giorno}`} className="cliccabile inline-flex items-center min-h-[44px] px-2 text-sm font-semibold text-blue-600">Scrivi i tempi degli atleti →</Link>
          </div>
        )}
      </>
    )
  }

  // Il lavoro aperto nel pannello: posizione nella lista e frecce (dentro una serie si sposta nella serie)
  const iAperto = righe.findIndex((r) => r._id === aperto)
  const rAperto = righe[iAperto]
  let foglio = null
  if (rAperto) {
    const inSerie = !!rAperto.serie
    const bloccoIdx = blocchi.findIndex((b) => (b.serie ? b.righe.some((x) => x.indice === iAperto) : b.indice === iAperto))
    const nellaSerie = inSerie ? blocchi[bloccoIdx].righe : null
    const k = inSerie ? nellaSerie.findIndex((x) => x.indice === iAperto) : bloccoIdx
    foglio = (
      <FoglioLavoro key={aperto} r={rAperto} i={iAperto} n={k + 1} inSerie={inSerie} squadraId={squadra.id}
        cambia={cambia} cambiaTipo={cambiaTipo}
        onSu={() => (inSerie ? spostaInSerie(iAperto, -1) : sposta(chiavi[bloccoIdx], -1))}
        onGiu={() => (inSerie ? spostaInSerie(iAperto, 1) : sposta(chiavi[bloccoIdx], 1))}
        primo={k === 0} ultimo={inSerie ? k === nellaSerie.length - 1 : k === blocchi.length - 1}
        onTogli={inSerie && nellaSerie.length <= 1 ? null : () => { togli(iAperto); setAperto(null) }}
        onChiudi={() => setAperto(null)} />
    )
  }
  const dataTesto = new Date(giorno + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <>
      <div className="flex items-center justify-between gap-3 mb-3 px-1">
        <p className="min-w-0 text-[15px] font-semibold text-slate-600 first-letter:uppercase">
          {dataTesto}
          <span className="ml-2 align-middle text-xs font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-600">{programmato(salvatoPiano) ? 'Programmato' : STATO[stato]}</span>
        </p>
        <button onClick={esci} className="cliccabile shrink-0 min-h-[44px] px-4 rounded-full bg-white text-sm font-bold text-slate-600 shadow-card">Chiudi</button>
      </div>

      {puo('p_periodi') && <div className="bg-white rounded-3xl p-4 mb-3 shadow-card flex items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <p className="font-display text-lg font-extrabold text-abisso leading-tight">Settimana</p>
          <p className="text-xs text-slate-500">Carico, scarico o preparazione gara: si salva da solo</p>
        </div>
        <PeriodoSettimana squadraId={squadra.id} giorno={giorno} />
      </div>}
      <CategoriaGiorno scelte={categorie} onCambia={cambiaCategorie} />
      {/* la categoria si salva da sola: chi vuole solo cambiare quella torna indietro senza pubblicare */}
      <button type="button" onClick={tornaIndietro} className="cliccabile w-full min-h-[44px] mb-3 text-sm font-semibold text-slate-600 rounded-2xl">
        ← Torna al calendario (la categoria è già salvata)
      </button>

      <Reorder.Group as="div" axis="y" values={chiavi} onReorder={riordina}>
        <AnimatePresence initial={false}>
          {blocchi.map((b) => {
            const chiave = chiaveBlocco(b)
            return b.serie
              ? <SerieGiri key={chiave} chiave={chiave} serie={b.serie} righe={b.righe} annulli={annulli} cambiaSerie={cambiaSerie}
                  cambiaGiri={cambiaGiri} cambiaRipGiro={cambiaRipGiro} scalaSerie={scalaSerie} aggiungiInSerie={aggiungiInSerie} sciogli={sciogli} onApri={setAperto} onTogli={togli} />
              : <RigaLavoro key={chiave} chiave={chiave} r={b.riga} onApri={() => setAperto(b.riga._id)} onTogli={() => togli(b.indice)} />
          })}
        </AnimatePresence>
      </Reorder.Group>

      <IncollaAllenamento squadraId={squadra.id} onAggiungi={(nuove) => setRighe((rr) => [...rr, ...nuove.map((r) => nuovaRiga(r))])}>
        {(apri) => <AggiungiLavori incolla={puo('p_incolla') && (puo('p_voce') ? 'Incolla o detta' : 'Incolla il testo')} vuoto={righe.length === 0} onLavoro={aggiungiLavoro} onSerie={aggiungiSerie} onTesto={() => apri('testo')} onFoto={() => apri('foto')} />}
      </IncollaAllenamento>

      <div className="bg-white rounded-3xl p-4 mb-3 shadow-card">
        <div className="flex items-center justify-between gap-3">
          <p className="font-display text-2xl font-extrabold text-abisso">
            {(metriPiano(righeSalvate(righe)) / 1000).toFixed(1).replace('.', ',')}<span className="text-base"> km</span>
            {minutiPiano(righe) > 0 && <span className="text-base text-slate-500 font-semibold"> · {minutiPiano(righe)} min</span>}
          </p>
          <button onClick={() => setOpzioni(!opzioni)} aria-expanded={opzioni}
            className="cliccabile min-h-[44px] px-3 rounded-full text-sm font-bold text-blue-600 bg-schiuma">
            Opzioni {opzioni ? '▴' : '▾'}
          </button>
        </div>
        {righe.length > 0 && <div className="mt-2"><Difficolta righe={righeSalvate(righe)} /></div>}
        {vis === 'squadra' && <QuandoSiVede scelta={quando} onCambia={setQuando} giorno={giorno} copie={extra.length} fisso={orarioFisso} />}
        {!opzioni && (
          <p className="text-xs text-slate-500 mt-2">
            {vis === 'coach' ? 'Lo vedi solo tu' : 'Per tutta la squadra'}
            {extra.length > 0 && ` · copiato su altri ${extra.length} giorni`}
            {titolo.trim() && ` · ${titolo.trim()}`}
          </p>
        )}
        {opzioni && (
          <div className="mt-3 border-t border-slate-100 pt-3">
            <label className="block text-sm font-bold mb-1"><ConEmoji>Titolo (facoltativo)</ConEmoji></label>
            <input value={titolo} onChange={(e) => setTitolo(e.target.value)} placeholder="Es. Resistenza aerobica" className={CAMPO + ' mb-4'} />
            <p className="text-sm font-bold mb-2">Chi lo vede</p>
            <div className="grid grid-cols-2 gap-2 mb-4">
              {[['coach', 'Solo coach'], ['squadra', 'Tutta la squadra']].map(([k, n]) => (
                <button key={k} onClick={() => setVis(k)}
                  className={`min-h-[44px] rounded-xl text-sm font-semibold ${vis === k ? 'bg-blue-600 text-white' : 'bg-gray-100 text-slate-600'}`}>{n}</button>
              ))}
            </div>
            <p className="text-sm font-bold mb-2">Copia anche su altri giorni</p>
            <div className="flex flex-wrap gap-2">
              {prossimi.map((d) => (
                <button key={d} onClick={() => toggleExtra(d)}
                  className={`min-h-[36px] text-xs font-semibold rounded-full px-3 ${extra.includes(d) ? 'bg-blue-600 text-white' : 'bg-gray-100 text-slate-600'}`}>
                  {GG[new Date(d + 'T12:00:00').getDay()]} {Number(d.slice(8))}
                </button>
              ))}
            </div>
            {extra.length > 0 && <p className="text-xs text-amber-700 mt-2">Se in quei giorni c'è già un allenamento, verrà sostituito.</p>}
          </div>
        )}
      </div>

      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-lg px-3 py-2 mb-3">{errore}</p>}
      {ok && <p className="text-sm text-green-700 bg-green-50 rounded-lg px-3 py-2 mb-3">{ok}</p>}

      {puo('c_pubblica') ? (
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <button onClick={() => salva(false)} className="font-bold text-blue-600 bg-schiuma rounded-2xl min-h-[56px]">Bozza</button>
          <button onClick={() => salva(true)} className="font-display text-lg font-extrabold text-white bg-blue-600 rounded-2xl min-h-[56px]">
            {vis !== 'squadra' ? 'Salva' : new Date(momentoDa(quando, giorno) || 0) > new Date() ? 'Programma' : 'Pubblica'}
          </button>
        </div>
      ) : (
        <p className="text-sm text-amber-800 bg-amber-50 rounded-2xl px-4 py-3">La pubblicazione degli allenamenti è bloccata dall'amministratore per questa squadra.</p>
      )}
      {stato !== 'nuovo' && (
        <button onClick={elimina} className="w-full min-h-[44px] text-sm text-red-500 mt-3">Elimina l'allenamento di questo giorno</button>
      )}
      <AnimatePresence>{foglio}</AnimatePresence>
      <AnimatePresence>
        {tolto && (
          <motion.div role="status" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
            className="fixed inset-x-4 mx-auto bottom-[calc(92px+env(safe-area-inset-bottom))] lg:bottom-8 z-40 max-w-sm bg-abisso text-white rounded-2xl pl-4 pr-2 py-2 flex items-center justify-between gap-3 shadow-flottante">
            <span className="text-sm font-semibold truncate">Tolto: {Number(tolto.riga.ripetizioni) > 1 ? `${tolto.riga.ripetizioni} × ` : ''}{tolto.riga.distanza} {tolto.riga.stile}</span>
            <button onClick={rimetti} className="shrink-0 min-h-[44px] px-4 rounded-xl font-bold text-blue-200 hover:bg-white/10">Annulla</button>
          </motion.div>
        )}
      </AnimatePresence>
      {conferma && (
        <Conferma titolo={conferma.titolo} testo={conferma.testo}
bottone={conferma.bottone}
          si={() => { setConferma(null); conferma.si() }}
          no={() => { setConferma(null); conferma.no?.() }} />
      )}
    </>
  )
}
