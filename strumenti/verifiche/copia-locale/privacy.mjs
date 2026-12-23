// Informativa privacy (migrazione 87): chi accetta, chi legge, registrazione, admin "al suo posto". Solo persone finte, solo la copia locale.
// Uso: node strumenti/verifiche/copia-locale/privacy.mjs
import { readFileSync } from 'node:fs'
import { campo, P } from './campo.mjs'

let ok = 0, ko = 0
const prova = (nome, vero, det = '') => { vero ? ok++ : ko++; console.log((vero ? '  ok   ' : '  BUCO ') + nome + (det ? ' -> ' + String(det).slice(0, 150) : '')) }
const { db, root, come, conta } = await campo()
const fa = (chi, s, p) => come(chi, s, p, true)
const V = '2026-12-23'
const stato = async (chi) => (await come(chi, 'select stato_privacy() s')).r?.[0].s
const accetta = (chi, genitore = false) => fa(chi, 'select accetta_privacy($1,$2)', [V, genitore])
await root(`update profiles set data_nascita=(oggi_roma() - interval '13 years')::date where id=$1`, [P.a1])
await root(`update profiles set data_nascita=(oggi_roma() - interval '15 years')::date where id=$1`, [P.a2])

let x = await stato('a2'); prova('chi non ha mai accettato: si chiede', x?.versione === null && x.chiedi === true, JSON.stringify(x))
x = await accetta('a2'); prova('a 15 anni accetta da solo', !x.e, x.e)
prova('e non si chiede più', (await stato('a2'))?.versione === V)
x = await accetta('a1'); prova('a 13 anni da solo no', !!x.e, x.e)
x = await accetta('a1', true); prova('a 13 anni con il genitore sì', !x.e, x.e)
prova('resta scritto che è il genitore', (await root('select da_genitore g from privacy_accettazioni where persona_id=$1', [P.a1]))[0]?.g === true)
x = await accetta('coach1'); prova('il coach accetta', !x.e, x.e)
x = await fa('a2', `select accetta_privacy('boh')`); prova('versione inventata no', !!x.e, x.e)

console.log('== LEGGERE E RITOCCARE')
prova('ognuno legge solo la sua', await conta('a2', 'privacy_accettazioni') === 1)
prova('il coach non legge quelle degli altri', await conta('coach1', 'privacy_accettazioni') === 1)
prova('chi non ha fatto l\'accesso niente', await conta('anon', 'privacy_accettazioni') === 0 && !!(await come('anon', 'select stato_privacy()')).e)
for (const [n, s] of [['cancellare', 'delete from privacy_accettazioni returning 1'], ['cambiare la data', 'update privacy_accettazioni set accettata_il=now() returning 1'],
  ['scrivere a mano', `insert into privacy_accettazioni(persona_id,versione) values('${P.a2}','2027-01-01') returning 1`]]) prova(`non si può ${n}`, !!(await fa('a2', s)).e)

console.log('== ADMIN AL SUO POSTO')
const entra = async (minuti, sql) => {
  await db.exec('begin; set local role authenticated')
  try {
    await db.query(`select set_config('request.jwt.claims',$1,true)`, [JSON.stringify({ sub: P.b1, role: 'authenticated', amr: [{ method: 'otp', timestamp: Math.floor(Date.now() / 1000) + minuti * 60 }] })])
    return (await db.query(sql)).rows[0]
  } catch (e) { return { e: e.message } } finally { await db.exec('rollback') }
}
prova('accesso normale: si chiede', (await entra(0, 'select stato_privacy() s')).s?.chiedi === true)
await root('insert into accessi_admin(admin_id,target_id) values($1,$2)', [P.a2, P.b1])
prova('entrato l\'admin: non si chiede', (await entra(1, 'select stato_privacy() s')).s?.chiedi === false)
prova('e non può accettare', !!(await entra(1, `select accetta_privacy('${V}')`)).e)
prova('il giorno dopo la persona vera sì', (await entra(1440, 'select stato_privacy() s')).s?.chiedi === true)

console.log('== REGISTRAZIONE')
const nuovo = async (meta) => (await root(`insert into auth.users(email,raw_user_meta_data) values('nuovo'||random()||'@prova.it',$1) returning id`, [JSON.stringify({ nome: 'Nuovo', cognome: 'Prova', role: 'atleta', data_nascita: '2014-01-01', ...meta })]))[0].id
const riga = async (id) => (await root('select versione, da_genitore from privacy_accettazioni where persona_id=$1', [id]))[0]
x = await riga(await nuovo({ privacy_versione: V, consenso_genitore: true })); prova('la casella del form diventa una riga', x?.versione === V && x.da_genitore, JSON.stringify(x))
const id = await nuovo({ privacy_versione: 'rotta' })
prova('una versione sbagliata non blocca l\'iscrizione', !(await riga(id)) && (await root('select 1 from profiles where id=$1', [id])).length === 1)

await db.exec(readFileSync(new URL('../../../supabase/87_privacy_accettata.sql', import.meta.url), 'utf8')) // si può rieseguire
await root('select copie.fai_copia()')
prova('la copia notturna la comprende', (await root(`select 1 from copie.istantanee where tabella='privacy_accettazioni' and quante>0`)).length === 1)

console.log(`\nTOTALE ok ${ok}, buchi ${ko}`)
process.exit(ko ? 1 : 0)
