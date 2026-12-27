// Migrazioni 100 e 101: lista d'attesa, capo società, modulo pubblico, call, codice dell'admin. Persone finte, solo la copia locale.
// Uso: node strumenti/verifiche/copia-locale/lancio.mjs   (FINO_A=99 davanti = com'era prima)
import { campo, P, S1, S2, U } from './campo.mjs'

let ok = 0, ko = 0
const prova = (nome, vero, det = '') => { vero ? ok++ : ko++; console.log((vero ? '  ok   ' : '  BUCO ') + nome + (vero ? '' : ' -> ' + JSON.stringify(det))) }
const c = await campo()
const SO = U('61')
await c.root(`insert into societa(id,nome,capo_id) values($1,'Società Uno',$2)`, [SO, P.coach2])
await c.root(`update squadre set societa_id=$1 where id=$2`, [SO, S1])
const dentro = async (id) => (await c.root(`select squadra_id from profiles where id=$1`, [id]))[0].squadra_id
const fa = (chi, s, p) => c.come(chi, s, p, true)
let x

console.log('== LISTA D\'ATTESA')
await c.root(`update auth.users set email_confirmed_at=now() where id=$1`, [P.solo])
await fa('coach1', `select attesi_importa($1,$2)`, [S1, JSON.stringify([{ nome: 'Mario', cognome: 'Rossi', email: 'solo@prova.test' }])])
x = await c.come('solo', `select * from mi_aspettano()`); prova('chi è in lista vede l\'invito', x.r?.length === 1, x)
const invito = x.r?.[0]?.id
x = await fa('a1', `select entra_da_lista($1)`, [invito]); prova('un altro non lo usa', !!x.e, x)
x = await fa('solo', `select entra_da_lista($1)`, [invito]); prova('può chiedere', !x.e, x)
prova('ma non è ancora dentro', await dentro(P.solo) === null)
x = await c.root(`select id from richieste_squadra where persona_id=$1 and stato='in_attesa'`, [P.solo]); prova('il coach ha la richiesta', x.length === 1)
prova('e l\'avviso', (await c.root(`select 1 from notifiche where destinatario_id=$1 and tipo='domanda_squadra'`, [P.coach1])).length > 0)
x = await fa('coach1', `select rispondi_domanda($1,true)`, [x[0]?.id]); prova('il coach accetta', !x.e && await dentro(P.solo) === S1, x)
prova('e in lista risulta entrato', (await c.root(`select entrato_il from atleti_attesi where id=$1`, [invito]))[0]?.entrato_il)

console.log('== CAPO SOCIETÀ E COACH')
await c.root(`insert into auth.users(id,email) values($1,'capo@prova.test')`, [U('71')])
await c.root(`update profiles set role='coach', nome='Capo' where id=$1`, [U('71')])
await c.root(`update societa set capo_id=$1 where id=$2`, [U('71'), SO])
await c.root(`select set_config('swimline.codice_ok',$1,false)`, [S1])
await c.root(`insert into coach_squadra(squadra_id,coach_id) values($1,$2),($1,$3)`, [S1, U('71'), P.attesa])
x = await fa(U('71'), `select rispondi_coach_squadra($1,$2,true)`, [S1, U('71')]); prova('il capo non approva sé stesso', !!x.e, x)
x = await fa(U('71'), `select rispondi_coach_squadra($1,$2,true)`, [S1, P.attesa]); prova('approva un altro', !x.e, x)
prova('e il primo coach lo sa', (await c.root(`select 1 from notifiche where destinatario_id=$1 and titolo='Un nuovo coach nella tua squadra'`, [P.coach1])).length === 1)

console.log('== MODULO PUBBLICO')
await fa(U('71'), `select modulo_imposta($1,true)`, [SO])
const chiave = (await c.root(`select chiave from moduli_iscrizione where societa_id=$1`, [SO]))[0]?.chiave
const invia = (o) => fa('anon', `select modulo_invia($1,$2)`, [chiave, JSON.stringify({ nome: 'Anna', cognome: 'Verdi', data_nascita: '1990-01-01', email: 'anna@prova.test', consenso: true, ...o })])
x = await invia({}); prova('una famiglia lo compila', !x.e, x)
x = await invia({ nome: 'Vai su https://evil.test', email: 'b@prova.test' }); prova('niente link nel nome', !!x.e, x)
await c.root(`update profiles set eliminato_il=now() where id=$1`, [U('71')])
x = await c.come(U('71'), `select * from iscrizioni_lista($1)`, [SO]); prova('capo con account chiuso: non legge le iscrizioni', !x.r?.length, x)
x = await c.come(U('71'), `select * from gestione_presenze($1,current_date-30,current_date)`, [S1]); prova('né le presenze', !!x.e || !x.r?.length || !x.r[0]?.gestione_presenze?.length, x)
x = await invia({ email: 'c@prova.test' }); prova('e il modulo non raccoglie più dati', !!x.e, x)

console.log('== CALL')
const posso = async (chi, ora) => (await c.root(`select posso_prenotare_call($1,$2) v`, [chi, [ora]]))[0].v
prova('nessun utente la chiama', !!(await c.come('a1', `select posso_prenotare_call('x',array['y'])`)).e && !!(await c.come('anon', `select posso_prenotare_call('x',array['y'])`)).e)
prova('due insieme sullo stesso orario: passa il primo', await posso('uno', 'g|10') === true && await posso('due', 'g|10') === false)
let passati = 0
for (let i = 0; i < 10; i++) if (await posso('tre', `h|${i}`)) passati++
prova('al massimo 6 l\'ora dallo stesso indirizzo', passati === 6, passati)

console.log('== RINFORZI (migrazione 101)')
const conClaim = async (claims, headers, sql, p = []) => {
  await c.db.exec('begin')
  try {
    await c.db.exec(`set local role ${claims.role}`)
    await c.db.query(`select set_config('request.jwt.claims',$1,true), set_config('request.headers',$2,true)`, [JSON.stringify(claims), JSON.stringify(headers)])
    const r = (await c.db.query(sql, p)).rows
    await c.db.exec('commit')
    return { r }
  } catch (e) { await c.db.exec('rollback'); return { e: e.message } }
}
const admin = (aal) => conClaim({ sub: P.admin, role: 'authenticated', aal }, {}, `select is_admin() v, (select count(*)::int from profiles) n`)
prova('admin senza codice attivato: come prima', (await admin('aal1')).r?.[0].v === true)
await c.root(`insert into auth.mfa_factors(user_id,status) values($1,'unverified')`, [P.admin])
prova('attivazione lasciata a metà: non resta fuori', (await admin('aal1')).r?.[0].v === true)
await c.root(`update auth.mfa_factors set status='verified'`)
x = await admin('aal1'); prova('codice attivato: la sola password non è admin', x.r?.[0].v === false, x)
prova('e non vede le persone', x.r?.[0].n <= 1, x)
x = await conClaim({ sub: P.admin, role: 'authenticated', aal: 'aal1' }, {}, `select admin_statistiche()`); prova('né le statistiche del Pannello', !!x.e, x)
x = await conClaim({ sub: P.admin, role: 'authenticated', aal: 'aal1' }, {}, `select count(*)::int n from gare where atleta_id<>$1`, [P.admin]); prova('né le gare degli atleti', x.r?.[0].n === 0, x)
prova('con il codice è admin', (await admin('aal2')).r?.[0].v === true)

const estraneo = (await c.root(`select u.email, p.nome, p.cognome from auth.users u join profiles p on p.id=u.id where p.squadra_id=$1 and p.role='atleta' limit 1`, [S2]))[0]
x = await c.come('coach1', `select nome,cognome from cerca_persone($1,$2)`, [estraneo.email, S1])
prova('email di un estraneo: solo le iniziali', x.r?.length === 1 && /^.\.$/.test(x.r[0].nome) && !(x.r[0].cognome || '').includes(estraneo.cognome || '???'), x)
x = await c.come('coach1', `select nome from cerca_persone($1,$2)`, [estraneo.nome.slice(0, 1) + '.', S1]); prova('e non si cerca per iniziale', !x.r?.some((r) => /^.\.$/.test(r.nome)), x)
let fermato = false
for (let i = 0; i < 45 && !fermato; i++) fermato = !!(await fa('coach1', `select * from cerca_persone($1,$2)`, [`prova${i}@prova.test`, S1])).e
prova('tante email di fila: si ferma', fermato)
x = await c.come('coach1', `select * from cerca_persone('ca',$1)`, [S1]); prova('ma i suoi atleti li trova sempre', x.r?.length > 0, x)

await c.root(`insert into impostazioni_squadra(squadra_id,permessi_coach) values($1,'{"c_persone":false}') on conflict (squadra_id) do update set permessi_coach='{"c_persone":false}'`, [S1])
x = await c.come('coach1', `select togli_da_squadra($1)`, [P.a1]); prova('persone spente: il coach non toglie', !!x.e, x)
x = await c.come('coach1', `select chiedi_ingresso($1,$2)`, [P.solo, S1]); prova('né invita', !!x.e, x)
x = await c.come('coach1', `select togli_e_cancella_attivita($1,$2)`, [P.a1, S1]); prova('né cancella le attività', !!x.e, x)
await c.root(`update impostazioni_squadra set permessi_coach='{}' where squadra_id=$1`, [S1])
x = await c.come('coach1', `select togli_da_squadra($1)`, [P.a1]); prova('riaccese: può di nuovo', !x.e, x)

x = await fa('coach1', `select attesi_importa($1,$2) n`, [S1, JSON.stringify([{ nome: 'Luca', cognome: 'Bianchi', email: 'mamma@prova.test' }, { nome: 'Sara', cognome: 'Bianchi', email: 'mamma@prova.test' }, { nome: 'LUCA', cognome: 'Bianchi', email: 'mamma@prova.test' }])])
prova('due fratelli, una email: restano due, il doppione no', x.r?.[0].n === 2, x)
await c.root(`insert into auth.users(id,email,email_confirmed_at) values($1,'mamma@prova.test',now())`, [U('72')])
await c.root(`update profiles set role='atleta', nome='Sara', squadra_id=null where id=$1`, [U('72')])
x = await c.come(U('72'), `select * from mi_aspettano()`)
prova('un invito solo, quello con il suo nome', x.r?.length === 1 && (await c.root(`select nome from atleti_attesi where id=$1`, [x.r[0].id]))[0].nome === 'Sara', x)
await fa(U('72'), `select entra_da_lista($1)`, [x.r?.[0]?.id])
x = await c.come(U('72'), `select * from mi_aspettano()`); prova('dopo la richiesta non compare quello del fratello', x.r?.length === 0, x)

await c.root(`update profiles set eliminato_il=null where id=$1`, [U('71')])
const modulo = (n, ip, altro = {}) => conClaim({ role: 'anon' }, ip ? { 'x-forwarded-for': ip + ', 10.0.0.1' } : {}, `select modulo_invia($1,$2)`,
  [chiave, JSON.stringify({ nome: 'Robot', cognome: 'Uno', data_nascita: '1990-01-01', email: `r${n}@prova.test`, consenso: true, ...altro })])
let presi = 0
for (let i = 0; i < 12; i++) if (!(await modulo(i, '1.2.3.4')).e) presi++
prova('modulo: al massimo 8 l\'ora dallo stesso indirizzo', presi === 8, presi)
x = await modulo(50, '5.6.7.8'); prova('un\'altra famiglia passa', !x.e, x)
await modulo(60, '5.6.7.9', { sito: 'http://robot' })
prova('casella nascosta piena: non si salva niente', (await c.root(`select 1 from iscrizioni where email='r60@prova.test'`)).length === 0)
for (const f of ['troppo_spesso(\'x\',1,interval \'1 hour\')', 'impronta_indirizzo()', `gestisco_persone('${S1}')`]) prova(`non si chiama da fuori: ${f.split('(')[0]}`, !!(await c.come('a1', `select ${f}`)).e && !!(await c.come('anon', `select ${f}`)).e)

console.log(`\nTOTALE ok ${ok}, buchi ${ko}`)
await c.db.close()
if (ko) process.exitCode = 1
