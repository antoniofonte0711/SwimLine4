import { useMemo, useState } from 'react'
import { useRegole } from '../lib/regole'
import { useFotoFoglio } from '../lib/useFotoFoglio'
import { correggiPeriodi } from '../lib/letturaFoto/correggiPeriodi'
import { GIORNI, dateInsolite, inContrasto, leggiPeriodi, unisciPeriodi } from '../lib/leggiPeriodi'
import { PERIODI, salvaPeriodi, settimanaDi, usePeriodiSquadra } from '../lib/periodi'
import { coloreLavoro, dataLocale } from '../lib/lavori'
import { lavoriDaScegliere } from '../lib/tipiLavoro'
import { segnaCategorie } from '../lib/categorieGiorni'
import { useAuth } from '../context/AuthContext'
import FotoFoglio from './FotoFoglio'

const giorno = (d, opzioni) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', opzioni)
const breve = { day: 'numeric', month: 'short' }
const quando = (p) => `${giorno(p.da, p.da.slice(0, 4) === p.a.slice(0, 4) ? breve : { ...breve, year: 'numeric' })} – ${giorno(p.a, { ...breve, year: 'numeric' })}`
const MESI = ['Settembre', 'Ottobre', 'Novembre', 'Dicembre', 'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto']
const nomeGiorno = (d) => GIORNI[(new Date(d + 'T12:00:00').getDay() + 6) % 7]
const chiave = (p) => `${p.da} ${p.a} ${p.tipo}`

// Calendario, solo coach: fotografa il programma della stagione e segna da solo carico, scarico e preparazione gara.
// Se il programma è una griglia, segna anche i lavori dei giorni (C1, B1, A2).
// Niente si segna finché il coach non conferma; un tocco sulla sigla cambia un periodo, un secondo tocco lo lascia fuori.
export default function FotoPeriodi({ squadra, onSegnati }) {
  const squadraId = squadra.id
  const { user } = useAuth()
  const { puo } = useRegole()
  const periodi = usePeriodiSquadra(squadraId)
  const [aperto, setAperto] = useState(false)
  const [testo, setTesto] = useState('')
  const [prima, setPrima] = useState('') // un giorno della settimana 1, se il foglio le numera
  const [scelte, setScelte] = useState({}) // correzioni del coach: chiave del periodo -> sigla, o null = non segnarlo
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')
  const [fatto, setFatto] = useState(null) // { testo, comEra, annulla } dopo la conferma
  const sigle = lavoriDaScegliere({ coach: true })
  const { foto, leggendo, leggi, togli, contate, restano, finite, segnaUsata } = useFotoFoglio({ squadraId, attiva: aperto, correggi: (righe) => correggiPeriodi(righe, { oggi: dataLocale(), sigle }), onTesto: setTesto, griglia: true })
  const elencoSigle = sigle.join('|')
  const { trovati, giorni, nonCapite, servePrima, serveMese } = useMemo(
    () => leggiPeriodi(testo, { oggi: dataLocale(), primaSettimana: prima, sigle: elencoSigle.split('|') }), [testo, prima, elencoSigle])

  if (!puo('p_periodi')) return null

  const lista = trovati.map((p) => ({ ...p, tipo: chiave(p) in scelte ? scelte[chiave(p)] : p.tipo, id: chiave(p) }))
  const buoni = lista.filter((p) => p.tipo)
  const lavori = puo('c_pubblica') ? giorni : []
  const settimane = Object.entries(lavori.reduce((m, g) => { (m[settimanaDi(g.data).da] ||= []).push(g); return m }, {}))
  const quanti = [buoni.length && (buoni.length === 1 ? '1 periodo' : `${buoni.length} periodi`), lavori.length && (lavori.length === 1 ? '1 giorno' : `${lavori.length} giorni`)].filter(Boolean).join(' e ')
  const contrasto = inContrasto(buoni).length > 0
  const cambia = buoni.some((n) => periodi.some((v) => v.tipo !== n.tipo && v.da <= n.a && n.da <= v.a))
  const dubbie = (foto?.dubbi || []).filter((d) => testo.split('\n').includes(d.scritto))

  const chiudi = () => { togli(); setTesto(''); setPrima(''); setScelte({}); setErrore(''); setAperto(false) }
  const nuovaFoto = (f) => { setScelte({}); setErrore(''); leggi(f) }

  async function conferma() {
    setInvio(true)
    setErrore('')
    const e = await salvaPeriodi(squadraId, unisciPeriodi(periodi, buoni.map(({ da, a, tipo }) => ({ da, a, tipo }))))
    const r = e ? { errore: e } : await segnaCategorie({ squadra, coachId: user.id, giorni: lavori })
    if (!r.errore) await segnaUsata()
    else if (!e) await salvaPeriodi(squadraId, periodi) // o tutto o niente
    setInvio(false)
    if (r.errore) return setErrore(r.errore)
    setFatto({ testo: quanti, comEra: periodi, annulla: r.annulla })
    // la fine e non l'inizio: la settimana 30 nov - 6 dic è del foglio di dicembre
    onSegnati([...buoni.map((p) => p.a), ...lavori.map((g) => g.data)].sort()[0])
    chiudi()
  }

  async function annulla() {
    setInvio(true)
    const e = await salvaPeriodi(squadraId, fatto.comEra) || await fatto.annulla()
    setInvio(false)
    if (e) return setErrore(e)
    setFatto(null)
  }

  return (
    <section aria-label="Carico e scarico dalla foto" className="bg-white rounded-3xl p-5 mb-3 shadow-card">
      <div className="flex items-start justify-between gap-3 mb-1">
        <div className="min-w-0">
          <h2 className="font-bold">Carico e scarico dalla foto</h2>
          <p className="text-xs text-slate-500">Fotografa il tuo programma: i periodi si segnano da soli</p>
        </div>
        {!aperto && (
          <button type="button" onClick={() => { setFatto(null); setErrore(''); setAperto(true) }}
            className="cliccabile shrink-0 min-h-[44px] text-sm font-bold px-4 rounded-full bg-blue-50 text-blue-600">Foto</button>
        )}
      </div>

      {fatto && (
        <div role="status" className="mt-2 flex items-center justify-between gap-2 text-sm font-semibold text-green-700 bg-green-50 rounded-2xl pl-3 pr-1">
          <span className="py-2">Segnati {fatto.testo} nel calendario.</span>
          <button type="button" disabled={invio} onClick={annulla} className="cliccabile min-h-[44px] px-3 font-bold text-blue-600 disabled:opacity-50">Annulla</button>
        </div>
      )}

      {aperto && (
        <>
          <div className="mt-2">
            <FotoFoglio foto={foto} leggendo={leggendo} onFoto={nuovaFoto} contate={contate} restano={restano} finite={finite} alt="Il programma fotografato">
              <p className="rounded-2xl bg-schiuma px-3 py-3 text-[13px] text-slate-600">
                Su ogni riga le date e il periodo, per esempio <b className="text-abisso">14/12 - 20/12 carico</b> oppure <b className="text-abisso">Gennaio: scarico</b>.
                Vanno bene anche le sigle C, S e PG, e la griglia del mese con i lavori nei giorni (C1, B1, A2).
              </p>
            </FotoFoglio>
          </div>

          {foto && !leggendo && (
            <>
              <label htmlFor="testo-periodi" className="block text-xs text-slate-500 mt-3 mb-2">Controlla con la foto e correggi qui.</label>
              <textarea id="testo-periodi" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder={'14/12 - 20/12 carico\n21/12 - 27/12 scarico'}
                rows={Math.min(14, Math.max(4, testo.split('\n').length + 1))} maxLength={4000} autoCapitalize="off" autoCorrect="off" spellCheck={false}
                className="w-full border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-base text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white" />
              {dubbie.length > 0 && (
                <p className="mt-2 rounded-2xl bg-amber-100 text-amber-900 px-3 py-2 text-[13px] break-words"><b>Guarda bene:</b> {dubbie.map((d) => d.scritto).join(' · ')}</p>
              )}
              {serveMese && (
                <label className="flex items-center gap-2 mt-2 text-[13px] font-semibold text-slate-600">
                  <span className="flex-1">Di che mese è?</span>
                  <select value="" onChange={(e) => setTesto(`${e.target.value}\n${testo}`)}
                    className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-base font-semibold text-abisso">
                    <option value="" disabled>Scegli</option>
                    {MESI.map((m) => <option key={m}>{m}</option>)}
                  </select>
                </label>
              )}
              {(servePrima || prima) && (
                <label className="flex items-center gap-2 mt-2 text-[13px] font-semibold text-slate-600">
                  <span className="flex-1">Quando comincia la settimana 1?</span>
                  <input type="date" value={prima} onChange={(e) => setPrima(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-base font-semibold text-abisso" />
                </label>
              )}
              <div aria-live="polite">
                {lista.length > 0 && (
                  <ul className="mt-2">
                    {lista.map((p, i) => (
                      <li key={i} className="flex items-center justify-between gap-2 py-1.5 border-b border-linea last:border-0">
                        <span className={`text-sm font-semibold ${p.tipo ? 'text-abisso' : 'text-slate-400 line-through'}`}>{quando(p)}
                          {p.tipo && dateInsolite(p) && <span className="block text-xs text-amber-800">Controlla le date</span>}
                        </span>
                        <span className="inline-flex gap-1 shrink-0" role="group" aria-label={`Periodo ${quando(p)}`}>
                          {Object.values(PERIODI).map(({ sigla, nome, colore }) => (
                            <button key={sigla} type="button" aria-pressed={p.tipo === sigla} aria-label={nome} title={nome}
                              onClick={() => setScelte((s) => ({ ...s, [p.id]: p.tipo === sigla ? null : sigla }))}
                              className={`min-h-[44px] min-w-[44px] rounded-xl text-xs font-extrabold transition active:scale-95 ${p.tipo === sigla ? `${colore} ring-2 ring-blue-500` : 'bg-gray-100 text-slate-500'}`}>{sigla}</button>
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {lista.length > 0 && <p className="text-xs text-slate-500 mt-1">{Object.values(PERIODI).map((x) => `${x.sigla} = ${x.nome.toLowerCase()}`).join(' · ')}</p>}
                {settimane.length > 0 && (
                  <ul aria-label="Lavori dei giorni" className="mt-3">
                    {settimane.map(([lun, gg]) => (
                      <li key={lun} className="py-1.5 border-b border-linea last:border-0">
                        <span className="text-xs font-semibold text-slate-500">Settimana del {giorno(lun, breve)}</span>
                        <span className="flex flex-wrap gap-x-3 gap-y-1.5 mt-1">
                          {gg.map((g) => (
                            <span key={g.data} className="inline-flex items-center gap-1 text-[13px] font-semibold text-slate-600">
                              {nomeGiorno(g.data)} {Number(g.data.slice(8))}
                              {g.categorie.map((c) => <span key={c} className={`rounded-md px-2 py-0.5 text-[11px] font-extrabold ${coloreLavoro(c)}`}>{c}</span>)}
                            </span>
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {lavori.length > 0 && <p className="text-xs text-slate-500 mt-1">I giorni nuovi restano in bozza: gli atleti non li vedono.</p>}
                {nonCapite.length > 0 && (
                  <div className="mt-2 rounded-2xl bg-amber-100 text-amber-900 px-3 py-2 text-[13px]">
                    <p className="font-bold">Non ho capito, quindi resta fuori:</p>
                    {nonCapite.map((t, i) => <p key={i} className="break-words">{t}</p>)}
                  </div>
                )}
                {contrasto && <p className="mt-2 text-[13px] font-semibold text-amber-900">Alcune date hanno due periodi diversi: tocca la sigla accesa per lasciarne fuori uno.</p>}
                {cambia && <p className="mt-2 text-[13px] font-semibold text-slate-600">Dove avevi già segnato altro, vale il foglio.</p>}
              </div>
            </>
          )}
          <div className="flex gap-2 mt-3">
            <button type="button" onClick={chiudi} className="cliccabile min-h-[48px] px-4 rounded-2xl font-bold text-slate-600 bg-bordo">Annulla</button>
            {foto && (
              <button type="button" disabled={!quanti || leggendo || invio || contrasto} onClick={conferma}
                className="cliccabile flex-1 min-h-[48px] rounded-2xl font-bold text-white bg-blue-600 disabled:opacity-40">
                {quanti ? `Segna ${quanti}` : 'Segna'}
              </button>
            )}
          </div>
        </>
      )}
      {errore && <p role="alert" className="mt-2 text-sm text-red-600 font-semibold">{errore}</p>}
    </section>
  )
}
