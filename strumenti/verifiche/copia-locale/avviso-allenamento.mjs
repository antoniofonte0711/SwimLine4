// Prova della migrazione 85 (avviso quando esce l'allenamento) sulla copia locale: nessun dato vero, nessuna rete.
// Uso: npm i --no-save @electric-sql/pglite && node strumenti/verifiche/copia-locale/avviso-allenamento.mjs
import fs from 'fs'
import { crea } from './db.mjs'

const M85 = fs.readFileSync(new URL('../../../supabase/85_avviso_allenamento.sql', import.meta.url), 'utf8')
const db = await crea([], false, 84)
const q = async (s, p) => (await db.query(s, p)).rows
let male = 0
const uguale = (nome, avuto, atteso) => {
  const ok = JSON.stringify(avuto) === JSON.stringify(atteso)
  if (!ok) male++
  console.log(ok ? 'ok ' : 'NO ', nome, ok ? '' : `\n     avuto  ${JSON.stringify(avuto)}\n     atteso ${JSON.stringify(atteso)}`)
}

const id = (n) => `00000000-0000-0000-0000-0000000000${n}`
const [COACH, A1, A2, ALTRO, GEN, SQ, SQ2] = ['01', '11', '12', '13', '21', '31', '32'].map(id)
await db.exec('set session_replication_role = replica') // solo per inserire i dati di prova
for (const [u, ruolo, sq] of [[COACH, 'coach', SQ], [A1, 'atleta', SQ], [A2, 'atleta', SQ], [ALTRO, 'atleta', SQ2], [GEN, 'genitore', SQ]]) {
  await db.query('insert into auth.users(id, email) values ($1, $2)', [u, u + '@prova.test'])
  await db.query("insert into profiles(id, nome, cognome, role, squadra_id) values ($1, 'Prova', 'Prova', $2, $3)", [u, ruolo, sq])
}
await db.query("insert into squadre(id, nome, coach_id) values ($1, 'Uno', $2), ($3, 'Due', null)", [SQ, COACH, SQ2])
await db.exec('set session_replication_role = origin')

const RIGHE = JSON.stringify([{ distanza: 100, ripetizioni: 10 }, { distanza: 400, ripetizioni: 3 }])
const piano = (data, x = {}) => db.query(
  `insert into allenamenti_squadra(squadra_id, coach_id, data, righe, pubblicato, visibilita, visibile_dal) values ($1,$2,$3,$4,$5,$6,$7)`,
  [x.sq || SQ, COACH, data, x.righe ?? RIGHE, x.pubblicato ?? true, x.visibilita || 'squadra', x.dal || null])
const giro = async (ora) => (await q('select avvisa_allenamenti($1) n', [ora]))[0].n
const arrivate = async () => {
  const r = await q("select destinatario_id d, titolo, testo from notifiche where tipo = 'allenamento' order by destinatario_id")
  await db.exec('delete from notifiche')
  return r.map((x) => [x.d.slice(-2), x.titolo, x.testo])
}

await piano('2027-01-11') // c'era già prima della migrazione
await db.exec(M85)
await db.exec(M85) // si può rieseguire
await db.exec('delete from notifiche')

uguale('quelli già visibili prima non fanno partire avvisi', [await giro('2027-01-11T10:00+01'), await arrivate()], [0, []])

await piano('2027-01-12')
uguale('uscito subito: avvisati gli atleti della squadra, non coach, genitore o altre squadre', [await giro('2027-01-12T10:00+01'), await arrivate()],
  [1, [['11', "È uscito l'allenamento di oggi", '2,2 km. Tocca per vederlo.'], ['12', "È uscito l'allenamento di oggi", '2,2 km. Tocca per vederlo.']]])
await db.exec("update allenamenti_squadra set righe = '[{\"distanza\":50,\"ripetizioni\":4}]', pubblicato = false where data = '2027-01-12'")
await db.exec("update allenamenti_squadra set pubblicato = true where data = '2027-01-12'")
uguale('corretto e ripubblicato: nessun secondo avviso', [await giro('2027-01-12T10:05+01'), await arrivate()], [0, []])

await piano('2027-01-13', { dal: '2027-01-12T18:00+01' })
uguale('programmato: prima dell\'ora niente', [await giro('2027-01-12T17:55+01'), await arrivate()], [0, []])
uguale('programmato: all\'ora scelta parte', [await giro('2027-01-12T18:00+01'), (await arrivate())[0]?.[1]], [1, "È uscito l'allenamento di domani"])

await piano('2027-01-14', { dal: '2027-01-14T06:00+01' })
uguale('alle 6 non si sveglia nessuno', await giro('2027-01-14T06:00+01'), 0)
uguale('arriva alle 7', [await giro('2027-01-14T07:00+01'), (await arrivate()).length], [1, 2])
await piano('2027-07-16')
uguale('ora legale: alle 22 italiane (20 UTC) niente', await giro('2027-07-15T20:00Z'), 0)
uguale('ora legale: alle 7 italiane (5 UTC) sì', [await giro('2027-07-16T05:00Z'), (await arrivate()).length], [1, 2])

for (const d of ['2027-02-01', '2027-02-02', '2027-02-03']) await piano(d)
uguale('tre insieme: un avviso solo', [await giro('2027-01-30T12:00+01'), (await arrivate())[0]],
  [1, ['11', 'Sono usciti 3 allenamenti', 'Da lunedì 1 febbraio a mercoledì 3 febbraio.']])

await piano('2027-03-01', { pubblicato: false })
await piano('2027-03-02', { visibilita: 'coach' })
await piano('2027-03-03', { righe: '[]' })
await piano('2027-02-20')
uguale('bozza, solo coach, sola categoria e giorni passati: niente', [await giro('2027-02-28T12:00+01'), await arrivate()], [0, []])

await db.query(`insert into impostazioni_squadra(squadra_id, permessi_coach) values ($1, '{"a_allenamento": false}')`, [SQ])
await piano('2027-03-05')
await piano('2027-03-05', { sq: SQ2, righe: '[{"distanza":"boh","ripetizioni":2}]' })
uguale('allenamento nascosto agli atleti: solo l\'altra squadra (e una riga scritta male non ferma niente)',
  [await giro('2027-03-05T12:00+01'), await arrivate()], [1, [['13', "È uscito l'allenamento di oggi", 'Tocca per vederlo.']]])

await db.exec(`insert into impostazioni_app(chiave, valore) values ('notifiche', '{"allenamento": false}') on conflict (chiave) do update set valore = excluded.valore`)
await piano('2027-03-06', { sq: SQ2 })
await giro('2027-03-06T12:00+01')
uguale('spento dal Pannello: niente', await arrivate(), [])

await db.exec(`set role authenticated; select set_config('request.jwt.claims', '{"sub":"${A1}","role":"authenticated"}', false)`)
uguale('un atleta non può lanciare gli avvisi', await giro('2027-03-06T12:00+01').then(() => 'riuscito', (e) => /permission denied/.test(e.message) ? 'vietato' : e.message), 'vietato')
await db.exec('reset role')
uguale('la sveglia c\'è', (await q("select schedule from cron.job where jobname = 'swimline4-avviso-allenamento'"))[0]?.schedule, '*/5 * * * *')

console.log(male ? `\n${male} prove NON riuscite` : '\nTutto come atteso')
process.exit(male ? 1 : 0)
