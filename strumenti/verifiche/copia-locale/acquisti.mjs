// Acquisti e ingresso gratis (migrazione 88): chi attiva cosa. Solo persone finte, solo la copia locale.
// Uso: node strumenti/verifiche/copia-locale/acquisti.mjs
import { campo, P, S1 } from './campo.mjs'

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

console.log(`\n${ok} ok, ${ko} da guardare`)
await db.close()
process.exit(ko ? 1 : 0)
