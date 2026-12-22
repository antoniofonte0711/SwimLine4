import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { caricaTutto } from './caricaTutto'
import { dataLocale } from './lavori'
import { ordinaPersone } from './persone'
import { addGiorni } from './pianoSquadra'
import { riepilogoPresenze } from './presenze'
import { fineConfronto, km, riepilogoPeriodo } from './riepilogo'
import { secondiInTempo } from './tempo'

// Riassunto di un periodo (settimana o stagione) per tutta la squadra. I conti di ogni atleta sono gli stessi
// che vede lui nel suo riepilogo (riepilogoPeriodo), così coach e atleta leggono gli stessi numeri.

// I piani che contano nei km: quelli che vedono anche gli atleti
const visto = (p) => p.pubblicato && p.visibilita !== 'coach'
const perPersona = (righe) => {
  const m = new Map()
  righe.forEach((r) => { if (!m.has(r.atleta_id)) m.set(r.atleta_id, []); m.get(r.atleta_id).push(r) })
  return (id) => m.get(id) || []
}
export const nomeCorto = (a) => `${a.nome || ''}${a.cognome ? ` ${a.cognome.charAt(0)}.` : ''}`.trim()

export function riassuntoSquadra({ atleti = [], piani = [], presenze = [], allenamenti = [], gare = [], extra = [], da, a }) {
  const pianiVisti = piani.filter((p) => visto(p) && p.data >= da && p.data <= a)
  const [pr, al, ga, ex] = [presenze, allenamenti, gare, extra].map(perPersona)
  const lista = atleti.map((x) => {
    const r = riepilogoPeriodo({ piani: pianiVisti, presenze: pr(x.id), allenamenti: al(x.id), gare: ga(x.id), extra: ex(x.id), da, a })
    return {
      ...x,
      presenti: r.presenti, assenti: r.assenti,
      giustificati: r.giorni.filter((g) => g.stato === 'non_penale').length,
      percentuale: riepilogoPresenze(r.giorni).percentuale,
      metri: r.metriFatti, senzaKm: r.presentiSenzaKm, tempi: r.tempi, gare: r.gare,
      record: r.record.map((k) => ({ ...k, atleta: nomeCorto(x) })),
    }
  })
  const somma = (campo) => lista.reduce((s, x) => s + x[campo], 0)
  const presenti = somma('presenti')
  const segnati = presenti + somma('assenti')
  const inAcqua = lista.filter((x) => x.metri > 0)
  const giorniFatti = new Set(presenze.filter((p) => p.stato === 'presente' && p.data >= da && p.data <= a).map((p) => p.data))
  const giorniPiano = new Set(pianiVisti.map((p) => p.data))
  return {
    atleti: lista,
    percentuale: segnati ? Math.round((presenti / segnati) * 100) : null,
    presenti, segnati,
    sedute: giorniFatti.size, // giorni in cui è venuto almeno un atleta
    seduteSenzaPiano: [...giorniFatti].filter((g) => !giorniPiano.has(g)).length,
    metriTotali: somma('metri'),
    metriMedi: inAcqua.length ? Math.round(somma('metri') / inAcqua.length) : 0,
    tempi: somma('tempi'), gare: somma('gare'),
    record: lista.flatMap((x) => x.record).sort((x, y) => y.data.localeCompare(x.data) || y.meglio - x.meglio),
    // almeno due allenamenti segnati e nemmeno una presenza (chi è giustificato non c'entra)
    maiVisti: lista.filter((x) => x.presenti === 0 && x.assenti >= 2),
  }
}

// Più record sulla stessa prova diventano una riga sola: il tempo migliore e quanto ha tolto in tutto
export function recordPerProva(record) {
  const m = new Map()
  ;[...record].sort((x, y) => x.data.localeCompare(y.data)).forEach((r) => {
    const k = `${r.atleta || ''}|${r.chiave}`
    m.set(k, { ...r, meglio: (m.get(k)?.meglio || 0) + r.meglio })
  })
  return [...m.values()].sort((x, y) => Number(y.gara) - Number(x.gara) || y.meglio - x.meglio)
}

// Presenze mese per mese: [{ mese: '2026-10', presenti, percentuale }]
export function mesiPresenze(presenze) {
  const m = {}
  presenze.forEach((p) => { (m[p.data.slice(0, 7)] ||= []).push(p) })
  return Object.keys(m).sort().map((mese) => ({ mese, ...riepilogoPresenze(m[mese]) }))
}

const plurale = (n, uno, tanti) => `${n} ${n === 1 ? uno : tanti}`
const rigaRecord = (r) => `• ${r.atleta}: ${r.etichetta}${r.gara ? ' in gara' : ` (${r.tipo})`} ${secondiInTempo(r.sec)}, -${secondiInTempo(r.meglio)}`

// Il testo da mandare nel gruppo: numeri della squadra e record, mai i nomi di chi è mancato
export function testoSquadra(r, titolo, maxRecord = 10) {
  const record = recordPerProva(r.record)
  return [
    titolo,
    '',
    r.percentuale === null ? null : `Presenze: ${r.percentuale}%`,
    r.sedute ? `Allenamenti: ${r.sedute}` : null,
    // chi legge il messaggio deve sapere se il totale è parziale
    r.metriTotali ? `Km nuotati insieme: ${km(r.metriTotali)}${r.seduteSenzaPiano ? ` (allenamenti contati: ${r.sedute - r.seduteSenzaPiano} su ${r.sedute})` : ''}` : null,
    r.gare ? `Gare con il tempo: ${r.gare}` : null,
    record.length ? `\nRecord personali (${plurale(record.length, 'prova', 'prove')}):` : null,
    ...record.slice(0, maxRecord).map(rigaRecord),
    record.length > maxRecord ? `… e altri ${record.length - maxRecord}` : null,
  ].filter((x) => x !== null).join('\n')
}

// Tabella per Excel (punto e virgola e virgola decimale: è l'Excel italiano)
export function tabellaCsv(r) {
  const cella = (v) => {
    const s = String(v ?? '')
    const sicura = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s // un nome che inizia con = non deve diventare una formula
    return /[";\n\r]/.test(sicura) ? `"${sicura.replace(/"/g, '""')}"` : sicura
  }
  const righe = [['Atleta', 'Presenze', 'Assenze', 'Giustificate', 'Presenze %', 'Km', 'Gare', 'Record']]
  r.atleti.forEach((x) => righe.push([`${x.nome || ''} ${x.cognome || ''}`.trim(), x.presenti, x.assenti, x.giustificati, x.percentuale ?? '', km(x.metri), x.gare, x.record.length]))
  return '\ufeff' + righe.map((l) => l.map(cella).join(';')).join('\r\n')
}

// Legge tutto quello che serve per la squadra tra due date (i record guardano un anno prima).
// Se anche una sola lettura non riesce lancia l'errore: meglio nessun numero che numeri a metà.
export async function caricaSquadra(squadraId, da, a) {
  const ok = ({ data, error }) => { if (error) throw error; return data || [] }
  const atleti = ordinaPersone(ok(await supabase.from('profiles').select('id, nome, cognome').in('role', ['atleta', 'admin'])
    .eq('squadra_id', squadraId).is('eliminato_il', null)))
  const ids = atleti.map((x) => x.id)
  const piani = caricaTutto(() => supabase.from('allenamenti_squadra').select('id, data, titolo, righe, pubblicato, visibilita, visibile_dal').eq('squadra_id', squadraId).gte('data', da).lte('data', a))
  if (!ids.length) return { atleti, piani: ok(await piani), presenze: [], allenamenti: [], gare: [], extra: [] }
  const storia = addGiorni(da, -365)
  const [p, pr, al, g, ex] = await Promise.all([
    piani,
    caricaTutto(() => supabase.from('presenze').select('atleta_id, data, stato').in('atleta_id', ids).gte('data', da).lte('data', a)),
    caricaTutto(() => supabase.from('allenamenti').select('id, atleta_id, data_allenamento, tipo_lavoro, distanza, stile, passaggi').in('atleta_id', ids).gte('data_allenamento', storia).lte('data_allenamento', a)),
    caricaTutto(() => supabase.from('gare').select('id, atleta_id, nome_gara, distanza, stile, vasca, tempo, data_gara').in('atleta_id', ids).eq('da_confermare', false).gte('data_gara', storia).lte('data_gara', a)),
    caricaTutto(() => supabase.from('allenamenti_extra').select('atleta_id, data, metri').in('atleta_id', ids).eq('stato', 'accettato').gte('data', da).lte('data', a)),
  ])
  return { atleti, piani: ok(p), presenze: ok(pr), allenamenti: ok(al), gare: ok(g).filter((x) => x.tempo), extra: ok(ex) }
}

// La settimana della squadra con il confronto con quella prima. squadraId o lunedi vuoti = non legge niente
export function useRiassuntoSquadra(squadraId, lunedi, versione = 0) {
  const [stato, setStato] = useState({ dati: null, errore: false })
  useEffect(() => {
    if (!squadraId || !lunedi) return
    let attivo = true
    const a = addGiorni(lunedi, 6)
    const dal = addGiorni(lunedi, -7)
    // cambiando settimana si toglie quella vecchia; ricalcolando la stessa resta finché arriva la nuova
    setStato((s) => (s.dati?.da === lunedi ? s : { dati: null, errore: false }))
    caricaSquadra(squadraId, dal, a).then((d) => {
      if (!attivo) return
      const nomi = Object.fromEntries(d.atleti.map((x) => [x.id, nomeCorto(x)]))
      setStato({
        errore: false,
        dati: {
          ...riassuntoSquadra({ ...d, da: lunedi, a }), da: lunedi, a,
          prima: riassuntoSquadra({ ...d, da: dal, a: fineConfronto(a, dataLocale()) }),
          tuttiIPiani: d.piani.filter((p) => p.data >= lunedi).sort((x, y) => y.data.localeCompare(x.data)),
          risultatiGare: d.gare.filter((g) => g.data_gara >= lunedi).map((g) => ({ ...g, atleta: nomi[g.atleta_id] }))
            .sort((x, y) => x.data_gara.localeCompare(y.data_gara) || x.atleta.localeCompare(y.atleta)),
        },
      })
    }).catch(() => { if (attivo) setStato({ dati: null, errore: true }) })
    return () => { attivo = false }
  }, [squadraId, lunedi, versione])
  return stato
}
