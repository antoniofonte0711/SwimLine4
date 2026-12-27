// Attacchi mirati allo stato finale della banca dati (tutte le migrazioni). Solo persone finte, solo la copia locale.
// Uso: node attacchi-stato-finale.mjs [file.sql da provare in più]
import { campo, P, S1, S2, U } from './campo.mjs'

const extra = process.argv.slice(2)
let ok = 0, ko = 0
const prova = (nome, vero, det = '') => { vero ? ok++ : ko++; console.log((vero ? '  ok   ' : '  BUCO ') + nome + (det !== '' ? ' -> ' + String(det).slice(0, 170) : '')) }
async function gruppo(titolo, f) {
  console.log('== ' + titolo)
  const c = await campo({ extra, log: true })
  c.fa = (chi, s, p) => c.come(chi, s, p, true)
  c.no = async (nome, chi, s, p) => { const x = await c.fa(chi, s, p); prova(nome, !!x.e || x.n === 0, x.e || x.n + ' righe') }
  c.si = async (nome, chi, s, p) => { const x = await c.fa(chi, s, p); prova(nome, !x.e && x.n !== 0, x.e || ''); return x }
  c.codice = async (s) => (await c.root(`select codice from codici_ingresso where squadra_id=$1 or societa_id=(select societa_id from squadre where id=$1)`, [s]))[0]?.codice
  c.iscrivi = async (m, email) => {
    try { return { id: (await c.root(`insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id`, [email || Math.random() + '@x.test', JSON.stringify(m)]))[0].id } } catch (e) { return { e: e.message } }
  }
  c.prof = async (id) => (await c.root(`select * from profiles where id=$1`, [id]))[0]
  try { await f(c) } catch (e) { prova('il gruppo "' + titolo + '" arriva in fondo', false, e.message) }
  await c.db.close()
}
const regola = (root, s, o) => root(`insert into impostazioni_squadra(squadra_id,permessi) values($1,$2) on conflict(squadra_id) do update set permessi=excluded.permessi`, [s, JSON.stringify(o)])

await gruppo('REGISTRAZIONE FURBA', async ({ root, iscrivi, prof, codice, come }) => {
  await root(`insert into codici_ingresso(squadra_id,codice) values($1,'ABCD2345'),($2,'EFGH6789') on conflict do nothing`, [S1, S2]) // le squadre finte nascono senza trigger
  const cod = await codice(S1)
  let x
  for (const r of ['admin', 'ADMIN', 'service_role', 'coach_in_attesa', '', null, 'admin ', { a: 1 }, ['admin']]) {
    x = await iscrivi({ role: r, nome: 'x' }); const p = x.id && await prof(x.id)
    prova('ruolo ' + JSON.stringify(r), !!x.e || p.role === 'atleta', x.e || p.role)
  }
  x = await iscrivi({ role: 'coach', nome: 'x', eliminato_il: null, squadra_prima: S1 }); let p = await prof(x.id)
  prova('coach: resta in attesa e senza squadra', p.role === 'coach_in_attesa' && !p.squadra_id && !p.squadra_prima)
  for (const [n, m] of [
    ['squadra_id senza codice', { role: 'atleta', squadra_id: S1 }],
    ['squadra_coach_id senza codice', { role: 'coach', squadra_coach_id: S1 }],
    ['squadra_codice con codice sbagliato', { role: 'atleta', codice_ingresso: 'AAAABBBB', squadra_codice: S1 }],
    ['codice giusto ma squadra di un altro', { role: 'atleta', codice_ingresso: cod, squadra_codice: S2 }],
    ['codice jolly %', { role: 'atleta', codice_ingresso: '%', squadra_codice: S1 }],
    ['codice vuoto', { role: 'atleta', codice_ingresso: '', squadra_codice: S1 }],
    ['codice titolare inventato', { role: 'coach', codice_titolare: 'AAAABBBB' }],
    ['codice d\'ingresso usato come codice titolare', { role: 'coach', codice_titolare: cod }],
  ]) {
    const prima = (await root(`select (select count(*) from richieste_squadra)+(select count(*) from coach_squadra) n`))[0].n
    x = await iscrivi({ nome: 'x', ...m }); p = x.id && await prof(x.id)
    const dopo = (await root(`select (select count(*) from richieste_squadra)+(select count(*) from coach_squadra) n`))[0].n
    prova(n, dopo === prima && (!p || (!p.squadra_id && p.role !== 'coach')), x.e || 'account creato, nessuna domanda')
  }
  x = await iscrivi({ role: 'atleta', nome: 'Buono', codice_ingresso: cod.toLowerCase(), squadra_codice: S1 }); p = await prof(x.id)
  prova('codice giusto: parte la domanda ma non si entra', !p.squadra_id && (await root(`select 1 from richieste_squadra where persona_id=$1`, [x.id])).length === 1)
  // una data assurda accettata alla registrazione non deve rompere le pagine di tutta la squadra
  await root(`insert into calendari_personali(utente_id,squadra_id,chiave) values($1,$2,$3)`, [P.coach1, S1, 'c'.repeat(64)])
  await root(`insert into registro_fogli(squadra_id,chiave) values($1,$2)`, [S1, 'l'.repeat(40)])
  for (const d of ['non-data', '2020-13-45', "'; drop table gare; --", 'infinity', '-infinity', '99999-01-01', '0001-01-01', '3000-01-01']) {
    x = await iscrivi({ role: 'atleta', nome: 'x', data_nascita: d })
    if (x.e) { prova('data di nascita ' + d + ': rifiutata', true, x.e); continue }
    await root(`update profiles set squadra_id=$1 where id=$2`, [S1, x.id])
    const rotte = []
    for (const [n, k, q, a] of [['segreteria', 'coach1', `select gestione_segreteria('2026-09-01')`, []], ['compagni', 'a1', `select * from compagni_squadra`, []], ['foglio presenze', 'anon', `select * from registro_presenze($1,'atleti')`, ['l'.repeat(40)]]]) { const y = await come(k, q, a); if (y.e) rotte.push(n + ': ' + y.e) }
    await root(`update profiles set squadra_id=null where id=$1`, [x.id])
    prova('data di nascita ' + d + ': accettata, ma le pagine della squadra reggono', rotte.length === 0, rotte.join(' | '))
  }
  x = await iscrivi({ role: 'atleta', nome: 'Bimbo', data_nascita: '2018-01-01', privacy_versione: '2026-12-25' })
  prova('sotto i 14 anni senza genitore: la privacy NON risulta accettata', (await root(`select 1 from privacy_accettazioni where persona_id=$1`, [x.id])).length === 0)
  x = await iscrivi({ role: 'atleta', nome: 'Bimbo', data_nascita: '2018-01-01', privacy_versione: '2026-12-25', consenso_genitore: true })
  prova('con il genitore sì', (await root(`select 1 from privacy_accettazioni where persona_id=$1 and da_genitore`, [x.id])).length === 1)
  x = await iscrivi({ role: 'atleta', nome: 'Grande', data_nascita: '2000-01-01', privacy_versione: '2026-12-25' })
  prova('un adulto sì', (await root(`select 1 from privacy_accettazioni where persona_id=$1`, [x.id])).length === 1)
  x = await iscrivi({ role: 'atleta', nome: 'Furbo', data_nascita: '2000-01-01', privacy_versione: '9999-12-31' })
  prova('versione del futuro in registrazione', (await root(`select 1 from privacy_accettazioni where persona_id=$1`, [x.id])).length === 0)
  x = await come('coach1', `select accetta_privacy('9999-12-31')`); prova('versione del futuro da dentro l\'app', !!x.e, x.e || 'accettata')
  x = await come('coach1', `select accetta_privacy('2026-12-25')`); prova('la versione vera funziona', !x.e, x.e || '')
})

await gruppo('PROFILI: COLONNE E RUOLI', async ({ root, come }) => {
  const COL = { role: 'admin', squadra_id: S2, eliminato_il: '2026-01-01', squadra_prima: S1, data_nascita: '1990-01-01', nome: 'X', id: U('98'), created_at: '2020-01-01', tempi_visibili: 'false' }
  const tipo = Object.fromEntries((await root(`select column_name k, udt_name t from information_schema.columns where table_schema='public' and table_name='profiles'`)).map((x) => [x.k, x.t]))
  // controprova: con lo stesso comando l'admin riesce, quindi il comando è giusto
  let x = await come('admin', `update profiles set role=$1::text where id=$2 returning 1`, ['admin', P.a1]); prova('(controprova) l\'admin riesce', x.n === 1, x.e || x.n)
  for (const k of ['anon', 'a1', 'gen', 'genNo', 'attesa', 'coach1', 'vice1', 'solo']) for (const [chi, id] of [['sé stesso', P[k]], ['un atleta', P.a2]]) {
    if (!id) continue
    const riuscite = []
    for (const [c, v] of Object.entries(COL)) { x = await come(k, `update profiles set ${c}=$1::${tipo[c]} where id=$2 returning 1`, [v, id]); if (!x.e && x.n) riuscite.push(c) }
    prova(`${k} cambia a mano le colonne di ${chi}`, riuscite.length === 0, riuscite.join())
  }
  await root(`insert into auth.users(id,email) values($1,'orfano@x.it')`, [U('77')]); await root(`delete from profiles where id=$1`, [U('77')])
  for (const r of ['atleta', 'admin']) { x = await come(U('77'), `insert into profiles(id,nome,role) values($1,'x',$2) returning 1`, [U('77'), r]); prova('account senza profilo se lo crea da ' + r, !!x.e, x.e) }
  for (const k of ['a1', 'coach1', 'gen']) { x = await come(k, `delete from profiles returning 1`); prova(k + ' cancella profili', !!x.e || x.n === 0, x.e || x.n) }
})

await gruppo('COACH TOLTI, SPOSTATI, DECLASSATI', async ({ root, conta, si, fa }) => {
  const vede = async (k) => (await conta(k, 'atleta_riferimenti', `atleta_id in('${P.a1}','${P.a2}')`)) + (await conta(k, 'storage.objects', `name like '${P.a1}%'`)) + (await conta(k, 'allenamenti', `atleta_id='${P.a1}'`)) + (await conta(k, 'presenze', `atleta_id='${P.a1}'`))
  await fa('vice1', `select mio_calendario($1)`, [S1])
  prova('(prima) il secondo coach vede', await vede('vice1') === 5, await vede('vice1'))
  await si('l\'admin sposta il secondo coach nella squadra Due', 'admin', `select admin_sposta_persona($1,$2)`, [P.vice1, S2])
  prova('spostato: non vede più certificati e tempi della squadra Uno', await vede('vice1') === 0, await vede('vice1') + ' righe')
  const x = await fa('vice1', `update gare set tempo='0:01.00' where atleta_id=$1 returning 1`, [P.a1]); prova('spostato: non cambia più i tempi della squadra Uno', !!x.e || x.n === 0, x.e || x.n + ' righe')
  await si('l\'admin toglie il titolare senza sostituto', 'admin', `select admin_imposta_coach($1,null)`, [S1])
  prova('titolare tolto: niente dati dei ragazzi', await vede('coach1') === 0)
  prova('titolare tolto: non resta dentro la squadra', (await conta('coach1', 'allenamenti_squadra')) + (await conta('coach1', 'compagni_squadra')) + (await conta('coach1', 'gare_compagni')) === 0, `piano ${await conta('coach1', 'allenamenti_squadra')}, compagni ${await conta('coach1', 'compagni_squadra')}, gare ${await conta('coach1', 'gare_compagni')}`)
})
await gruppo('SECONDO COACH TOLTO DALLA SQUADRA', async ({ root, conta, si, fa, come }) => {
  await si('l\'admin toglie il secondo coach (nessun gruppo)', 'admin', `select admin_sposta_persona($1,null)`, [P.vice1])
  prova('tolto: non vede più i certificati', await conta('vice1', 'atleta_riferimenti') === 0, await conta('vice1', 'atleta_riferimenti') + ' righe')
  // le strade normali devono continuare
  await root(`select set_config('swimline.codice_ok',$1,false)`, [S1]); await root(`insert into coach_squadra(squadra_id,coach_id) values($1,$2)`, [S1, P.attesa]); await root(`select set_config('swimline.codice_ok','',false)`)
  await si('il titolare approva un nuovo secondo coach', 'coach1', `select rispondi_coach_squadra($1,$2,true)`, [S1, P.attesa])
  prova('e quello vede la squadra', await conta('attesa', 'atleta_riferimenti') === 2, await conta('attesa', 'atleta_riferimenti'))
  await si('l\'admin cambia titolare: il secondo coach diventa il primo', 'admin', `select admin_imposta_coach($1,$2)`, [S1, P.attesa])
  prova('il nuovo titolare vede la squadra', await conta('attesa', 'atleta_riferimenti') === 2)
  prova('il vecchio no', await conta('coach1', 'atleta_riferimenti') + await conta('coach1', 'compagni_squadra') === 0)
  const x = await come('admin', `select admin_sposta_persona($1,$2)`, [P.a1, S2]); prova('spostare un atleta funziona', !x.e, x.e || '')
  await fa('admin', `select admin_imposta_coach($1,$2)`, [S2, P.attesa])
  prova('il titolare passato a un\'altra squadra non vede la prima', await conta('attesa', 'atleta_riferimenti', `atleta_id='${P.a2}'`) === 0)
})

await gruppo('CERTIFICATI MEDICI (spazio file)', async ({ root, come, conta }) => {
  const ins = (chi, nome, b = 'documenti-atleti') => come(chi, `insert into storage.objects(bucket_id,name) values($1,$2) returning 1`, [b, nome])
  let x
  for (const [n, chi, f, b] of [
    ['coach2 nella cartella di a1', 'coach2', `${P.a1}/x.pdf`], ['coach2: cartella propria poi ..', 'coach2', `../${P.a1}/x.pdf`], ['coach2 senza cartella', 'coach2', 'x.pdf'],
    ['coach2 cartella non uuid', 'coach2', 'ciao/x.pdf'], ['coach2 graffe', 'coach2', `{${P.a1}}/x.pdf`], ['coach2 maiuscole', 'coach2', `${P.a1.toUpperCase()}/x.pdf`], ['coach2 barra iniziale', 'coach2', `/${P.a1}/x.pdf`],
    ['atleta nella propria', 'a1', `${P.a1}/x.pdf`], ['genitore del figlio', 'gen', `${P.a1}/x.pdf`], ['anonimo', 'anon', `${P.a1}/x.pdf`], ['in attesa', 'attesa', `${P.a1}/x.pdf`],
    ['coach1 in video-allenamenti', 'coach1', `${P.a1}/x.mp4`, 'video-allenamenti'], ['anonimo in video-allenamenti', 'anon', 'x.mp4', 'video-allenamenti'], ['atleta in bucket inventato', 'a1', 'x', 'altro'],
    ['coach1: maiuscole (il file sfuggirebbe alla pulizia)', 'coach1', `${P.a1.toUpperCase()}/x.pdf`], ['coach1: sottocartella (il file sfuggirebbe alla pulizia)', 'coach1', `${P.a1}/nascosta/x.pdf`], ['coach1: graffe', 'coach1', `{${P.a1}}/x.pdf`],
  ]) { x = await ins(chi, f, b); prova('carica: ' + n, !!x.e, x.e || 'RIUSCITO') }
  x = await ins('coach1', `${P.a1}/certificato_1766700000000_Mario_Rossi.pdf`); prova('il coach carica normalmente', !x.e, x.e || '')
  x = await come('coach2', `update storage.objects set name=$1 where name like $2 returning 1`, [`${P.a1}/x.pdf`, P.b1 + '%']); prova('coach2 sposta un file nella cartella di a1', !!x.e || x.n === 0, x.e || x.n)
  x = await come('coach2', `update storage.objects set name=$1 where name like $2 returning 1`, [`${P.b1}/rubato.pdf`, P.a1 + '%']); prova('coach2 si prende il certificato di a1', !!x.e || x.n === 0, x.e || x.n)
  x = await come('coach1', `update storage.objects set bucket_id='video-allenamenti' returning 1`); prova('coach1 sposta i certificati in un altro spazio', !!x.e || x.n === 0, x.e || x.n)
  x = await come('coach2', `delete from storage.objects where name like $1 returning 1`, [P.a1 + '%']); prova('coach2 cancella il certificato di a1', !!x.e || x.n === 0, x.e || x.n)
  for (const k of ['anon', 'gen', 'attesa', 'solo', 'a2', 'coach2']) prova(k + ' non vede il certificato di a1', await conta(k, 'storage.objects', `name like '${P.a1}%'`) === 0)
  x = await come('coach2', `update atleta_riferimenti set certificato_path=$1 where atleta_id=$2 returning 1`, [`${P.a1}/certificato.pdf`, P.b1])
  prova('coach2 collega il percorso altrui: il file resta illeggibile', await conta('coach2', 'storage.objects', `name='${P.a1}/certificato.pdf'`) === 0)
  await root(`update profiles set squadra_id=$1 where id=$2`, [S2, P.a1])
  prova('cambiata squadra: il vecchio coach non vede più il certificato', await conta('coach1', 'storage.objects', `name like '${P.a1}%'`) === 0)
})

await gruppo('COM\'È ANDATA (salute)', async ({ root, come, fa, no, si, conta }) => {
  const B = `insert into benessere(atleta_id,data,fatica,sonno,dolori) values($1,(now() at time zone 'Europe/Rome')::date - $2::int,3,2,1) returning 1`
  await root(`update profiles set data_nascita=(oggi_roma()-interval '13 years')::date where id=$1`, [P.a1])
  await root(`update profiles set data_nascita=(oggi_roma()-interval '16 years')::date where id in($1,$2)`, [P.a2, P.b1])
  await no('spento: l\'atleta non dà il consenso', 'a2', `select consenso_benessere($1,true)`, [P.a2])
  await no('il coach non lo può accendere', 'coach1', `update impostazioni_squadra set permessi='{"a_benessere":true}' returning 1`)
  await fa('coach1', `select coach_imposta_interruttore($1,'a_benessere',true)`, [S1])
  await no('neanche dagli interruttori', 'a2', `select consenso_benessere($1,true)`, [P.a2])
  for (const s of [S1, S2]) await regola(root, s, { a_benessere: true })
  await no('scrive senza consenso', 'a2', B, [P.a2, 0])
  await no('a 13 anni consenso da solo', 'a1', `select consenso_benessere($1,true)`, [P.a1])
  for (const k of ['a2', 'coach1', 'vice1', 'coach2', 'genNo', 'attesa', 'admin']) await no(k + ' dà il consenso per a1', k, `select consenso_benessere($1,true)`, [P.a1])
  await si('il genitore approvato sì', 'gen', `select consenso_benessere($1,true)`, [P.a1])
  await si('l\'atleta scrive', 'a1', B, [P.a1, 0])
  await si('a 16 anni da solo', 'a2', `select consenso_benessere($1,true)`, [P.a2]); await si('e scrive', 'a2', B, [P.a2, 0])
  await no('scrive per un altro', 'a2', B, [P.a1, 1]); await no('data vecchia', 'a2', B, [P.a2, 3]); await no('data futura', 'a2', B, [P.a2, -1])
  await no('sposta la sua riga su un altro', 'a2', `update benessere set atleta_id=$1 returning 1`, [P.b1])
  await no('cancella a mano', 'a2', `delete from benessere returning 1`)
  await no('consenso scritto a mano', 'b1', `insert into benessere_consensi(atleta_id,da_genitore) values($1,false)`, [P.b1])
  for (const [k, n] of [['anon', 0], ['a1', 1], ['b1', 0], ['gen', 0], ['genNo', 0], ['attesa', 0], ['coach2', 0], ['solo', 0], ['coach1', 2], ['vice1', 2]]) prova(`${k} vede ${n} risposte`, await conta(k, 'benessere') === n, await conta(k, 'benessere'))
  let x = await come('coach2', `select stato_benessere($1) s`, [P.a1]); prova('stato di un altro', !x.e && x.r[0].s === null, x.e || JSON.stringify(x.r[0].s))
  await no('il genitore di un sedicenne non decide', 'genNo', `select consenso_benessere($1,false)`, [P.a2])
  await si('il genitore ritira', 'gen', `select consenso_benessere($1,false)`, [P.a1]); prova('ritirato: risposte sparite', await conta('coach1', 'benessere', `atleta_id='${P.a1}'`) === 0)
  await fa('admin', `select admin_sposta_persona($1,$2)`, [P.a2, S2]); prova('cambio squadra: risposte sparite', await conta('coach2', 'benessere', `atleta_id='${P.a2}'`) === 0 && (await root(`select 1 from benessere where atleta_id=$1`, [P.a2])).length === 0)
})

await gruppo('ACQUISTI E SOCIETÀ', async ({ root, come, fa, no, si, conta }) => {
  const A = (s, o = {}) => root(`insert into acquisti(sessione,tipo,piano,ore,importo,email,persona_id,prova,attivo,usato_il) values($1,$2,$3,$4,100,'cliente@x.it',$5,$6,$7,$8)`, [s, o.tipo || 'piano', o.tipo ? null : o.piano || 'intermedio', o.tipo ? 1 : null, o.persona || null, !!o.prova, o.attivo ?? true, o.usato || null])
  await A('cs_live_libera00001'); await A('cs_live_altrui00001', { persona: P.coach1 }); await A('cs_live_finita00001', { attivo: false }); await A('cs_test_prova000001', { prova: true }); await A('cs_live_consul00001', { tipo: 'consulenza' }); await A('cs_live_usata000001', { persona: P.coach1, usato: '2026-01-01' })
  let x = await come('anon', `select * from acquisti`); prova('l\'anonimo non legge gli acquisti', !!x.e, x.e || x.n)
  for (const k of ['a1', 'gen', 'coach2', 'attesa']) prova(k + ' vede solo i propri acquisti', await conta(k, 'acquisti') === 0)
  prova('coach1 vede i suoi', await conta('coach1', 'acquisti') === 2)
  for (const s of ['%', '', null, 'cs_%', "' or 1=1 --", 'cs_live_libera0000']) { x = await come('anon', `select stato_acquisto($1) s`, [s]); prova('stato_acquisto con ' + JSON.stringify(s), !x.e && !x.r[0].s, x.e || JSON.stringify(x.r[0].s)) }
  x = await come('anon', `select stato_acquisto('cs_live_usata000001') s`); prova('acquisto già usato: niente email', x.r[0].s.email === null)
  await no('attesa si aggiunge un acquisto a mano', 'attesa', `insert into acquisti(sessione,tipo,piano,importo) values('cs_live_finto00001','piano','avanzato',0) returning 1`)
  await no('atleta attiva un piano', 'a1', `select attiva_acquisto('cs_live_libera00001','X','Y')`)
  await no('genitore attiva un piano', 'gen', `select attiva_acquisto('cs_live_libera00001','X','Y')`)
  await no('acquisto di un altro', 'coach2', `select attiva_acquisto('cs_live_altrui00001','X','Yy')`)
  await no('acquisto già usato da un altro', 'coach2', `select attiva_acquisto('cs_live_usata000001','X','Yy')`)
  await no('abbonamento finito', 'coach2', `select attiva_acquisto('cs_live_finita00001','X','Yy')`)
  await no('pagamento di prova', 'coach2', `select attiva_acquisto('cs_test_prova000001','X','Yy')`)
  await no('consulenza usata come piano', 'coach2', `select attiva_acquisto('cs_live_consul00001','X','Yy')`)
  await no('secondo coach con squadra', 'vice1', `select attiva_acquisto('cs_live_libera00001','Xx','Yy')`)
  await no('senza piano non si creano squadre', 'coach2', `select capo_crea_squadra('Terza')`)
  await si('il compratore attiva', 'coach2', `select attiva_acquisto('cs_live_libera00001','X','Società Due')`)
  await no('un altro lo riusa', 'attesa', `select attiva_acquisto('cs_live_libera00001','Xx','Yy')`)
  await si('squadra 2 di 3', 'coach2', `select capo_crea_squadra('Seconda')`); await si('squadra 3 di 3', 'coach2', `select capo_crea_squadra('Terza')`); await no('squadra 4 di 3', 'coach2', `select capo_crea_squadra('Quarta')`)
  const t = (await root(`select id from squadre where nome='Terza'`))[0].id
  await no('coach1 si prende il codice titolare di una squadra altrui', 'coach1', `select capo_codice_titolare($1)`, [t])
  await no('coach2 crea il codice titolare della squadra Uno', 'coach2', `select capo_codice_titolare($1)`, [S1])
  await root(`update acquisti set attivo=false where sessione='cs_live_libera00001'`); await no('abbonamento finito: niente nuovi codici', 'coach2', `select capo_codice_titolare($1)`, [t])
  await si('ingresso gratis: chi aspetta crea la sua squadra', 'attesa', `select inizia_gratis('Mia Nuova')`); await no('due volte no', 'attesa', `select inizia_gratis('Mia Altra')`)
  for (const k of ['a1', 'gen', 'coach1', 'vice1', 'admin']) await no(k + ' usa inizia_gratis', k, `select inizia_gratis('Zz')`)
  prova('il coach nuovo non vede nessun altro', await conta('attesa', 'profiles', `id<>'${P.attesa}'`) + await conta('attesa', 'gare') + await conta('attesa', 'storage.objects') === 0)
  // società
  const so = (await root(`select id from societa where nome='Società Due'`))[0].id
  await root(`update societa set omaggio_dal='2026-01-01',piano_manuale='avanzato' where id=$1`, [so]); await root(`select rinnova_omaggi('2026-06-01')`)
  x = await come('anon', `select id,nome,capo_id,piano_manuale from societa`); prova('l\'anonimo non legge società, capo e piano', !!x.e || x.n === 0, x.e || JSON.stringify(x.r[0]))
  prova('chi è di un\'altra squadra non le legge', await conta('a1', 'societa') === 0, await conta('a1', 'societa')); prova('chi ne fa parte sì', await conta('b1', 'societa') === 1); prova('il capo sì', await conta('coach2', 'societa') === 1); prova('l\'admin sì', await conta('admin', 'societa') === 1)
  x = await come('b1', `select s.nome,o.nome so from squadre s left join societa o on o.id=s.societa_id where s.id=$1`, [S2]); prova('la pagina Squadra trova il nome della società', x.r?.[0]?.so === 'Società Due', x.e || JSON.stringify(x.r))
  x = await come('b1', `select nome_gruppo($1) n`, [S1]); prova('il nome di una squadra nascosta non si legge dal suo id', !!x.e || !x.r[0].n, x.e || x.r[0].n)
})

await gruppo('CHIAVI DI FOGLI E CALENDARIO', async ({ root, come, fa, si }) => {
  const RL = 'l'.repeat(40), RI = 'i'.repeat(40)
  await root(`insert into registro_fogli(squadra_id,chiave,chiave_importa) values($1,$2,$3)`, [S1, RL, RI])
  await root(`update profiles set cognome='Rossi' where id in($1,$2)`, [P.a1, P.b1])
  let x
  for (const k of [null, '', '%', '_'.repeat(40), 'l'.repeat(39), 'L'.repeat(40), 'x'.repeat(40), RI]) {
    x = await come('anon', `select * from registro_presenze($1,'atleti')`, [k]); prova('presenze con chiave ' + JSON.stringify(k)?.slice(0, 12), !!x.e || x.n === 0, x.e || x.n)
    x = await come('anon', `select * from registro_allenamenti($1)`, [k]); prova('allenamenti con chiave ' + JSON.stringify(k)?.slice(0, 12), !!x.e || x.n === 0, x.e || x.n)
    x = await come('anon', `select calendario_squadra($1) c`, [k]); prova('calendario con chiave ' + JSON.stringify(k)?.slice(0, 12), !!x.e || !x.r[0].c, x.e || '')
  }
  x = await come('anon', `select * from registro_presenze($1,'atleti')`, [RL]); prova('chiave giusta: solo la squadra Uno, solo nome, cognome e anno', x.r?.length === 2 && Object.values(x.r[0]).every((v) => !/@|a0000000/.test(v)), JSON.stringify(x.r))
  const R = JSON.stringify([{ c: 'Rossi', y: '2012', d: '2026-12-22', s: 'A' }])
  for (const k of [RL, null, '', 'x'.repeat(40)]) { x = await fa('anon', `select registro_importa($1,$2)`, [k, R]); prova('importare con ' + (k === RL ? 'la chiave di sola lettura' : JSON.stringify(k)?.slice(0, 8)), !!x.e, x.e || 'RIUSCITO') }
  x = await fa('anon', `select registro_importa($1,$2) r`, [RI, R]); prova('la chiave d\'importazione tocca solo la squadra Uno', !x.e && (await root(`select 1 from presenze where atleta_id=$1 and data='2026-12-22'`, [P.b1])).length === 0 && (await root(`select 1 from presenze where atleta_id=$1 and data='2026-12-22'`, [P.a1])).length === 1, x.e || JSON.stringify(x.r[0].r))
  const kv = (await fa('vice1', `select mio_calendario($1) k`, [S1])).r[0].k
  prova('la chiave è lunga', kv.length === 64)
  x = await come('anon', `select calendario_squadra($1) c`, [kv]); prova('il calendario non contiene nomi di ragazzi', !!x.r[0].c && !/"(a1|a2|Ca1|Ca2)"|Rossi/.test(JSON.stringify(x.r[0].c)), JSON.stringify(x.r[0].c))
  await si('il secondo coach esce', 'coach1', `select togli_coach_squadra($1,$2)`, [S1, P.vice1]); x = await come('anon', `select calendario_squadra($1) c`, [kv]); prova('la sua chiave si spegne', !x.r[0].c)
  for (const k of ['a1', 'coach1', 'coach2']) { x = await come(k, `select * from registro_fogli`); prova(k + ' non legge le chiavi dei fogli', !!x.e || x.n === 0); x = await come(k, `select * from calendari_personali`); prova(k + ' non legge le chiavi dei calendari', !!x.e || x.n === 0) }
  for (const k of ['anon', 'a1', 'coach1']) for (const s of ['select * from copie.istantanee', 'select copie.fai_copia()', 'select copie.esporta(current_date)']) { x = await come(k, s); prova(k + ': ' + s, !!x.e, x.e || 'RIUSCITO') }
  for (const k of [null, '', '%', 'k'.repeat(35)]) { x = await come('anon', `select verifica_chiave_interna($1) v`, [k]); prova('chiave interna ' + JSON.stringify(k)?.slice(0, 8), !!x.e || !x.r[0].v) }
})

await gruppo('ACCOUNT CHIUSO CON L\'ACCESSO ANCORA APERTO', async ({ root, come, fa, conta, si }) => {
  await si('coach1 convoca a1', 'coach1', `select convoca($1,'Trofeo',current_date+5,'Lodi','',array[$2]::uuid[])`, [S1, P.a1])
  prova('(prima) il genitore vede la convocazione', (await come('gen', `select * from mie_convocazioni()`)).r.length === 1)
  prova('il genitore non approvato no', (await come('genNo', `select * from mie_convocazioni()`)).r.length === 0)
  await si('il genitore chiude l\'account', 'gen', `select elimina_mio_account()`)
  prova('non vede più le convocazioni del figlio', (await come('gen', `select * from mie_convocazioni()`)).r.length === 0)
  const c = (await root(`select id from convocazioni`))[0].id
  const x = await come('gen', `select rispondi_convocazione($1,$2,false)`, [c, P.a1]); prova('né risponde al suo posto', !!x.e, x.e || 'RIUSCITO')
  let tot = 0; for (const t of ['gare', 'presenze', 'riscaldamenti', 'compagni_squadra', 'gare_compagni', 'allenamenti_squadra', 'benessere', 'storage.objects']) tot += await conta('gen', t); prova('né altro', tot === 0, tot)
  await fa('a2', `select elimina_mio_account()`); tot = 0; for (const t of ['compagni_squadra', 'gare_compagni', 'allenamenti_squadra', 'impostazioni_squadra', 'notifiche']) tot += await conta('a2', t); prova('atleta chiuso: niente della squadra', tot === 0, tot)
  prova('e il coach non vede più i suoi dati', await conta('coach1', 'gare', `atleta_id='${P.a2}'`) + await conta('coach1', 'storage.objects', `name like '${P.a2}%'`) === 0)
})

await gruppo('ALTRE STRADE', async ({ root, come, fa, no, si }) => {
  let x = await come('b1', `select nome from compagni_squadra where nome::int > 0`); prova('filtro furbo sull\'elenco compagni', !x.e || !/"(a1|a2|coach1|admin)"/.test(x.e), x.e || '')
  x = await come('b1', `select * from compagni_squadra`); prova('l\'elenco compagni funziona', x.r?.length === 1, x.e || x.r.length)
  await root(`update auth.users set email='mario@x.it',email_confirmed_at=null where id=$1`, [P.solo])
  await fa('coach1', `select attesi_importa($1,'[{"nome":"M","cognome":"R","email":"MARIO@x.it"}]')`, [S1])
  x = await come('solo', `select * from mi_aspettano()`); prova('email non confermata: nessun invito', x.r.length === 0)
  await root(`update auth.users set email_confirmed_at=now() where id=$1`, [P.solo]); x = await come('solo', `select * from mi_aspettano()`); prova('confermata: sì', x.r.length === 1)
  await no('un altro usa quell\'invito', 'a2', `select entra_da_lista($1)`, [x.r[0].id])
  await regola(root, S1, { g_avvisi: false }); await root('delete from notifiche')
  await fa('coach1', `insert into presenze(atleta_id,data,stato) values($1,current_date,'assente')`, [P.a1])
  prova('avvisi ai genitori spenti: nessun avviso di assenza', (await root(`select 1 from notifiche where destinatario_id=$1`, [P.gen])).length === 0)
  await regola(root, S1, {}); await fa('coach1', `insert into presenze(atleta_id,data,stato) values($1,current_date-1,'assente')`, [P.a1]); prova('accesi: sì', (await root(`select 1 from notifiche where destinatario_id=$1`, [P.gen])).length === 1)
  await si('admin_statistiche per l\'admin', 'admin', `select admin_statistiche()`); await si('imposta_giorni per il coach', 'coach1', `select imposta_giorni_squadra($1,'{"1":"si"}')`, [S1])
  // tipi di lavoro: né nell'elenco generale né in un'altra squadra
  const TL = `insert into tipi_lavoro(squadra_id,sigla,descrizione,gruppo,peso,colore) values($1,$2,'d','aerobico',1,'blue') returning 1`
  await si('tipo di lavoro nella propria squadra', 'coach1', TL, [S1, 'Q1']); await no('in quella di un altro', 'coach2', TL, [S1, 'Q2']); await no('nell\'elenco generale', 'coach1', TL, [null, 'Q3']); await no('atleta', 'a1', TL, [S1, 'Q4'])
  await no('spostarlo in un\'altra squadra', 'coach1', `update tipi_lavoro set squadra_id=$1 returning 1`, [S2]); await no('renderlo generale', 'coach1', `update tipi_lavoro set squadra_id=null returning 1`); await no('cambiarlo da fuori', 'coach2', `update tipi_lavoro set sigla='W' returning 1`)
  for (const k of ['a1', 'gen', 'coach1', 'attesa', 'anon']) await no(k + ' crea una società', k, `select admin_crea_societa('Z',array['Q'],null,true)`)
  // cosa scopre un coach qualsiasi (squadra gratis) sulle persone fuori dalla sua squadra
  x = await come('coach2', `select nome,cognome,ruolo,squadra_nome from cerca_persone('a1@prova.test',$1)`, [S2]); console.log('  info  coach2 cerca a1 per email esatta ->', JSON.stringify(x.r || x.e))
  x = await come('coach2', `select nome,cognome,ruolo from cerca_persone('admin',$1)`, [S2]); console.log('  info  coach2 cerca "admin" per nome ->', JSON.stringify(x.r || x.e))
  x = await come('coach2', `select nome from cerca_persone('a1',$1)`, [S2]); prova('per nome non trova gli atleti di altri', x.r?.length === 0, x.e || x.r.length)
  const t = await root(`select tablename t from pg_tables where schemaname='public' order by 1`); const f = (await root(`select pg_get_functiondef('copie.fai_copia()'::regprocedure) d`))[0].d
  console.log('  info  tabelle NON nella copia notturna:', t.map((y) => y.t).filter((y) => !f.includes(`'${y}'`)).join(', '))
})

console.log(`\nTOTALE ok ${ok}, buchi ${ko}`)
process.exit(0)
