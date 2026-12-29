import { useEffect, useMemo, useState } from 'react'
import { blocchiDa, scriviTempiAtleta, titoloBlocco } from '../lib/cronometro'
import { erroreDiRete } from '../lib/codaOffline'
import { dataLocale, STILI } from '../lib/lavori'
import { componiTempi, correggiFoglioTempi, leggiFoglioTempi, leggiNota, tempiDaSalvare } from '../lib/leggiTempi'
import { abbinaTempiAtleta, aScelta, conProprioStile, letturaRiga } from '../lib/pianoSquadra'
import { supabase } from '../lib/supabaseClient'
import { useFotoFoglio } from '../lib/useFotoFoglio'
import FotoFoglio from './FotoFoglio'
import Icona from './Icona'

const ESEMPIO = `8x100 sl
Rossi 1'05 1'06 1'04
Bianchi 1'10 1'11 - 1'12

4x50 dorso
Rossi 36.4 37.1`
const CAMPO = 'w-full min-h-[46px] border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white'
const righeDi = (b) => (b.serie ? b.righe.map((x) => x.riga) : [b.riga])

// Coach: i risultati di tutto l'allenamento in una volta, dalla foto del foglio (anche più foto) o scritti.
// Stesso principio dell'allenamento: legge, fa vedere cosa ha capito, e non salva niente finché non lo dice lui.
export default function ScriviTempiSquadra({ squadraId, piano, atleti, giorno, soloPresenti, onAperto, onSalvati }) {
  const [modo, setModo] = useState(null) // null | 'foto' | 'testo'
  const [testo, setTesto] = useState('')
  const [nota, setNota] = useState('') // com'è scritto il foglio, a parole del coach
  const blocchi = useMemo(() => blocchiDa(piano), [piano])
  const [lavoro, setLavoro] = useState(blocchi.length === 1 ? 0 : null)
  const [scelte, setScelte] = useState({}) // nome scritto -> atleta scelto dal coach
  const [stili, setStili] = useState({})   // lavori "A scelta": lo stile nuotato
  const [esistenti, setEsistenti] = useState([]) // tempi già salvati quel giorno, per dire quali cambiano
  const [salvo, setSalvo] = useState(false)
  const [errore, setErrore] = useState('')
  const [fatto, setFatto] = useState(0)
  const oggi = giorno === dataLocale()
  const titolo = oggi ? 'Inserisci i risultati di oggi' : 'Inserisci i risultati del giorno'
  const daFoto = modo === 'foto'
  const { foto, leggendo, leggi, togli, contate, restano, finite, segnaUsata } = useFotoFoglio({ squadraId, attiva: daFoto, correggi: correggiFoglioTempi, somma: true,
    onTesto: (t) => { if (t) setTesto((v) => (v.trim() ? `${v.trimEnd()}\n\n${t}` : t)) } })

  const idAtleti = atleti.map((a) => a.id).join(',')
  useEffect(() => {
    if (!modo) return
    let attivo = true
    supabase.from('allenamenti').select('*').in('atleta_id', idAtleti.split(',')).eq('data_allenamento', giorno).order('created_at')
      .then(({ data }) => { if (attivo) setEsistenti(data || []) })
    return () => { attivo = false }
  }, [modo, idAtleti, giorno])

  const spiega = useMemo(() => leggiNota(nota, { atleti, blocchi }), [nota, atleti, blocchi])
  const { righe: lette, nonCapite } = useMemo(() => leggiFoglioTempi(testo, { atleti, blocchi, blocco: lavoro ?? spiega.blocco, sigle: spiega.sigle, ordine: spiega.ordine }), [testo, atleti, blocchi, lavoro, spiega])
  const righe = useMemo(() => componiTempi(lette, { atleti, blocchi, scelte, daFoto, minuto: spiega.minuto }), [lette, atleti, blocchi, scelte, daFoto, spiega.minuto])
  const pronti = useMemo(() => tempiDaSalvare(righe), [righe])
  const quanti = Object.keys(pronti).length
  const usati = [...new Set(righe.map((r) => r.blocco))]
  const dubbie = (foto?.dubbi || []).filter((d) => testo.split('\n').includes(d.scritto))

  // i tempi che ogni atleta ha già: { idAtleta: { 'riga-casella': tempo } }
  const prima = useMemo(() => Object.fromEntries(atleti.map((a) => {
    const base = conProprioStile(piano.righe, a.proprio_stile)
    const abbinati = abbinaTempiAtleta(base, esistenti.filter((e) => e.atleta_id === a.id))
    return [a.id, Object.fromEntries(base.flatMap((r, i) => letturaRiga(r, abbinati[i]).valori.map((v, j) => [`${i}-${j}`, v])))]
  })), [atleti, piano, esistenti])
  const cambiati = (r) => r.tempi.filter((t) => t.casella && t.tempo && prima[r.atletaId]?.[t.casella.chiave] && prima[r.atletaId][t.casella.chiave] !== t.tempo)

  const chiudi = () => { setTesto(''); setNota(''); togli(); setScelte({}); setErrore(''); setLavoro(blocchi.length === 1 ? 0 : null); setModo(null); onAperto(false) }
  const apri = (m) => { setFatto(0); setModo(m); onAperto(true) }

  async function salva() {
    setErrore('')
    setSalvo(true)
    let n = 0
    for (const [id, perBlocco] of Object.entries(pronti)) {
      const a = atleti.find((x) => x.id === id)
      for (const [b, nuovi] of Object.entries(perBlocco)) {
        let e
        try {
          e = await scriviTempiAtleta(supabase, { righe: piano.righe, proprioStile: a.proprio_stile, nuovi, stile: stili[b] || STILI[0], atletaId: id, giorno })
        } catch (err) { e = err }
        if (e) {
          setSalvo(false)
          // riprovando non si raddoppia niente: i tempi tornano negli stessi posti
          return setErrore(`${n ? `Salvati ${n} atleti su ${quanti}, poi mi sono fermato a ${a.nome}. ` : ''}${erroreDiRete(e) ? 'Manca la rete: non chiudere la pagina e riprova appena torna.' : `Non sono riuscito a salvare: ${e.message || 'errore'}`}`)
        }
      }
      n++
    }
    if (daFoto) await segnaUsata()
    setSalvo(false)
    setFatto(n)
    chiudi()
    onSalvati()
  }

  if (!modo) {
    return (
      <section aria-label={titolo} className="bg-white rounded-3xl p-4 mb-3 shadow-card">
        <h2 className="font-display text-lg font-extrabold text-abisso leading-tight">{titolo}</h2>
        <p className="text-xs text-slate-500 mb-3">I tempi di tutto l'allenamento e di tutta la squadra, in una volta. Puoi aggiungerne altri dopo.</p>
        <div className="grid grid-cols-2 gap-2">
          {[['foto', 'fotocamera', 'Fai la foto'], ['testo', 'matita', 'Scrivi a mano']].map(([m, icona, nome]) => (
            <button key={m} type="button" onClick={() => apri(m)}
              className="cliccabile min-h-[48px] px-2 flex items-center justify-center gap-2 text-[15px] font-bold text-blue-600 bg-schiuma rounded-2xl">
              <Icona nome={icona} className="w-5 h-5" spessore={1.9} />{nome}
            </button>
          ))}
        </div>
        {fatto > 0 && <p role="status" className="mt-3 text-sm font-semibold text-green-700 bg-green-50 rounded-2xl px-3 py-2">Salvati i risultati di {fatto === 1 ? '1 atleta' : `${fatto} atleti`}. Se manca qualcosa, aggiungi un'altra foto.</p>}
      </section>
    )
  }

  return (
    <section aria-label={titolo} className="bg-white rounded-3xl p-4 mb-3 shadow-card">
      <h2 className="font-display text-lg font-extrabold text-abisso leading-tight mb-2">{titolo}</h2>
      {daFoto && (
        <FotoFoglio foto={foto} leggendo={leggendo} onFoto={leggi} contate={contate} restano={restano} finite={finite} somma alt="Il foglio dei tempi fotografato">
          <p className="rounded-2xl bg-schiuma px-3 py-3 text-[13px] text-slate-600">
            Fotografa il foglio con i tempi di oggi: servono <b className="text-abisso">i nomi, i lavori</b> (8x100 sl) <b className="text-abisso">e i tempi</b>.
            Se non entra tutto, dopo puoi aggiungere altre foto.
          </p>
        </FotoFoglio>
      )}

      {daFoto && !finite && (
        <div className="mt-3">
          <label htmlFor="nota-tempi" className="block text-[13px] font-semibold text-abisso">Com'è scritto il foglio? <span className="font-normal text-slate-500">(facoltativo)</span></label>
          <p className="text-xs text-slate-500 mb-2">Aiuta a leggerlo se ci sono sigle o manca qualcosa.</p>
          <textarea id="nota-tempi" value={nota} onChange={(e) => setNota(e.target.value)} rows={3} maxLength={1000} autoCorrect="off" spellCheck={false}
            placeholder={'RO = Rossi\nè tutto 8x100 sl\nmanca il minuto'}
            className="w-full border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-base text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white" />
          <div aria-live="polite" className="text-[13px] font-semibold">
            {spiega.capito.map((c) => <p key={c} className="mt-1 text-green-700">✓ {c}</p>)}
            {spiega.nonCapito.length > 0 && <p className="mt-1 text-amber-900">Questo non lo capisco: {spiega.nonCapito.join(' · ')}. Prova così: RO = Rossi, oppure ordine: Rossi, Bianchi.</p>}
          </div>
        </div>
      )}

      {(!daFoto || (foto && !leggendo)) && (
        <>
          <label htmlFor="testo-tempi" className={`block text-xs text-slate-500 mb-2 ${daFoto ? 'mt-3' : ''}`}>
            {daFoto ? 'Controlla con la foto e correggi qui.' : 'Il lavoro e sotto gli atleti con i tempi, oppure l\'atleta e sotto i suoi lavori. Un trattino salta una ripetizione.'}
          </label>
          <textarea id="testo-tempi" value={testo} onChange={(e) => setTesto(e.target.value)} placeholder={ESEMPIO}
            rows={Math.min(14, Math.max(6, testo.split('\n').length + 1))} maxLength={6000}
            autoFocus={!daFoto} autoCapitalize="words" autoCorrect="off" spellCheck={false}
            className="w-full border border-slate-200 bg-bordo rounded-2xl px-3.5 py-2.5 text-base text-abisso focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white" />
        </>
      )}
      {dubbie.length > 0 && (
        <p className="mt-2 rounded-2xl bg-amber-100 text-amber-900 px-3 py-2 text-[13px] break-words"><b>Guarda bene:</b> {dubbie.map((d) => d.scritto).join(' · ')}</p>
      )}

      {!leggendo && blocchi.length > 1 && (lavoro !== null || usati.includes(null)) && (
        <div className="mt-3 rounded-2xl bg-amber-100 p-3">
          <label htmlFor="lavoro-tempi" className="block text-[13px] font-semibold text-amber-900 mb-1">Per alcuni tempi non c'è scritto il lavoro. Quale era?</label>
          <select id="lavoro-tempi" value={lavoro ?? ''} onChange={(e) => setLavoro(e.target.value === '' ? null : Number(e.target.value))} className={CAMPO}>
            <option value="">Scegli il lavoro</option>
            {blocchi.map((b, i) => <option key={i} value={i}>{i + 1}. {titoloBlocco(b)} · {[...new Set(righeDi(b).map((r) => r.tipo_lavoro))].join(', ')}</option>)}
          </select>
        </div>
      )}
      {righe.length > 0 && !leggendo && usati.map((b) => (
        <div key={b ?? 'nessuno'} className="mt-4">
          <h3 className="text-sm font-bold text-blue-700">{b === null ? 'Lavoro da scegliere' : titoloBlocco(blocchi[b])}</h3>
          {b !== null && righeDi(blocchi[b]).some(aScelta) && (
            <label className="flex items-center gap-2 mt-2 text-[13px] font-semibold text-slate-600">
              <span className="flex-1">Stile nuotato (il lavoro è a scelta)</span>
              <select value={stili[b] || STILI[0]} onChange={(e) => setStili({ ...stili, [b]: e.target.value })}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-[15px] font-semibold text-abisso">
                {STILI.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          )}
          <ul>
            {righe.map((r, i) => r.blocco === b && (
              <li key={i} className="py-3 border-b border-linea last:border-0">
                <Nome r={r} atleti={atleti} soloPresenti={soloPresenti} onScegli={(id) => setScelte({ ...scelte, [r.chiave]: id })} />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {r.tempi.map((t, j) => (
                    <span key={j} className={`text-[13px] font-semibold px-2 py-1 rounded-lg tabular-nums ${t.tempo === null || (b !== null && !t.casella) ? 'bg-slate-100 text-slate-500 line-through'
                      : !t.tempo ? 'bg-slate-50 text-slate-500' : t.dubbio || t.strano ? 'bg-amber-100 text-amber-900' : 'bg-blue-50 text-blue-700'}`}>
                      {t.casella && <span className="font-normal">{t.casella.etichetta} </span>}{t.tempo === null ? t.scritto : t.tempo || '–'}
                    </span>
                  ))}
                </div>
                {[...r.avvisi, ...(cambiati(r).length ? [`Aveva già ${cambiati(r).map((t) => `${t.casella.etichetta} ${prima[r.atletaId][t.casella.chiave]}`).join(', ')}: salvando cambia`] : [])]
                  .map((a) => <p key={a} className="mt-1.5 text-[13px] font-semibold text-amber-900 bg-amber-100 rounded-lg px-2 py-1 break-words">{a}</p>)}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {nonCapite.length > 0 && !leggendo && (
        <div className="mt-2 rounded-2xl bg-amber-100 text-amber-900 px-3 py-2 text-[13px]">
          <p className="font-bold">Questo non l'ho letto. Correggilo qui sopra o aggiungi{daFoto ? ' un\'altra foto' : 'lo dopo'}, il resto si salva lo stesso:</p>
          {nonCapite.map((t, i) => <p key={i} className="break-words">{t}</p>)}
        </div>
      )}
      {errore && <p role="alert" className="mt-3 text-sm font-semibold text-red-600 bg-red-50 rounded-2xl px-3 py-2">{errore}</p>}

      <div className="flex gap-2 mt-3">
        <button type="button" onClick={chiudi} disabled={salvo} className="cliccabile min-h-[48px] px-4 rounded-2xl font-bold text-slate-600 bg-bordo">Annulla</button>
        <button type="button" onClick={salva} disabled={!quanti || leggendo || salvo}
          className="cliccabile flex-1 min-h-[48px] rounded-2xl font-bold text-white bg-blue-600 disabled:opacity-40">
          {salvo ? 'Salvo…' : quanti ? `Salva i risultati di ${quanti === 1 ? '1 atleta' : `${quanti} atleti`}` : 'Salva i risultati'}
        </button>
      </div>
    </section>
  )
}

// Il nome dell'atleta. Se non è scritto in modo sicuro lo sceglie (o lo conferma) il coach
function Nome({ r, atleti, soloPresenti, onScegli }) {
  const a = atleti.find((x) => x.id === r.atletaId)
  if (r.sicuro) return <p className="font-bold text-[15px] text-abisso">{a.nome} {a.cognome}</p>
  const altri = atleti.filter((x) => !r.possibili.includes(x.id))
  const voce = (x) => <option key={x.id} value={x.id}>{x.nome} {x.cognome}</option>
  return (
    <label className="block">
      <span className="block text-[13px] font-semibold text-amber-900 mb-1">
        {!r.scritto ? 'Manca il nome: di chi sono?' : a ? `Scritto "${r.scritto}": è giusto?`
          : r.possibili.length ? `"${r.scritto}": quale?` : `Non trovo "${r.scritto}" ${soloPresenti ? 'tra i presenti' : 'nella squadra'}: chi è?`}
      </span>
      <select value={r.atletaId || ''} onChange={(e) => onScegli(e.target.value)}
        className={`w-full min-h-[44px] rounded-xl border px-3 text-[15px] font-semibold text-abisso ${a ? 'border-slate-200 bg-white' : 'border-amber-400 bg-amber-50'}`}>
        <option value="">Nessuno: resta fuori</option>
        {atleti.filter((x) => r.possibili.includes(x.id)).map(voce)}
        {altri.map(voce)}
      </select>
    </label>
  )
}
