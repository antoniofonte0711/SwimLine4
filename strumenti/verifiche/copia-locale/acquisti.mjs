// Acquisti e ingresso gratis (migrazioni 88 e 102): chi attiva cosa. Solo persone finte, solo la copia locale.
// Uso: node strumenti/verifiche/copia-locale/acquisti.mjs
import { campo, P, S1, S2 } from './campo.mjs'

let ok = 0, ko = 0
const prova = (nome, vero, det = '') => { vero ? ok++ : ko++; console.log((vero ? '  ok   ' : '  BUCO ') + nome + (det !== '' ? ' -> ' + String(det).slice(0, 150) : '')) }
const { db, root, come, conta } = await campo()
const fa = (chi, s, p) => come(chi, s, p, true)
const no = async (nome, chi, s, p) => { const x = await fa(chi, s, p); prova(nome, !!x.e, x.e || 'passato') }
const si = async (nome, chi, s, p) => { const x = await fa(chi, s, p); prova(nome, !x.e, x.e || ''); return x.r?.[0] }

const cs = (n) => `cs_live_prova00000${n}`
const paga = (n, dati) => root('select registra_acquisto($1)', [JSON.stringify({ sessione: cs(n), tipo: 'piano', piano: 'base', importo: 2500, email: 'Coach@Prova.it', prova: false, ...dati })])
const ATTIVA = 'select attiva_acquisto($1,$2,$3) s'
const nuovo = async (n) => {
  const id = `b0000000-0000-4000-8000-0000000000${n}`
  await root('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [id, `n${n}@prova.test`, JSON.stringify({ role: 'coach', nome: 'Nuovo', cognome: String(n), data_nascita: '1990-01-01' })])
  return id
}
const [n1, n2, n3, n4, n5] = await Promise.all([11, 12, 13, 14, 15].map(nuovo))
const profilo = async (id) => (await root('select role, squadra_id from profiles where id=$1', [id]))[0]

console.log('== PAGAMENTO')
await no('nessuno registra acquisti da solo', n1, 'select registra_acquisto($1)', [JSON.stringify({ sessione: cs(0), tipo: 'piano', piano: 'base', importo: 0, prova: false })])
await no('né scrivendo nella tabella', n1, `insert into acquisti(sessione,tipo,piano,importo) values($1,'piano','base',0)`, [cs(0)])
await paga(1); await paga(1)
prova('lo stesso avviso due volte vale una', (await root('select count(*)::int n from acquisti'))[0].n === 1)
prova('l\'admin riceve un avviso solo', (await root(`select count(*)::int n from notifiche where tipo='acquisto'`))[0].n === 1)
prova('chi ha pagato vede cosa ha comprato, anche senza account', (await come('anon', 'select stato_acquisto($1) s', [cs(1)])).r?.[0].s?.piano === 'base')
prova('un numero inventato non dice nulla', (await come('anon', 'select stato_acquisto($1) s', [cs(99)])).r?.[0].s === null)
prova('gli acquisti degli altri non si leggono', await conta(n1, 'acquisti') === 0)
prova('l\'admin li legge', await conta('admin', 'acquisti') === 1)

console.log('== BASE')
await no('senza account non si attiva', 'anon', ATTIVA, [cs(1), 'Delfini', null])
await no('un atleta non attiva', 'a1', ATTIVA, [cs(1), 'Delfini', null])
await no('senza nome no', n1, ATTIVA, [cs(1), '', null])
await no('nome quasi uguale a uno che c\'è', n1, ATTIVA, [cs(1), 'u n o', null])
prova('dopo un errore è ancora in attesa', (await profilo(n1)).role === 'coach_in_attesa')
await si('attiva e crea la squadra', n1, ATTIVA, [cs(1), 'Delfini', null])
let p = await profilo(n1)
prova('ora è coach della sua squadra', p.role === 'coach' && (await root('select coach_id from squadre where id=$1', [p.squadra_id]))[0]?.coach_id === n1)
await si('riaprire la pagina non crea altro', n1, ATTIVA, [cs(1), 'Delfini bis', null])
prova('una squadra sola', (await root('select count(*)::int n from squadre where coach_id=$1', [n1]))[0].n === 1)
await no('un altro non usa lo stesso acquisto', n2, ATTIVA, [cs(1), 'Orche', null])
await no('con Base niente altre squadre', n1, `select capo_crea_squadra('Seconda')`)
await paga(2)
await si('chi ha già una squadra ci mette sopra il piano', 'coach1', ATTIVA, [cs(2), null, null])
prova('senza crearne un\'altra', (await root('select squadra_id from acquisti where sessione=$1', [cs(2)]))[0].squadra_id === S1)
await paga(3)
await no('il secondo coach no', 'vice1', ATTIVA, [cs(3), 'Vice', null])

console.log('== INTERMEDIO')
await paga(4, { piano: 'intermedio', importo: 4900, abbonamento: 'sub_4' })
await no('serve il nome della società', n2, ATTIVA, [cs(4), 'Orche', ''])
prova('e la squadra non resta a metà', (await root(`select count(*)::int n from squadre where nome='Orche'`))[0].n === 0)
await si('attiva società e prima squadra', n2, ATTIVA, [cs(4), 'Orche', 'Nuoto Prova'])
let m = (await come(n2, 'select mia_societa() s')).r?.[0].s
prova('è il capo, 1 squadra su 3', m?.nome === 'Nuoto Prova' && m.massimo === 3 && m.squadre.length === 1, JSON.stringify(m))
const c2 = (await si('seconda squadra con il codice', n2, `select capo_crea_squadra('Orche giovani') c`))?.c
await si('terza', n2, `select capo_crea_squadra('Orche master') c`)
await no('la quarta no', n2, `select capo_crea_squadra('Orche quattro')`)
await si('un altro coach entra con quel codice', n3, 'select usa_codice_titolare($1)', [c2])
prova('e allena la seconda squadra', (await profilo(n3)).role === 'coach')
m = (await come(n2, 'select mia_societa() s')).r?.[0].s
const conCoach = m.squadre.find((s) => s.nome === 'Orche giovani'), senza = m.squadre.find((s) => s.nome === 'Orche master')
prova('il capo vede coach e codici rimasti', conCoach.coach === 'Nuovo 13' && !conCoach.codice && senza.codice?.length === 8, JSON.stringify(m.squadre))
await no('niente codice per una squadra con il coach', n2, 'select capo_codice_titolare($1)', [conCoach.id])
await no('né per la squadra di un\'altra società', n2, 'select capo_codice_titolare($1)', [S1])
await no('un altro coach della società non aggiunge squadre', n3, `select capo_crea_squadra('Mia')`)
prova('né vede i codici', (await come(n3, 'select mia_societa() s')).r?.[0]?.s == null)

console.log('== PROVA E FINE')
await paga(5, { prova: true })
await no('un pagamento di prova non attiva nulla', n4, ATTIVA, [cs(5), 'Finta', null])
await root(`insert into segreti values('acquisti_di_prova','si')`)
await si('tranne dove è permesso', n4, ATTIVA, [cs(5), 'Finta', null])
await paga(6, { tipo: 'consulenza', piano: null, ore: 2, importo: 7000, persona: n1 })
await no('la consulenza non attiva una squadra', n1, ATTIVA, [cs(6), 'X', null])
prova('chi l\'ha comprata dall\'app la ritrova', await conta(n1, 'acquisti', `tipo='consulenza'`) === 1)
await paga(7, { persona: 'non-un-id' })
prova('un id inventato non ferma il pagamento', (await root('select persona_id from acquisti where sessione=$1', [cs(7)]))[0].persona_id === null)
await root(`select fine_abbonamento('sub_4')`)
await no('abbonamento finito: niente squadre nuove', n2, `select capo_crea_squadra('Altra')`)
prova('ma quelle che ha restano', (await profilo(n2)).role === 'coach')

console.log('== GRATIS')
await no('un atleta non crea squadre', 'a1', `select inizia_gratis('Mia')`)
await si('il coach nuovo inizia gratis', n5, `select inizia_gratis('Pinguini')`)
prova('ed è coach', (await profilo(n5)).role === 'coach')
await no('una sola', n5, `select inizia_gratis('Pinguini due')`)
prova('nome già preso, anche per chi non ha account', (await come('anon', `select nome_squadra_occupato('PINGUINI ') s`)).r?.[0].s === true)
await paga(8, { piano: 'intermedio', importo: 4900 })
await si('dal gratis passa a Intermedio', n5, ATTIVA, [cs(8), null, 'Pinguini SSD'])
prova('con la stessa squadra', (await come(n5, 'select mia_societa() s')).r?.[0].s?.squadre?.[0].nome === 'Pinguini')

console.log('== PIANI (102)')
const [n6, n7, n8, n9] = await Promise.all([16, 17, 18, 19].map(nuovo))
const puo = async (squadra, k) => (await root('select regola_squadra($1,$2) v', [squadra, k]))[0].v
const spenti = async (squadra) => (await root('select f.chiave from funzioni_dei_piani() f where not regola_squadra($1,f.chiave) order by 1', [squadra])).map((r) => r.chiave).join()
const tutte = 26, quanteSpente = async (sq) => (await spenti(sq)).split(',').filter(Boolean).length
await si('un coach parte gratis', n6, `select inizia_gratis('Trote')`)
const T = (await profilo(n6)).squadra_id
prova('nel Free le funzioni a pagamento sono spente', await quanteSpente(T) === tutte, await spenti(T))
await fa(n6, 'select coach_imposta_interruttore($1,$2,true)', [T, 'a_progressi'])
prova('e il coach non se le riaccende da solo', await puo(T, 'a_progressi') === false)
await paga(20, { cliente: 'cus_t', abbonamento: 'sub_t', condizioni: '2026-12-28' })
await si('compra Base', n6, ATTIVA, [cs(20), null, null])
prova('Base accende i progressi per tutti', await puo(T, 'c_progressi') && await puo(T, 'a_progressi') && await puo(T, 'g_progressi') && await puo(T, 'a_fuori_piano'))
prova('ma non previsioni e record', !(await puo(T, 'c_previsioni')) && !(await puo(T, 'c_record')))
prova('le condizioni accettate restano scritte', (await root('select condizioni from acquisti where sessione=$1', [cs(20)]))[0].condizioni === '2026-12-28')
await fa(n6, 'select coach_imposta_interruttore($1,$2,false)', [T, 'a_progressi'])
prova('il coach può ancora spegnere', await puo(T, 'a_progressi') === false)
await fa(n6, 'select coach_imposta_interruttore($1,$2,true)', [T, 'a_progressi'])
await paga(21, { piano: 'intermedio', importo: 4900, cliente: 'cus_t2', abbonamento: 'sub_t2' })
await si('passa a Intermedio', n6, ATTIVA, [cs(21), null, 'Trote SSD'])
prova('Intermedio aggiunge previsioni e record, non i lavori su misura', await spenti(T) === 'c_lavori', await spenti(T))
await fa(n6, `select capo_crea_squadra('Trote due')`)
const T2 = (await root(`select id from squadre where nome='Trote due'`))[0].id
prova('anche la seconda squadra della società', await spenti(T2) === 'c_lavori', await spenti(T2))

console.log('== RIMBORSO (102)')
await no('nessuno si rimborsa da solo', n6, `select * from rimborsa_acquisto('cus_t2', false)`)
await no('né segna una riga come non rimborsata', n6, `update acquisti set attivo=true`)
await no('un altro non chiede il mio rimborso', n7, 'select chiedi_rimborso($1)', [cs(21)])
await si('chi ha comprato lo chiede', n6, 'select chiedi_rimborso($1)', [cs(21)])
await fa(n6, 'select chiedi_rimborso($1)', [cs(21)])
prova('l\'admin riceve un avviso solo', (await root(`select count(*)::int n from notifiche where titolo='Rimborso da fare'`))[0].n === 1)
prova('e il coach la ricevuta', (await root(`select count(*)::int n from notifiche where destinatario_id=$1 and titolo like 'Richiesta di rimborso%'`, [n6]))[0].n === 1)
prova('chiederlo non spegne ancora niente', await puo(T, 'c_record'))
prova('un rimborso di prova non tocca un acquisto vero', (await root(`select * from rimborsa_acquisto('cus_t2', true)`)).length === 0 && await puo(T, 'c_record'))
prova('un cliente sconosciuto non fa niente', (await root(`select * from rimborsa_acquisto('cus_fonte', false)`)).length === 0)
prova('rimborsato: torna l\'abbonamento da chiudere', (await root(`select * from rimborsa_acquisto('cus_t2', false) x`))[0]?.x === 'sub_t2')
prova('lo stesso avviso due volte lo ripete, senza altri danni', (await root(`select * from rimborsa_acquisto('cus_t2', false) x`))[0]?.x === 'sub_t2')
prova('Intermedio spento: resta il Base ancora pagato', !(await puo(T, 'c_record')) && await puo(T, 'c_progressi'), await spenti(T))
await no('e niente squadre nuove', n6, `select capo_crea_squadra('Trote tre')`).catch(() => {})
await root(`select fine_abbonamento('sub_t')`)
prova('finito anche il Base: si torna al Free', await quanteSpente(T) === tutte && await quanteSpente(T2) === tutte)
await paga(22, { cliente: 'cus_v', abbonamento: 'sub_v' })
await root(`select * from rimborsa_acquisto('cus_v', false)`)
await no('un acquisto rimborsato prima di usarlo non attiva nulla', n7, ATTIVA, [cs(22), 'Carpe', null])
prova('e la pagina lo dice', (await come('anon', 'select stato_acquisto($1) s', [cs(22)])).r[0].s.rimborsato === true)
await paga(23)
await si('acquisto vecchio', n7, ATTIVA, [cs(23), 'Carpe', null])
await root(`update acquisti set creato_il = now() - interval '15 days' where sessione=$1`, [cs(23)])
await no('dopo 14 giorni niente recesso', n7, 'select chiedi_rimborso($1)', [cs(23)])

console.log('== SQUADRE DI PRIMA (102)')
prova('una squadra dell\'admin senza piano non cambia', (await root('select count(*)::int n from piani_squadra where squadra_id=$1', [S2]))[0].n === 0)
const prima = await spenti(S1)
prova('S1 ha comprato Base e non ha perso niente', prima === '', prima)
await root('update acquisti set attivo=false where squadra_id=$1', [S1])
prova('finito il piano torna com\'era, non al Free', await spenti(S1) === '')
await root(`insert into societa(id, nome, capo_id) values('c0000000-0000-4000-8000-000000000001','Vecchia',$1)`, [n8])
await fa('admin', `insert into squadre(id, nome, societa_id) values('c0000000-0000-4000-8000-000000000002','Vecchia uno','c0000000-0000-4000-8000-000000000001')`)
await root(`insert into squadre(id, nome, societa_id) values('c0000000-0000-4000-8000-000000000002','Vecchia uno','c0000000-0000-4000-8000-000000000001') on conflict do nothing`)
await root(`update impostazioni_squadra set permessi=permessi || '{"c_lavori":false,"c_record":true}' where squadra_id='c0000000-0000-4000-8000-000000000002'`)
const V = 'c0000000-0000-4000-8000-000000000002'
await si('l\'admin sceglie Avanzato', 'admin', `select admin_societa_piano('c0000000-0000-4000-8000-000000000001','avanzato')`)
prova('accende tutto', await spenti(V) === '')
prova('tranne l\'analisi video, che resta all\'admin', (await root(`select permessi ? 'c_analisi_video' v from impostazioni_squadra where squadra_id=$1`, [V]))[0].v === false)
await si('poi torna automatico', 'admin', `select admin_societa_piano('c0000000-0000-4000-8000-000000000001',null)`)
prova('e la squadra riprende le scelte di prima', !(await puo(V, 'c_lavori')) && await puo(V, 'c_record'), await spenti(V))
await root(`select rinnova_omaggi('2028-01-01')`)

console.log('== POSTI (102)')
await si('squadra gratis nuova', n9, `select inizia_gratis('Lucci')`)
const L = (await profilo(n9)).squadra_id
const atleta = async (i) => {
  const id = `d0000000-0000-4000-8000-0000000000${String(i).padStart(2, '0')}`
  await root('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [id, `at${i}@prova.test`, JSON.stringify({ role: 'atleta', nome: 'At', cognome: String(i), data_nascita: '2008-01-01' })])
  return root('update profiles set squadra_id=$1 where id=$2', [L, id]).then(() => true, (e) => e.message)
}
let entrati = 0, ultimo
for (let i = 1; i <= 16; i++) { ultimo = await atleta(i); if (ultimo === true) entrati++ }
prova('nel Free entrano 15 atleti e non il sedicesimo', entrati === 15 && ultimo !== true, ultimo)
await paga(24, { cliente: 'cus_l' })
await si('con Base', n9, ATTIVA, [cs(24), null, null])
prova('il sedicesimo entra', await root('update profiles set squadra_id=$1 where id=$2', [L, 'd0000000-0000-4000-8000-000000000016']).then(() => true, (e) => e.message) === true)
await root(`select * from rimborsa_acquisto('cus_l', false)`)
prova('rimborsato: nessuno viene tolto', (await root(`select count(*)::int n from profiles where squadra_id=$1 and role='atleta'`, [L]))[0].n === 16)
prova('si può ancora cambiare il resto del profilo', await root(`update profiles set nome='Altro' where id='d0000000-0000-4000-8000-000000000016'`).then(() => true, (e) => e.message) === true)

console.log('== BLOCCHI DEL PIANO (102)')
// la squadra L è tornata al Free: un atleta, il suo genitore e un allenamento vecchio
const [AT, GE] = ['d0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000099']
await root('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)', [GE, 'ge@prova.test', JSON.stringify({ role: 'genitore', nome: 'Ge', cognome: 'Lucci', data_nascita: '1980-01-01' })])
await root('update profiles set squadra_id=$1 where id=$2', [L, GE])
await root(`insert into genitori_figli(genitore_id, atleta_id, stato) values($1,$2,'approvato')`, [GE, AT])
await root(`insert into eventi_fin(fonte, gruppo, nome, data) values('prova:1','g1','Trofeo', current_date + 10)`)
const giorni = [0, 20, 40, 400]
for (const g of giorni) {
  await root(`insert into presenze(atleta_id, data, stato, segnato_da) values($1, current_date - $2::int, 'presente', $3)`, [AT, g, n9])
  await root(`insert into allenamenti_squadra(squadra_id, data, pubblicato, righe) values($1, current_date - $2::int, true, '[]')`, [L, g])
  await root(`insert into allenamenti(atleta_id, data_allenamento, tipo_lavoro, distanza, stile) values($1, current_date - $2::int, 'A2', 100, 'Stile libero')`, [AT, g])
}
await root(`update impostazioni_squadra set permessi = permessi || '{"g_allenamento":true}' where squadra_id=$1`, [L])
const vista = async (chi) => [await conta(chi, 'presenze', `atleta_id='${AT}'`), await conta(chi, 'allenamenti_squadra', `squadra_id='${L}'`), await conta(chi, 'allenamenti', `atleta_id='${AT}'`)].join()
const manif = (sq) => [`insert into manifestazioni_fin(squadra_id, nome, citta) values($1,'Trofeo','Lodi')`, [sq]]
const partecipa = (sq) => [`select rispondi_gara_fin($1,'g1',true)`, [sq]]
const scadenza = (a) => [`insert into atleta_riferimenti(atleta_id, certificato_scadenza) values($1,'2027-05-01') on conflict (atleta_id) do update set certificato_scadenza='2027-05-01'`, [a]]
const riscaldo = (g) => [`insert into riscaldamenti(atleta_id, gara, righe) values(auth.uid(), $1, '[]')`, [g]]
const annulla = async (nome, chi, [s, p], passa) => { const x = await come(chi, s, p); prova(nome, !x.e === passa, x.e || 'passato') }

prova('Free: presenze e allenamenti degli ultimi 30 giorni', await vista(n9) === '2,2,2', await vista(n9))
prova('lo stesso per l\'atleta', await vista(AT) === '2,2,2', await vista(AT))
prova('il genitore non vede niente', await vista(GE) === '0,0,0', await vista(GE))
prova('ma il consenso sulla salute del figlio resta suo', (await come(GE, 'select stato_benessere($1) s', [AT])).r?.[0].s !== null)
await no('niente nuovi collegamenti dei genitori', GE, 'select chiedi_figli($1)', [[AT]])
await no('niente calendario del telefono', n9, 'select mio_calendario($1)', [L])
await no('niente carico e scarico', n9, `select imposta_periodi_squadra($1,'[]')`, [L])
await annulla('niente gare automatiche', n9, partecipa(L), false)
await annulla('né dai comunicati', n9, manif(L), false)
await annulla('niente certificati', n9, scadenza(AT), false)
await annulla('ma le note sì', n9, [`insert into atleta_riferimenti(atleta_id, note) values($1,'x')`, [AT]], true)
for (const g of ['50 dorso', '100 dorso', '200 dorso']) await si('riscaldamento ' + g, AT, ...riscaldo(g))
await annulla('il quarto no', AT, riscaldo('50 rana'), false)
await annulla('ma i tre si possono cambiare', AT, riscaldo('50 dorso'), true)
const foto = async (usa) => (await fa(n9, 'select foto_rimaste($1,$2) n', [L, usa]))
prova('una foto a settimana', (await foto(false)).r[0].n === 1 && (await foto(true)).r[0].n === 0 && !!(await foto(true)).e)
await no('un atleta non usa le foto', AT, 'select foto_rimaste($1,true)', [L])
const avvisi = async (chi, tipo) => { await root(`select crea_notifica($1,$2,'t','x',null,null)`, [chi, tipo]); return (await root('select count(*)::int n from notifiche where destinatario_id=$1 and tipo=$2', [chi, tipo]))[0].n }
prova('le notizie del figlio non arrivano al genitore', await avvisi(GE, 'assenza') === 0)
prova('all\'atleta restano nell\'app', await avvisi(AT, 'allenamento') > 0)
const suona = async (chi, tipo) => (await root(`select notifica_nel_piano($1,$2,'p_notifiche') v`, [chi, tipo]))[0].v
prova('ma non suonano sul telefono', !(await suona(AT, 'allenamento')) && await suona(AT, 'squadra') && await suona(n9, 'domanda_squadra'))

await paga(26, { cliente: 'cus_l2' })
await si('compra Base', n9, ATTIVA, [cs(26), null, null])
const inStagione = (await root(`select count(*)::int n from unnest($1::int[]) g where current_date - g >= make_date(extract(year from current_date - interval '8 months')::int, 9, 1)`, [giorni]))[0].n
prova('Base: si rivede la stagione', await vista(n9) === [inStagione, inStagione, inStagione].join(), await vista(n9))
prova('e il genitore rivede il figlio', (await conta(GE, 'presenze', `atleta_id='${AT}'`)) === inStagione)
await annulla('calendario del telefono', n9, ['select mio_calendario($1)', [L]], true)
await annulla('carico e scarico', n9, [`select imposta_periodi_squadra($1,'[]')`, [L]], true)
await annulla('gare automatiche', n9, partecipa(L), true)
await annulla('quarto riscaldamento', AT, riscaldo('50 rana'), true)
await annulla('i certificati ancora no', n9, scadenza(AT), false)
prova('tre foto a settimana, una già usata', (await foto(false)).r[0].n === 2)
prova('le notifiche suonano', await suona(AT, 'allenamento') && await avvisi(GE, 'assenza') === 1)
await paga(27, { piano: 'intermedio', importo: 4900, cliente: 'cus_l3' })
await si('passa a Intermedio', n9, ATTIVA, [cs(27), null, 'Lucci SSD'])
prova('si rivede tutto', await vista(n9) === '4,4,4', await vista(n9))
await annulla('certificati', n9, scadenza(AT), true)
prova('foto quante ne vuole', (await foto(true)).r[0].n === null)

console.log('== E LE SQUADRE DI PRIMA NON PERDONO NIENTE (102)')
await root(`insert into presenze(atleta_id, data, stato) values($1, current_date - 900, 'presente') on conflict do nothing`, [P.a1])
prova('storico intero', await conta('coach1', 'presenze', 'data = current_date - 900') === 1 && await conta('a1', 'presenze', 'data = current_date - 900') === 1)
await annulla('calendario del telefono', 'coach1', ['select mio_calendario($1)', [S1]], true)
await annulla('carico e scarico', 'coach1', [`select imposta_periodi_squadra($1,'[]')`, [S1]], true)
await annulla('gare automatiche', 'coach1', partecipa(S1), true)
await annulla('certificati', 'coach1', scadenza(P.a1), true)
for (const g of ['1', '2', '3', '4']) await si('riscaldamento ' + g, 'a1', ...riscaldo(g))
prova('foto quante ne vuole', (await come('coach1', 'select foto_rimaste($1,true) n', [S1])).r?.[0].n === null)
prova('notifiche sul telefono', await suona(P.a1, 'allenamento'))

console.log('== FRENO E VERIFICA (102)')
await no('nessuno usa il freno da fuori', n1, `select posso_comprare('x')`)
let passate = 0
for (let i = 0; i < 12; i++) if ((await root(`select posso_comprare('1.2.3.4') v`))[0].v) passate++
prova('dieci pagamenti aperti l\'ora, non di più', passate === 10, passate)
await paga(25, { tipo: 'verifica', piano: null, importo: 50, cliente: 'cus_50' })
prova('i 0,50 € si scrivono giusti', (await root(`select count(*)::int n from notifiche where testo like 'Pagamento di verifica · 0,50 €%'`).catch((e) => [{ n: e.message }]))[0].n === 1)
await no('e non attivano niente', n1, ATTIVA, [cs(25), 'X', null])

console.log(`\n${ok} ok, ${ko} da guardare`)
await db.close()
process.exit(ko ? 1 : 0)
