// "Com'è andata?" (migrazione 86): chi può dare il consenso, scrivere e leggere. Solo persone finte, solo la copia locale.
// Uso: node strumenti/verifiche/copia-locale/benessere.mjs
import { readFileSync } from 'node:fs'
import { campo, P, S1, S2 } from './campo.mjs'

let ok = 0, ko = 0
const prova = (nome, vero, det = '') => { vero ? ok++ : ko++; console.log((vero ? '  ok   ' : '  BUCO ') + nome + (det !== '' ? ' -> ' + String(det).slice(0, 150) : '')) }
const { db, root, come, conta } = await campo()
const fa = (chi, s, p) => come(chi, s, p, true)
const no = async (nome, chi, s, p) => { const x = await fa(chi, s, p); prova(nome, !!x.e || x.n === 0, x.e || x.n + ' righe') }
const si = async (nome, chi, s, p) => { const x = await fa(chi, s, p); prova(nome, !x.e && x.n !== 0, x.e || '') }
const righe = async (t, a) => (await root(`select count(*)::int n from ${t} where atleta_id=$1`, [P[a]]))[0].n
const permessi = (a, c = {}) => root(`insert into impostazioni_squadra(squadra_id,permessi,permessi_coach) values($1,$2,$3)
  on conflict(squadra_id) do update set permessi=excluded.permessi, permessi_coach=excluded.permessi_coach`, [S1, JSON.stringify(a), JSON.stringify(c)])

const SCRIVI = `insert into benessere(atleta_id,data,fatica) values($1,oggi_roma(),4) on conflict(atleta_id,data) do update set fatica=excluded.fatica returning 1`
const SI = `select consenso_benessere($1,true)`, NO = `select consenso_benessere($1,false)`
// a1 ha 13 anni e un genitore collegato, a2 ne ha 15
await root(`update profiles set data_nascita=(oggi_roma() - interval '13 years')::date where id=$1`, [P.a1])
await root(`update profiles set data_nascita=(oggi_roma() - interval '15 years')::date where id=$1`, [P.a2])

console.log('== SPENTA')
await no('spenta in partenza: niente consenso', 'a2', SI, [P.a2])
await permessi({ a_benessere: true }, { a_benessere: false })
await no('spenta dal coach: niente consenso', 'a2', SI, [P.a2])
await permessi({}, { a_benessere: true })
await no('il coach non la accende da solo', 'a2', SI, [P.a2])
await permessi({ a_benessere: true })

console.log('== CONSENSO')
await root(`update profiles set data_nascita=null where id=$1`, [P.a2])
await no('senza data di nascita nessun consenso', 'a2', SI, [P.a2])
await root(`update profiles set data_nascita=(oggi_roma() - interval '15 years')::date where id=$1`, [P.a2])
await no('15 anni senza consenso non scrive', 'a2', SCRIVI, [P.a2])
await no('13 anni non si dà il consenso da solo', 'a1', SI, [P.a1])
await no('il genitore non collegato no', 'genNo', SI, [P.a2])
await no('il coach non lo dà al posto loro', 'coach1', SI, [P.a1])
await no('né scrivendo nella tabella', 'a1', `insert into benessere_consensi(atleta_id,da_genitore) values($1,true) returning 1`, [P.a1])
await si('il genitore collegato lo dà per il figlio di 13', 'gen', SI, [P.a1])
await si('a 15 anni decide da solo', 'a2', SI, [P.a2])

console.log('== SCRIVERE')
await si('13 anni con il consenso scrive', 'a1', SCRIVI, [P.a1])
await si('e corregge', 'a1', SCRIVI, [P.a1])
await si('anche 15 anni', 'a2', SCRIVI, [P.a2])
await no('non per un altro', 'a1', SCRIVI, [P.a2])
await no('né il coach', 'coach1', `update benessere set fatica=1 where atleta_id=$1 returning 1`, [P.a1])
await no('non per domani', 'a1', `insert into benessere(atleta_id,data,fatica) values($1,oggi_roma()+1,4) returning 1`, [P.a1])
await no('non per un mese fa', 'a1', `insert into benessere(atleta_id,data,fatica) values($1,oggi_roma()-30,4) returning 1`, [P.a1])
await no('voto fuori scala', 'a1', `update benessere set fatica=9 where atleta_id=$1 returning 1`, [P.a1])

console.log('== LEGGERE')
prova('l\'atleta legge solo le sue', await conta('a1', 'benessere') === 1, await conta('a1', 'benessere'))
prova('il coach legge la sua squadra', await conta('coach1', 'benessere') === 2, await conta('coach1', 'benessere'))
prova('anche il secondo coach', await conta('vice1', 'benessere') === 2)
prova('il coach di un\'altra squadra no', await conta('coach2', 'benessere') === 0)
prova('il genitore no', await conta('gen', 'benessere') === 0)
prova('chi non ha fatto l\'accesso no', await conta('anon', 'benessere') === 0 && await conta('anon', 'benessere_consensi') === 0)
let x = await come('b1', `select stato_benessere($1) s`, [P.a1]); prova('lo stato di un altro non si legge', x.r?.[0].s === null, x.e || JSON.stringify(x.r))
x = await come('a1', `select stato_benessere() s`); prova('il mio sì', x.r?.[0].s?.sotto14 === true && !!x.r[0].s.consenso, x.e || JSON.stringify(x.r))
await no('le funzioni interne non si chiamano', 'a1', `select cancella_benessere($1)`, [P.a2])

console.log('== FERMARSI')
await no('il genitore non decide per chi ha 14 anni', 'genNo', NO, [P.a2])
await si('chi ha 15 anni ritira', 'a2', NO, [P.a2])
prova('e le sue risposte spariscono', await righe('benessere', 'a2') === 0 && await righe('benessere_consensi', 'a2') === 0)
await no('dopo non può più scrivere', 'a2', SCRIVI, [P.a2])
await fa('coach1', `delete from genitori_figli where genitore_id=$1 and atleta_id=$2`, [P.gen, P.a1])
prova('genitore scollegato: il suo sì e le risposte spariscono', await righe('benessere', 'a1') === 0 && await righe('benessere_consensi', 'a1') === 0)
await fa('a2', SI, [P.a2]); await fa('a2', SCRIVI, [P.a2])
await root(`insert into benessere(atleta_id,data,fatica) values($1,oggi_roma()-400,3)`, [P.a2]); await fa('a2', SCRIVI, [P.a2])
prova('le risposte più vecchie di un anno si cancellano', await righe('benessere', 'a2') === 1, await righe('benessere', 'a2'))
await db.exec(readFileSync(new URL('../../../supabase/86_com_e_andata.sql', import.meta.url), 'utf8')) // si può rieseguire
await root(`select copie.fai_copia()`)
prova('la copia notturna le comprende', (await root(`select 1 from copie.istantanee where tabella='benessere' and quante=1`)).length === 1)
await root(`update profiles set squadra_id=$1 where id=$2`, [S2, P.a2])
prova('cambia squadra: si riparte da zero', await righe('benessere', 'a2') === 0 && await righe('benessere_consensi', 'a2') === 0)

console.log(`\nTOTALE ok ${ok}, buchi ${ko}`)
process.exit(ko ? 1 : 0)
