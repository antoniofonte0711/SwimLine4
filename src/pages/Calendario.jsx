import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase } from '../lib/supabaseClient'
import { unisciGare } from '../lib/gareCompagni'
import { useRegole } from '../lib/regole'
import { useAuth } from '../context/AuthContext'
import AppShell from '../components/AppShell'
import PianoCard from '../components/PianoCard'
import { coloreLavoro, dataLocale, formattaGiorno } from '../lib/lavori'
import { metriPiano } from '../lib/pianoSquadra'
import { useMiaSquadra } from '../lib/pianoSquadra'
import SceltaFiglio, { useAtletaVisto } from '../components/SceltaFiglio'
import GiorniAllenamento from '../components/GiorniAllenamento'
import { useGiorniSquadra } from '../lib/giorni'
import { AvvisoProgrammato } from '../components/Programmazione'
import OrarioFisso from '../components/OrarioFisso'
import { useGiorniInseriti } from '../lib/inseriti'
import PeriodiCoach from '../components/PeriodiCoach'
import { PERIODI, periodoDi, usePeriodiSquadra } from '../lib/periodi'

const MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre']
const INTEST = [['L', 1], ['M', 2], ['M', 3], ['G', 4], ['V', 5], ['S', 6], ['D', 0]]
const COLORE_INTEST = { si: 'text-blue-600 font-bold', avolte: 'text-sky-500 font-semibold', no: 'text-slate-400' }
const PRES = { presente: 'bg-green-500', assente: 'bg-red-500', non_penale: 'bg-amber-400' }

// Cosa scrivere sotto il periodo, per un giorno: categorie (o "Allenamento" con i km), poi le gare
function vociGiorno(x, senzaPiani) {
  if (!x) return []
  const v = []
  const bozza = x.piano && !x.piano.pubblicato ? ' border border-dashed border-slate-400' : ''
  if (x.piano && !senzaPiani) {
    const cat = Array.isArray(x.piano.categorie) ? x.piano.categorie : []
    if (cat.length) cat.forEach((c) => v.push({ testo: c, classe: coloreLavoro(c) + bozza }))
    if (x.piano.righe?.length) {
      const km = (metriPiano(x.piano.righe) / 1000).toFixed(1).replace('.', ',')
      v.push({ testo: cat.length ? `${km} km` : `Allenam. ${km} km`, classe: 'bg-slate-100 text-slate-700' + bozza })
    }
  }
  x.gare.slice(0, 1).forEach((g) => v.push({ testo: `🏆 ${g.nome_gara || 'Gara'}`, classe: 'bg-amber-100 text-amber-800' }))
  return v
}

// Calendario: allenamenti e gare del mese. Il coach vede anche quanti atleti c'erano (es. 12/15).
export default function Calendario() {
  const { isCoach, adminReale } = useAuth()
  const visto = useAtletaVisto() // il genitore vede presenze e lavori del figlio scelto
  const atletaId = visto.atletaId
  // il programma del coach: all'atleta si può spegnere, al genitore va acceso
  const { vede } = useRegole()
  const senzaPiani = !isCoach && !vede('allenamento')
  const { squadra } = useMiaSquadra()
  const giorniSquadra = useGiorniSquadra(squadra?.id)
  const periodi = usePeriodiSquadra(squadra?.id)
  const oggi = dataLocale()
  const base = new Date()
  const [anno, setAnno] = useState(base.getFullYear())
  const [mese, setMese] = useState(base.getMonth())
  const [scelto, setScelto] = useState(oggi)
  const [piani, setPiani] = useState([])
  const [gare, setGare] = useState([])
  const [presenze, setPresenze] = useState([])
  const [nAtleti, setNAtleti] = useState(0)
  const [miei, setMiei] = useState([]) // lavori fatti dall'atleta nel giorno scelto
  const [giro, setGiro] = useState(0)  // si rilegge dopo aver cambiato l'orario di pubblicazione

  const da = dataLocale(new Date(anno, mese, 1, 12))
  const a = dataLocale(new Date(anno, mese + 1, 0, 12))

  useEffect(() => {
    let attivo = true
    async function carica() {
      const gareDi = (tabella) => supabase.from(tabella).select('id, atleta_id, nome_gara, data_gara, distanza, stile').gte('data_gara', da).lte('data_gara', a)
      const [{ data: g }, { data: gc }, pianiRes] = await Promise.all([
        gareDi('gare'),
        isCoach ? { data: [] } : gareDi('gare_compagni'),
        squadra && !senzaPiani
          ? supabase.from('allenamenti_squadra').select('*').eq('squadra_id', squadra.id).gte('data', da).lte('data', a)
          : Promise.resolve({ data: [] }),
      ])
      let pr = []
      let n = 0
      if (isCoach && squadra) {
        const { data: at } = await supabase.from('profiles').select('id').in('role', ['atleta', 'admin']).eq('squadra_id', squadra.id)
        const ids = (at || []).map((x) => x.id)
        n = ids.length
        if (ids.length) {
          const r = await supabase.from('presenze').select('atleta_id, data, stato').in('atleta_id', ids).gte('data', da).lte('data', a)
          pr = r.data || []
        }
      } else if (atletaId) {
        const r = await supabase.from('presenze').select('atleta_id, data, stato').eq('atleta_id', atletaId).gte('data', da).lte('data', a)
        pr = r.data || []
      }
      if (!attivo) return
      setGare(unisciGare(g, gc))
      setPiani(pianiRes.data || [])
      setPresenze(pr)
      setNAtleti(n)
    }
    carica()
    return () => { attivo = false }
  }, [da, a, squadra?.id, isCoach, atletaId, giro, senzaPiani]) // eslint-disable-line react-hooks/exhaustive-deps

  // Lavori che l'atleta ha registrato nel giorno scelto
  useEffect(() => {
    if (isCoach || !atletaId || visto.genitore) return setMiei([])
    let attivo = true
    supabase.from('allenamenti').select('*').eq('atleta_id', atletaId).eq('data_allenamento', scelto).order('created_at')
      .then(({ data }) => { if (attivo) setMiei(data || []) })
    return () => { attivo = false }
  }, [scelto, isCoach, atletaId])

  const perGiorno = useMemo(() => {
    const m = {}
    const dentro = (d) => (m[d] ||= { piano: null, gare: [], presenti: 0, stato: null })
    piani.forEach((p) => { dentro(p.data).piano = p })
    gare.forEach((g) => { dentro(g.data_gara).gare.push(g) })
    presenze.forEach((p) => {
      const x = dentro(p.data)
      if (p.stato === 'presente') x.presenti += 1
      if (!isCoach) x.stato = p.stato
    })
    return m
  }, [piani, gare, presenze, isCoach])

  const vaiMese = (n) => {
    const d = new Date(anno, mese + n, 1)
    setAnno(d.getFullYear())
    setMese(d.getMonth())
  }
  const vuote = (new Date(anno, mese, 1).getDay() + 6) % 7
  const giorniMese = new Date(anno, mese + 1, 0).getDate()
  const celle = [...Array(vuote).fill(null), ...Array.from({ length: giorniMese }, (_, i) => i + 1)]
  const iso = (g) => dataLocale(new Date(anno, mese, g, 12))

  const info = perGiorno[scelto] || { piano: null, gare: [], presenti: 0 }
  // l'admin non vede gli allenamenti nascosti della sua squadra: sa solo se il coach lo ha già inserito
  const inseritoNascosto = useGiorniInseriti(squadra?.id, scelto, scelto, adminReale && !info.piano).includes(scelto)
  const gareGiorno = Object.values(info.gare.reduce((acc, g) => {
    const k = g.nome_gara || 'Gara'
    ;(acc[k] ||= { nome: k, atleti: new Set() }).atleti.add(g.atleta_id)
    return acc
  }, {}))

  return (
    <AppShell titolo="Calendario" attiva={isCoach ? 'calendario' : 'funzioni'} indietro={isCoach ? undefined : '/funzioni'}>
      <SceltaFiglio visto={visto} cosa="le sue presenze" />
      <div className="bg-white rounded-3xl p-4 mb-3 shadow-card">
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => vaiMese(-1)} aria-label="Mese precedente" className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 text-xl font-bold active:scale-90 transition">‹</button>
          <AnimatePresence mode="wait" initial={false}>
            <motion.p key={`${anno}-${mese}`} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.15 }}
              className="font-bold">{MESI[mese]} {anno}</motion.p>
          </AnimatePresence>
          <button onClick={() => vaiMese(1)} aria-label="Mese successivo" className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 text-xl font-bold active:scale-90 transition">›</button>
        </div>

        <div className="grid grid-cols-7 text-center text-[11px] sm:text-xs text-slate-500 mb-1">
          {/* blu = giorno di allenamento fisso, azzurro = a volte, grigio = riposo */}
          {INTEST.map(([l, n]) => <span key={n} className={squadra && !senzaPiani ? COLORE_INTEST[giorniSquadra[n] || 'no'] : ''}>{l}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {celle.map((g, i) => {
            if (!g) return <span key={i} />
            const d = iso(g)
            const x = perGiorno[d]
            const sel = d === scelto
            const per = periodoDi(periodi, d)
            const voci = vociGiorno(x, senzaPiani)
            return (
              <button key={d} onClick={() => setScelto(d)} aria-pressed={sel}
                aria-label={`${g} ${MESI[mese]}${per ? `, ${PERIODI[per].nome}` : ''}${x?.piano ? ', con allenamento' : ''}${x?.gare.length ? ', con gara' : ''}`}
                className={`flex flex-col items-stretch gap-1 rounded-xl p-1 sm:p-1.5 text-left min-h-[78px] sm:min-h-[108px] lg:min-h-[124px] border transition active:scale-[0.97] ${
                  sel ? 'border-blue-600 bg-blue-50 shadow-md shadow-blue-100' : 'border-slate-100 bg-white hover:bg-slate-50'}`}>
                <span className="flex items-center justify-between gap-1">
                  <span className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs sm:text-sm font-bold ${d === oggi ? 'bg-blue-600 text-white' : 'text-slate-700'}`}>{g}</span>
                  {isCoach && nAtleti > 0 && x?.presenti > 0 && (
                    <span className="text-[9px] sm:text-[10px] font-bold text-blue-600">{x.presenti}/{nAtleti}</span>
                  )}
                  {!isCoach && x?.stato && <span className={`w-2 h-2 rounded-full ${PRES[x.stato]}`} />}
                </span>
                {/* sopra: il periodo, come promemoria; sotto: il lavoro del giorno */}
                {per
                  ? <span className={`block rounded-md px-1 py-0.5 text-[10px] sm:text-[11px] leading-tight font-extrabold truncate ${PERIODI[per].colore}`}>
                      <span className="sm:hidden">{per}</span><span className="hidden sm:inline">{PERIODI[per].nome}</span>
                    </span>
                  : <span className="block h-[18px]" aria-hidden="true" />}
                {voci.slice(0, 3).map((v, k) => (
                  <span key={k} className={`block rounded-md px-1 py-0.5 text-[9px] sm:text-[11px] leading-tight font-bold truncate ${v.classe} ${k > 1 ? 'hidden sm:block' : k > 0 ? 'hidden min-[380px]:block' : ''}`}>{v.testo}</span>
                ))}
                {voci.length > 2 && <span className="text-[9px] font-bold text-slate-400 px-1 sm:hidden">+{voci.length - 2}</span>}
              </button>
            )
          })}
        </div>
        {periodi.length > 0 && (
          <p className="text-xs text-slate-500 mt-3">{Object.values(PERIODI).map((x) => `${x.sigla} = ${x.nome.toLowerCase()}`).join(' · ')}</p>
        )}
        {isCoach ? (
          <p className="text-xs text-slate-500 mt-3">In alto il periodo, sotto il lavoro del giorno · 12/15 = presenti su atleti · 🏆 gara · tratteggiato = bozza</p>
        ) : (
          <ul className="text-xs text-slate-500 mt-3 flex flex-wrap gap-x-3 gap-y-1.5" aria-label="Legenda">
            {!senzaPiani && <li className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500" />allenamento</li>}
            <li className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-green-500" />presente</li>
            <li className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-red-500" />assente</li>
            <li className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-400" />assenza giustificata</li>
            <li className="flex items-center gap-1.5"><span>🏆</span>gara</li>
          </ul>
        )}
      </div>

      {isCoach && squadra && <PeriodiCoach squadra={squadra} giorno={scelto} />}
      {isCoach && squadra && <GiorniAllenamento squadra={squadra} giorni={giorniSquadra} />}
      {isCoach && squadra && <OrarioFisso squadra={squadra} onApplicato={() => setGiro((g) => g + 1)} />}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={scelto} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          <p className="text-sm font-semibold text-slate-500 capitalize mb-2 px-1">{scelto === oggi ? 'Oggi · ' : ''}{formattaGiorno(scelto)}</p>

          {/* il genitore ha sempre la presenza del figlio, sopra il programma se può vederlo */}
          {(senzaPiani || visto.genitore) && info.stato && (
            <p className="text-sm font-semibold bg-white rounded-3xl p-5 text-center shadow-card mb-3">
              {{ presente: 'Presente', assente: 'Assente', non_penale: 'Assenza giustificata' }[info.stato] || info.stato}
            </p>
          )}

          {senzaPiani ? null : info.piano && !info.piano.righe?.length
            ? (
              <div className="bg-white rounded-3xl p-5 text-center shadow-card mb-3">
                {isCoach && !info.piano.pubblicato && <p className="text-xs font-bold text-amber-700 mb-1">Bozza, non ancora pubblicata</p>}
                <p className="text-sm text-slate-500 mb-2">Giorno segnato nel calendario, senza allenamento scritto.</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {(info.piano.categorie || []).map((s) => <span key={s} className={`text-xs font-bold px-3 py-1.5 rounded-full ${coloreLavoro(s)}`}>{s}</span>)}
                </div>
              </div>
            )
            : info.piano
            ? <>
                {isCoach && !info.piano.pubblicato && <p className="text-xs font-bold text-amber-700 mb-1 px-1">Bozza, non ancora pubblicata</p>}
                {isCoach && <AvvisoProgrammato piano={info.piano} />}
                <PianoCard piano={info.piano} />
              </>
            : <p className="text-sm text-slate-500 bg-white rounded-3xl p-5 text-center shadow-card mb-3">
                {inseritoNascosto ? "Il coach ha già inserito l'allenamento: lo vedrai quando lo pubblica." : 'Nessun allenamento in questo giorno.'}
              </p>}

          {isCoach && (
            <div className="flex gap-2 mb-3">
              <Link to={`/allenamenti?data=${scelto}`} className="flex-1 text-center text-sm font-bold text-blue-600 bg-blue-50 rounded-2xl py-3">{info.piano ? 'Apri allenamento' : 'Crea allenamento'}</Link>
              {info.piano && <Link to={`/risultati?data=${scelto}`} className="flex-1 text-center text-sm font-bold text-white bg-blue-600 rounded-2xl py-3">Risultati</Link>}
            </div>
          )}

          {!isCoach && miei.length > 0 && (
            <div className="bg-white rounded-3xl p-5 shadow-card mb-3">
              <p className="font-bold mb-1">{visto.genitore ? `I lavori di ${visto.figlio?.nome || 'tuo figlio'}` : 'I tuoi lavori'}</p>
              {miei.map((r, i) => (
                <div key={r.id} className={`py-2 ${i ? 'border-t border-gray-100' : ''}`}>
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${coloreLavoro(r.tipo_lavoro)}`}>{r.tipo_lavoro}</span>
                  <span className="text-sm text-slate-600 ml-2">{r.ripetizioni ? `${r.ripetizioni}×` : ''}{r.distanza} m {r.stile || ''}</span>
                  {r.passaggi?.length > 0 && <p className="text-xs text-slate-500 mt-1">{r.passaggi.map((p) => p || '–').join(' · ')}</p>}
                </div>
              ))}
            </div>
          )}

          {gareGiorno.length > 0 && (
            <div className="bg-white rounded-3xl p-5 shadow-card mb-3">
              <p className="font-bold mb-1">🏆 Gare</p>
              {gareGiorno.map((g, i) => (
                <p key={g.nome} className={`text-sm py-2 ${i ? 'border-t border-gray-100' : ''}`}>
                  {g.nome} <span className="text-slate-500">· {g.atleti.size} {g.atleti.size === 1 ? 'atleta' : 'atleti'}</span>
                </p>
              ))}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </AppShell>
  )
}
