// Prova dal PC del lavoro della funzione "calendario-fin" sul sito FIN VERO, con un database finto in memoria
// (non scrive niente da nessuna parte). Uso: node strumenti/prova-calendario-fin.mjs [giorno-finto]
// - legge il Planning FIN Lombardia e stampa le manifestazioni trovate (con vasca e città)
// - finge che una squadra partecipi alla 1^ Coppa Los Angeles (programmi già usciti) con 3 atleti presi dal programma
//   di Lodi, e controlla che la gara venga creata a Lodi. Non stampa nomi di persone.
import { aggiornaCalendario, caricaProgrammi } from '../supabase/functions/calendario-fin/lavoro.js'
import { leggiProgramma } from '../src/lib/fin/leggi.js'
import { pezziDaPdf } from '../src/lib/fin/estrai.js'

const UA = { 'User-Agent': 'SwimLine (app di squadra)' }
const rete = {
  async testo(url, cookie) {
    const r = await fetch(url, { headers: { ...UA, ...(cookie ? { Cookie: cookie } : {}) } })
    if (!r.ok) throw new Error(url + ' -> ' + r.status)
    return { testo: await r.text(), cookie: r.headers.get('set-cookie')?.split(';')[0] || cookie }
  },
  async byte(url) {
    const r = await fetch(url, { headers: UA })
    if (!r.ok) throw new Error(url + ' -> ' + r.status)
    return r.arrayBuffer()
  },
}
const st = { eventi: [], partecipazioni: [], manifestazioni: [], iscrizioni: [], avvisi: [] }
let atleti = []
const db = {
  eventiSalvati: async () => st.eventi.map((e) => ({ fonte: e.fonte, dettaglio_letto: !!e.dettaglio_letto })),
  salvaEventi: async (base, completi) => [...base, ...completi].forEach((e) => {
    const i = st.eventi.findIndex((x) => x.fonte === e.fonte)
    if (i >= 0) st.eventi[i] = { ...st.eventi[i], ...e }; else st.eventi.push(e)
  }),
  partecipazioniInAttesa: async () => st.partecipazioni.filter((p) => p.partecipa && p.stato !== 'caricata'),
  eventiDeiGruppi: async (g) => st.eventi.filter((e) => g.includes(e.gruppo)),
  atletiSquadra: async () => atleti,
  gareEsistenti: async () => [],
  creaManifestazione: async (m, isc) => { st.manifestazioni.push(m); st.iscrizioni.push(...isc) },
  aggiornaPartecipazione: async (a, c) => Object.assign(st.partecipazioni.find((p) => p.gruppo === a.gruppo), c),
  avvisaCoach: async (s, n) => st.avvisi.push(n),
}

const oggi = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date())
console.log('Calendario dal', oggi)
// leggiamo anche le righe passate di questo mese (per la prova sulla 1^ Coppa): "oggi" = inizio mese
const esito = await aggiornaCalendario({ rete, db, oggi: oggi.slice(0, 8) + '01' })
console.log(esito)
const gruppi = new Map()
st.eventi.forEach((e) => { if (!gruppi.has(e.gruppo)) gruppi.set(e.gruppo, []); gruppi.get(e.gruppo).push(e) })
for (const [g, l] of gruppi) {
  console.log(`${l[0].data}  ${l[0].nome.padEnd(45)} ${l.map((e) => `${e.citta || '?'}${e.vasca ? '/' + e.vasca : ''}${e.livello === 'societa' ? '(soc)' : ''}`).join(', ')}   [${g}]`)
}

const coppa = [...gruppi.keys()].find((g) => g.startsWith('1coppalosangeles|'))
if (!coppa) { console.log('1^ Coppa Los Angeles non trovata: prova dei programmi saltata'); process.exit(0) }
const lodi = leggiProgramma(await pezziDaPdf(await rete.byte('https://www.finlombardia.net/Public/DATI/l039.pdf')))
atleti = lodi.flatMap((g) => g.iscritti).slice(0, 3).map((x, i) => {
  const [cognome, ...nome] = x.nome.split(' ')
  return { id: 'a' + i, cognome, nome: nome.join(' '), sesso: null }
})
st.partecipazioni.push({ squadra_id: 's1', gruppo: coppa, partecipa: true, stato: null })
const finto = process.argv[2] || coppa.split('|')[1].replace(/\d{2}$/, (d) => String(Number(d) - 5).padStart(2, '0'))
const p = await caricaProgrammi({ rete, pdf: pezziDaPdf, db, oggi: finto })
console.log('Programmi (giorno finto', finto + '):', JSON.stringify(p))
console.log('Gare create:', st.manifestazioni.map((m) => `${m.nome} a ${m.citta} (vasca ${m.vasca}, ${m.impianto})`), 'iscrizioni:', st.iscrizioni.length)
console.log('Avviso al coach:', st.avvisi.map((a) => a.testo.replace(/:.*?\./, ': …')))
