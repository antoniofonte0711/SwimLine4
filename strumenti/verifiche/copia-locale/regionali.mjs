// Prove della migrazione 77 (avvisi "potresti entrare ai Regionali"). Solo persone finte, solo la copia locale.
// Uso: node strumenti/verifiche/copia-locale/regionali.mjs
import fs from 'fs'
import { campo, P, S1 } from './campo.mjs'

let ok = 0, ko = 0
const prova = (nome, vero, det = '') => { vero ? ok++ : ko++; console.log((vero ? '  ok   ' : '  NO   ') + nome + (det !== '' ? ' -> ' + String(det).slice(0, 250) : '')) }

const c = await campo({ log: false })
const { root, come } = c
const avvisi = (chi) => root(`select titolo, testo from notifiche where destinatario_id=$1 and tipo='gara_regionali' order by created_at`, [P[chi]])
const quanti = async (chi) => (await avvisi(chi)).length
const pulisci = async () => { await root('delete from notifiche'); await root('delete from avvisi_regionali'); await root('delete from gare') }
// i "2012" sono Ragazzi di 15 anni nel 2027: maschi 200 SL
const soglia = async () => (await root(`select dentro::float d, quasi::float q from soglie_regionali where sesso='M' and distanza=200 and stile='Stile libero' and gruppo='15'`))[0]
const testo = (s) => { const m = Math.floor(s / 60), r = s - m * 60; return `${m}'${String(Math.floor(r)).padStart(2, '0')}"${String(Math.round((r % 1) * 100)).padStart(2, '0')}` }
const gara = (chi, t, extra = {}) => {
  const g = { vasca: 25, data: '2026-12-06', piaz: '{"posizione":1}', dist: 200, stile: 'Stile libero', ...extra }
  return root(`insert into gare(atleta_id,nome_gara,distanza,stile,tempo,data_gara,vasca,piazzamento) values($1,'G',$2,$3,$4,$5,$6,$7)`,
    [P[chi], g.dist, g.stile, t, g.data, g.vasca, g.piaz])
}

const n = (await root(`select count(*)::int n from soglie_regionali`))[0].n
prova('soglie caricate', n === 229, n)
prova('quasi mai sotto dentro', (await root(`select count(*)::int n from soglie_regionali where quasi < dentro`))[0].n === 0)
await root(`update squadre set regione='Lombardia'`)
await root(`update profiles set sesso='M' where id in ($1,$2)`, [P.a1, P.a2])
const s = await soglia()

await pulisci()
await gara('a1', testo(s.d))
prova('tempo uguale alla soglia: avviso all\'atleta', await quanti('a1') === 1, (await avvisi('a1'))[0]?.testo)
prova('avviso al primo coach', await quanti('coach1') === 1, (await avvisi('coach1'))[0]?.testo)
prova('avviso al secondo coach', await quanti('vice1') === 1)
prova('niente al coach di un\'altra squadra', await quanti('coach2') === 0)
prova('niente al genitore', await quanti('gen') === 0)
await gara('a1', testo(s.d - 2), { data: '2026-12-13' })
prova('tempo migliorato nella stessa gara: nessun secondo avviso', await quanti('a1') === 1 && await quanti('coach1') === 1)

await pulisci()
await gara('a1', testo(s.q))
prova('"quasi": niente all\'atleta', await quanti('a1') === 0)
prova('"quasi": il coach si\'', await quanti('coach1') === 1, (await avvisi('coach1'))[0]?.testo)
await gara('a1', testo(s.d - 0.5), { data: '2026-12-13' })
prova('da "quasi" a "dentro": un avviso all\'atleta', await quanti('a1') === 1)
prova('e uno in piu\' al coach', await quanti('coach1') === 2)

const niente = async (nome, t, extra) => { await pulisci(); await gara('a1', t, extra); prova(nome, await quanti('a1') + await quanti('coach1') === 0) }
await niente('troppo lento: niente', testo(s.q + 0.5))
await niente('tempo UISP: niente', testo(s.d - 3), { piaz: '{"ente":"UISP"}' })
await niente('tempo scritto a mano (senza piazzamento): niente', testo(s.d - 3), { piaz: null })
await niente('vasca da 50: niente', testo(s.d - 3), { vasca: 50 })
await niente('prima del 01/10/2026: niente', testo(s.d - 3), { data: '2026-09-30' })
await niente('dopo il 14/02/2027: niente', testo(s.d - 3), { data: '2027-02-15' })
await root(`update squadre set regione='Lazio' where id=$1`, [S1])
await niente('squadra di un\'altra regione: niente', testo(s.d - 3))
await root(`update squadre set regione='Lombardia' where id=$1`, [S1])
await root(`update profiles set sesso=null where id=$1`, [P.a1])
await niente('atleta senza sesso: niente, e nessun errore', testo(s.d - 3))
await root(`update profiles set sesso='M' where id=$1`, [P.a1])

// il tempo scritto dall'app non puo' inventare un piazzamento
await pulisci()
const x = await come('a1', `insert into gare(atleta_id,nome_gara,distanza,stile,tempo,data_gara,vasca,piazzamento) values($1,'G',200,'Stile libero',$2,'2026-12-06',25,'{}')`, [P.a1, testo(s.d - 3)], true)
prova('atleta dall\'app: il tempo si salva ma non avvisa', !x.e && await quanti('a1') === 0, x.e || '')
prova('l\'app non legge le due tabelle nuove', !!(await come('a1', `select * from avvisi_regionali`)).e && !!(await come('coach1', `select * from soglie_regionali`)).e)

// limite di tempo Cadetti 800
prova('800 F Cadetti sotto il tempo limite', (await root(`select count(*)::int n from soglie_regionali where distanza=800 and sesso='F' and gruppo='Cadetti' and quasi < 610`))[0].n === 1)

// Seniores (categoria, non eta') e 100 misti (per categoria anche tra i Ragazzi)
const perCategoria = async (nome, nascita, dist, stile, gruppo) => {
  await pulisci()
  await root(`update profiles set data_nascita=$1 where id=$2`, [nascita, P.a1])
  const d = (await root(`select dentro::float d from soglie_regionali where sesso='M' and distanza=$1 and stile=$2 and gruppo=$3`, [dist, stile, gruppo]))[0].d
  await gara('a1', d >= 60 ? testo(d) : d.toFixed(2).replace('.', '"'), { dist, stile })
  prova(nome, await quanti('a1') === 1, (await avvisi('a1'))[0]?.testo)
}
await perCategoria('Seniores 50 SL: soglia di categoria', '2006-05-05', 50, 'Stile libero', 'Seniores')
await perCategoria('Ragazzi 100 misti: soglia di categoria', '2012-03-03', 100, 'Misti', 'Ragazzi')
await root(`update profiles set data_nascita='2012-03-03' where id=$1`, [P.a1])
await pulisci()
await root(`insert into impostazioni_app(chiave,valore) values('notifiche','{"gare":false}') on conflict(chiave) do update set valore=excluded.valore`)
await gara('a1', testo(s.d - 3))
prova('avvisi gare spenti: niente, e niente segnato', await quanti('a1') === 0 && (await root(`select 1 from avvisi_regionali`)).length === 0)
await root(`delete from impostazioni_app where chiave='notifiche'`)

// migrazione rieseguita con tempi gia' presenti: un avviso per atleta, e la seconda volta nessuno
await pulisci()
await root(`set session_replication_role=replica`)
await gara('a1', testo(s.d - 3)); await gara('a1', '55"00', { dist: 100 })
await root(`set session_replication_role=origin`)
const sql = fs.readFileSync(new URL('../../../supabase/77_ammissione_regionali.sql', import.meta.url), 'utf8').replace(/\r/g, '')
await c.db.exec(sql)
prova('tempi gia\' presenti: un solo avviso con due gare', await quanti('a1') === 1 && (await avvisi('a1'))[0].testo.includes('100 Stile libero'), (await avvisi('a1'))[0]?.testo)
await c.db.exec(sql)
prova('rieseguita: nessun doppione', await quanti('a1') === 1)

console.log(`\n${ok} ok, ${ko} no`)
await c.db.close()
process.exit(ko ? 1 : 0)
