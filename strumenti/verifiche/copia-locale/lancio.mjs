// Migrazione 100: lista d'attesa, capo società, modulo pubblico, call. Persone finte, solo la copia locale.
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

console.log(`\nTOTALE ok ${ok}, buchi ${ko}`)
await c.db.close()
if (ko) process.exitCode = 1
