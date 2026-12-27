// Contro-test del 13/12/2026: una prova per ogni buco trovato dai 5 attaccanti (migrazione 75), più i controlli
// che le cose normali continuano a funzionare. Solo persone finte, solo la copia locale.
// Uso: node strumenti/verifiche/copia-locale/contro-test.mjs        (FINO_A=74 davanti = com'era prima della 75)
import { campo, P, S1, S2, U } from './campo.mjs'

let ok = 0, ko = 0
const prova = (nome, vero, det = '') => { vero ? ok++ : ko++; console.log((vero ? '  ok   ' : '  BUCO ') + nome + (det !== '' ? ' -> ' + String(det).slice(0, 150) : '')) }
// ogni gruppo parte da una copia nuova: le prove non si disturbano
async function gruppo(titolo, f) {
  console.log('== ' + titolo)
  const c = await campo()
  c.fa = (chi, s, p) => c.come(chi, s, p, true)
  c.no = async (nome, chi, s, p) => { const x = await c.fa(chi, s, p); prova(nome, !!x.e || x.n === 0, x.e || x.n + ' righe') }
  c.si = async (nome, chi, s, p) => { const x = await c.fa(chi, s, p); prova(nome, !x.e && x.n !== 0, x.e || ''); return x }
  c.avvisi = async (a, tipo) => (await c.root(`select count(*)::int n from notifiche where destinatario_id=$1 and ($2::text is null or tipo=$2)`, [P[a], tipo || null]))[0].n
  c.iscrivi = async (meta) => (await c.root(`insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id`, [Math.random() + '@x.test', JSON.stringify(meta)]))[0].id
  // dalla migrazione 90 si entra solo col codice (le squadre finte nascono senza trigger: qui si crea)
  c.codice = async (s) => {
    const cerca = async () => (await c.root(`select codice from codici_ingresso where squadra_id=$1`, [s]))[0]?.codice
    if (!await cerca()) await c.root(`insert into codici_ingresso(squadra_id,codice) values($1,genera_codice_ingresso())`, [s])
    return cerca()
  }
  c.entra = async (chi, s) => c.fa(chi, `select entra_con_codice($1,$2)`, [await c.codice(s), s])
  c.permessi = (o) => c.root(`insert into impostazioni_squadra(squadra_id,permessi) values($1,$2) on conflict(squadra_id) do update set permessi=excluded.permessi`, [S1, JSON.stringify(o)])
  try { await f(c) } catch (e) { prova('il gruppo "' + titolo + '" arriva in fondo', false, e.message) }
  try { await c.db.close() } catch { /* già chiusa */ }
}

await gruppo('GENITORI', async ({ root, conta, fa, no, si, avvisi, come }) => {
  const vede = async (chi) => (await conta(chi, 'profiles', `id='${P.a1}'`)) + (await conta(chi, 'gare', `atleta_id='${P.a1}'`)) + (await conta(chi, 'presenze')) + (await conta(chi, 'riscaldamenti'))
  prova('il genitore approvato vede il figlio', await vede('gen') === 4, await vede('gen'))
  let x = await come('coach1', `select * from genitori_della_squadra($1)`, [S1]); prova('il coach ha l\'elenco dei genitori collegati', x.r?.length === 2, x.e || x.r.length)
  x = await come('coach2', `select * from genitori_della_squadra($1)`, [S1]); prova('il coach di un\'altra squadra no', !!x.e, x.e || x.r.length)
  // passa a un'altra squadra: il legame resta ma il coach lo sa e lo può togliere
  await root(`update profiles set squadra_id=$1 where id=$2`, [S2, P.gen])
  prova('genitore passato a un\'altra squadra: il coach di prima riceve un avviso', await avvisi('coach1', 'domanda_squadra') === 1, await avvisi('coach1', 'domanda_squadra'))
  x = await come('coach1', `delete from genitori_figli where genitore_id=$1 and atleta_id=$2`, [P.gen, P.a1]); prova('e lo può scollegare', x.n === 1, x.e || x.n)
  await root(`update profiles set squadra_id=$1 where id=$2`, [S1, P.gen])
  await si('il coach toglie il genitore dalla squadra', 'coach1', `select togli_da_squadra($1)`, [P.gen])
  prova('genitore TOLTO dalla squadra: non vede più niente del ragazzo', await vede('gen') === 0, await vede('gen'))
  prova('e non riceve più avvisi', await (async () => { await root(`delete from notifiche`); await fa('coach1', `insert into presenze(atleta_id,data,stato) values($1,current_date,'assente')`, [P.a1]); return await avvisi('gen') === 0 })())
  // il ragazzo rifiuta: si aspetta 7 giorni
  const id = (await root(`select id from genitori_figli where genitore_id=$1`, [P.genNo]))[0].id
  await si('il ragazzo rifiuta', 'a2', `select rispondi_genitore($1,false)`, [id])
  await no('il genitore rifiutato cancella il rifiuto', 'genNo', `delete from genitori_figli where genitore_id=$1 returning 1`, [P.genNo])
  x = await fa('genNo', `select chiedi_figli(array[$1]::uuid[]) n`, [P.a2]); prova('il genitore rifiutato richiede subito', x.r?.[0].n === 0, x.e || x.r[0].n)
  await root(`update genitori_figli set risposta_il=now()-interval '8 days' where genitore_id=$1`, [P.genNo])
  x = await fa('genNo', `select chiedi_figli(array[$1]::uuid[]) n`, [P.a2]); prova('dopo 8 giorni può richiedere', x.r?.[0].n === 1, x.e || x.r[0].n)
  prova('e il coach riceve un avviso', await avvisi('coach1', 'domanda_squadra') >= 1)
  await no('ritira la richiesta appena mandata (per rimandarla)', 'genNo', `delete from genitori_figli where genitore_id=$1 returning 1`, [P.genNo])
  x = await come('a2', `select * from profiles where id=$1`, [P.genNo]); prova('il ragazzo non legge il profilo (data di nascita) di chi chiede', x.r?.length === 0, x.e || x.r.length)
  x = await come('a2', `select * from chi_mi_segue()`); prova('ma ne vede nome e cognome', x.r?.length === 1 && !!x.r[0].nome, x.e || JSON.stringify(x.r))
  // 5 richieste in attesa al massimo
  for (let i = 0; i < 8; i++) { const u = U('A' + i); await root(`insert into auth.users(id,email) values($1,$2)`, [u, i + 'q@x.test']); await root(`update profiles set nome=$2,cognome='Q',role='atleta',squadra_id=$3 where id=$1`, [u, 'q' + i, S1]) }
  x = await fa('genNo', `select chiedi_figli((select array_agg(id) from compagni_squadra)) n`)
  prova('genitore chiede a tutta la squadra in un colpo', !!x.e, x.e || x.r[0].n)
})

await gruppo('ACCOUNT CHIUSO E RIAPERTO', async ({ root, conta, si, fa, come, entra }) => {
  await si('il genitore chiude l\'account', 'gen', `select elimina_mio_account()`)
  prova('con l\'accesso ancora aperto non vede il figlio', await conta('gen', 'gare') + await conta('gen', 'presenze') === 0)
  await entra('gen', S2)
  prova('e non può chiedere di entrare in una squadra', (await root(`select 1 from richieste_squadra where persona_id=$1`, [P.gen])).length === 0)
  await si('l\'admin lo ripristina', 'admin', `select admin_ripristina_account($1)`, [P.gen])
  prova('ritrova il figlio', await conta('gen', 'presenze') === 1, await conta('gen', 'presenze'))
  // cancellazione definitiva
  await fa('coach2', `insert into presenze(atleta_id,data,stato,segnato_da) values($1,current_date,'assente',$2)`, [P.b1, P.a1])
  prova('la presenza è firmata da chi la scrive, non da un altro', (await root(`select segnato_da s from presenze where atleta_id=$1 and data=current_date`, [P.b1]))[0]?.s === P.coach2)
  await root(`update presenze set segnato_da=$1 where atleta_id=$2`, [P.a1, P.b1])
  for (const k of ['a1', 'coach1']) {
    let e = ''
    try { await root(`delete from auth.users where id=$1`, [P[k]]) } catch (x) { e = x.message }
    prova('l\'account di ' + k + ' si cancella per sempre', !e, e)
  }
  prova('la squadra resta anche senza il suo coach', (await root(`select 1 from squadre where id=$1`, [S1])).length === 1)
  await come('admin', 'select 1')
})

await gruppo('NOMI', async ({ root, fa, si, no, iscrivi, avvisi }) => {
  await si('cambio il mio nome', 'a1', `select aggiorna_mio_profilo('Luca','Rossi',true)`)
  prova('il coach lo viene a sapere', await avvisi('coach1') === 1, await avvisi('coach1'))
  for (let i = 0; i < 20; i++) await fa('a1', `select aggiorna_mio_profilo($1,'Rossi',true)`, ['L' + i])
  prova('20 cambi di fila: un avviso solo', await avvisi('coach1') === 1, await avvisi('coach1'))
  await no('nome vuoto', 'a1', `select aggiorna_mio_profilo($1,'x',true)`, ['​⁠'])
  const id = await iscrivi({ role: 'atleta', nome: 'A\nB‮oiram' + 'x'.repeat(200), cognome: 'C​D' })
  const n = (await root(`select nome,cognome from profiles where id=$1`, [id]))[0]
  prova('a capo, testo girato e lettere invisibili spariscono, 40 lettere al massimo', !/[\n‮​]/.test(n.nome + n.cognome) && n.nome.length <= 40, JSON.stringify(n))
  await si('un nome con accenti e apostrofo resta com\'è', 'a2', `select aggiorna_mio_profilo('Niccolò','D''Amico-Müller',true)`)
  prova('davvero', (await root(`select nome||cognome v from profiles where id=$1`, [P.a2]))[0].v === "NiccolòD'Amico-Müller")
  for (const [c, v] of [['spazio doppio', 'U  no'], ['punto in fondo', 'Uno.'], ['lettera cirillica', 'Unо'], ['lettera invisibile', 'Uno​'], ['spazio speciale', ' Uno']]) await no('squadra quasi uguale: ' + c, 'coach2', `select imposta_nome_squadra($1)`, [v])
  await si('un nome di squadra vero passa', 'coach2', `select imposta_nome_squadra('A.S.D. Nuoto Città di Lodi ''96 (Esordienti B)')`)
})

await gruppo('CUORI E BRAVO', async ({ root, fa, si, no, permessi, avvisi }) => {
  const g = (await root(`select id from gare where atleta_id=$1`, [P.a1]))[0].id
  const g2 = (await root(`select id from gare where atleta_id=$1`, [P.a2]))[0].id
  await si('bravo per una gara vera', 'gen', `select incoraggia($1,'bravo',$2,'Scrivimi al 333 e vieni da solo')`, [P.a1, 'gara:' + g])
  const t = (await root(`select testo from notifiche where destinatario_id=$1`, [P.a1]))[0]?.testo || ''
  prova('il testo libero del genitore NON arriva al ragazzo', !/333|Scrivimi/.test(t) && /100/.test(t), t)
  await no('gara inventata', 'gen', `select incoraggia($1,'bravo','gara:1','x')`, [P.a1])
  await no('gara di un altro ragazzo', 'gen', `select incoraggia($1,'bravo',$2,'x')`, [P.a1, 'gara:' + g2])
  await permessi({ g_cuori: false })
  await no('cuori spenti dal Pannello', 'gen', `select incoraggia($1,'cuore',$2,'x')`, [P.a1, 'gara:' + g])
  await permessi({})
  await root(`delete from notifiche`)
  await root(`insert into gare(atleta_id,nome_gara,distanza,stile,tempo,data_gara,vasca) select $1::uuid,'R',50,'Dorso','0:30.00',current_date-30-n,25 from generate_series(1,40) n`, [P.a1])
  await root(`delete from notifiche`)
  for (const r of await root(`select id from gare where atleta_id=$1 and nome_gara='R'`, [P.a1])) await fa('gen', `select incoraggia($1,'bravo',$2,'')`, [P.a1, 'gara:' + r.id])
  prova('40 gare vere: al massimo 30 al giorno', await avvisi('a1') <= 30 && await avvisi('a1') > 0, await avvisi('a1'))
})

await gruppo('GARE DEI COMPAGNI E INTERRUTTORI', async ({ root, conta, come, fa, si, no, permessi }) => {
  prova('il compagno non legge la tabella delle gare altrui', await conta('a2', 'gare', `atleta_id='${P.a1}'`) === 0)
  let x = await come('a2', `select * from gare_compagni where atleta_id=$1`, [P.a1])
  prova('vede il tempo ma non note, luogo e orario', x.r?.length === 1 && !('note' in x.r[0]) && !('luogo' in x.r[0]) && !('orario' in x.r[0]), x.e || Object.keys(x.r[0] || {}).join())
  prova('il genitore approvato vede la classifica della squadra', await conta('gen', 'gare_compagni') === 2, await conta('gen', 'gare_compagni'))
  prova('il genitore NON approvato non vede niente', await conta('genNo', 'gare_compagni') + await conta('genNo', 'gare') === 0)
  for (const c of ['anon', 'solo', 'attesa', 'b1', 'coach2']) prova(c + ' non vede le gare della squadra Uno', await conta(c, 'gare_compagni', `atleta_id in ('${P.a1}','${P.a2}')`) === 0)
  // la richiesta esatta della pagina Compagni
  x = await come('a2', `select * from gare_compagni where atleta_id=$1 order by data_gara desc limit 100`, [P.a1])
  prova('la pagina Compagni riceve la gara, con serie e corsia', x.r?.length === 1 && 'partenza' in x.r[0] && 'piazzamento' in x.r[0], x.e || x.r.length)
  prova('il compagno non legge il commento del coach', await conta('a2', 'gare_commenti') === 0)
  await root(`update profiles set eliminato_il=now() where id=$1`, [P.a2])
  prova('un atleta con l\'account chiuso non vede le gare dei compagni', await conta('a2', 'gare_compagni') === 0)
  await root(`update profiles set eliminato_il=null where id=$1`, [P.a2])
  await no('scrivere passando dall\'elenco dei compagni', 'a2', `update gare_compagni set tempo='0:10.00' returning 1`)
  await root(`update profiles set tempi_visibili=false where id=$1`, [P.a1])
  prova('chi nasconde i suoi tempi non si vede', await conta('a2', 'gare_compagni', `atleta_id='${P.a1}'`) === 0)
  await root(`update profiles set tempi_visibili=true where id=$1`, [P.a1])
  await root(`insert into gare(atleta_id,nome_gara,distanza,stile,data_gara,vasca) values($1,'Futura',50,'Dorso',current_date+10,25)`, [P.a1])
  prova('il genitore non vede le gare future degli altri', await conta('gen', 'gare_compagni', `nome_gara='Futura' and atleta_id<>'${P.a1}'`) === 0 && (await come('gen', `select 1 from gare_compagni where tempo is null`)).r.length === 0)
  const GARA = `insert into gare(atleta_id,nome_gara,distanza,stile,tempo,data_gara,vasca) values($1,'N',50,'Rana','0:40.00',current_date,25)`
  const ALL = `insert into allenamenti(atleta_id,tipo_lavoro,distanza,stile,passaggi,data_allenamento) values($1,'A2',50,'Rana','["0:40.00"]',current_date)`
  await si('senza impostazioni l\'atleta scrive la sua gara', 'a1', GARA, [P.a1])
  await si('e il suo allenamento', 'a1', ALL, [P.a1])
  // come la squadra vera di oggi
  await permessi({ a_gare: false, c_gare: true, a_punti: true, a_vasca: false, c_punti: true, a_compagni: false, c_difficolta: true, g_allenamento: false })
  await no('"Inserire le proprie gare" spento: l\'atleta scrive una gara', 'a1', GARA, [P.a1])
  await si('il coach la scrive', 'coach1', GARA.replace('Rana', 'Dorso'), [P.a1])
  await si('il secondo coach la scrive', 'vice1', GARA, [P.a2])
  await si('l\'atleta scrive ancora i suoi allenamenti', 'a1', ALL, [P.a1])
  await si('e cambia la nota di una sua gara già scritta', 'a1', `update gare set note='mia' where atleta_id=$1 and nome_gara='G' returning 1`, [P.a1])
  await permessi({ a_compagni: false, a_record: false })
  prova('compagni e record spenti: niente gare dei compagni', await conta('a2', 'gare_compagni') === 0)
  await permessi({ a_tempi: false, c_gare: false, c_presenze: false, c_pubblica: false })
  await no('tempi spenti: l\'atleta scrive un allenamento', 'a1', ALL, [P.a1])
  await no('gare del coach spente', 'coach1', GARA, [P.a1])
  await no('presenze spente', 'coach1', `insert into presenze(atleta_id,data,stato) values($1,current_date,'presente')`, [P.a1])
  await no('piano spento', 'coach1', `insert into allenamenti_squadra(squadra_id,coach_id,data,titolo,righe) values($1,$2,current_date+1,'V','[]')`, [S1, P.coach1])
  await permessi({ s_sola: true })
  for (const c of ['a1', 'coach1', 'vice1']) await no('stagione chiusa: ' + c + ' scrive', c, ALL, [P.a1])
  await no('stagione chiusa: l\'atleta cancella le sue gare', 'a1', `delete from gare where atleta_id=$1 returning 1`, [P.a1])
  await si('stagione chiusa: l\'admin può', 'admin', ALL, [P.admin])
  x = await fa('b1', ALL, [P.b1]); prova('l\'altra squadra continua normalmente', !x.e, x.e || '')
})

await gruppo('COACH E CAMBI DI SQUADRA', async ({ root, conta, fa, si, no, avvisi, entra, codice }) => {
  // le strade vecchie, per nome, sono chiuse (migrazione 90)
  await no('entrare col solo nome della squadra', 'solo', `select chiedi_di_entrare('Uno')`)
  await no('allenare col solo nome della squadra', 'attesa', `select chiedi_di_allenare('Due')`)
  await no('codice inventato', 'solo', `select entra_con_codice('AAAABBBB',$1)`, [S1])
  await no('codice di una squadra usato per un\'altra', 'solo', `select entra_con_codice($1,$2)`, [await codice(S2), S1])
  // domanda vecchia
  await entra('a1', S2)
  const r = (await root(`select id from richieste_squadra where persona_id=$1 and stato='in_attesa'`, [P.a1]))[0].id
  await root(`update richieste_squadra set created_at=now()-interval '8 days' where id=$1`, [r])
  await no('accettare una domanda vecchia di chi è in un\'altra squadra', 'coach2', `select rispondi_domanda($1,true)`, [r])
  await root(`update richieste_squadra set created_at=now() where id=$1`, [r])
  await root(`delete from notifiche`)
  await si('una domanda fresca si accetta (è l\'atleta che vuole cambiare)', 'coach2', `select rispondi_domanda($1,true)`, [r])
  prova('e il coach di prima lo viene a sapere', await avvisi('coach1') === 1, await avvisi('coach1'))
  // chi entra in una squadra chiude le altre domande
  await entra('solo', S2); await entra('solo', S1)
  prova('due domande aperte insieme', (await root(`select 1 from richieste_squadra where persona_id=$1 and stato='in_attesa'`, [P.solo])).length === 2)
  const u = (await root(`select id from richieste_squadra where persona_id=$1 and squadra_id=$2`, [P.solo, S1]))[0]?.id
  if (u) await fa('coach1', `select rispondi_domanda($1,true)`, [u])
  prova('entrando in una squadra le altre domande si chiudono', (await root(`select 1 from richieste_squadra where persona_id=$1 and stato='in_attesa'`, [P.solo])).length === 0)
  // declassato
  await si('l\'admin fa atleta il secondo coach', 'admin', `select admin_cambia_ruolo($1,'atleta')`, [P.vice1])
  await no('e non tocca più i dati dei ragazzi', 'vice1', `update gare set tempo='0:10.00' where atleta_id=$1 returning 1`, [P.a2])
  await no('né il piano', 'vice1', `update allenamenti_squadra set titolo='x' where squadra_id=$1 returning 1`, [S1])
  // sostituito
  await si('l\'admin cambia il titolare', 'admin', `select admin_imposta_coach($1,$2)`, [S1, P.vice1])
  prova('il titolare di prima non vede più la squadra', await conta('coach1', 'profiles', `squadra_id='${S1}'`) + await conta('coach1', 'allenamenti_squadra') === 0)
  // rifiutato
  const chiede = `select entra_con_codice($1,$2)`
  await si('un coach chiede di allenare', 'attesa', chiede, [await codice(S2), S2])
  await si('il titolare dice di no', 'coach2', `select rispondi_coach_squadra($1,$2,false)`, [S2, P.attesa])
  await root(`delete from notifiche`)
  await no('richiede subito', 'attesa', chiede, [await codice(S2), S2])
  await root(`update coach_rifiutati set il=now()-interval '8 days'`)
  await si('dopo 8 giorni può', 'attesa', chiede, [await codice(S2), S2])
})

await gruppo('AVVISI AI GENITORI', async ({ root, fa, permessi, avvisi }) => {
  const ASSENZA = `insert into presenze(atleta_id,data,stato) values($1,current_date-$2::int,'assente')`
  await fa('coach1', ASSENZA, [P.a1, 0])
  prova('accesi: il genitore è avvisato dell\'assenza', await avvisi('gen', 'assenza') === 1, await avvisi('gen', 'assenza'))
  await permessi({ g_avvisi: false })
  await fa('coach1', ASSENZA, [P.a1, 1])
  prova('spenti: l\'avviso di assenza non parte', await avvisi('gen', 'assenza') === 1, await avvisi('gen', 'assenza'))
})

await gruppo('CODICE TITOLARE', async ({ root, si, no }) => {
  await root(`update squadre set coach_id=null where id=$1`, [S2])
  const x = await si('l\'admin crea il codice', 'admin', `select admin_codice_titolare($1) c`, [S2])
  const cod = x.r[0].c
  await root(`update codici_titolare set creato_il=now()-interval '91 days' where squadra_id=$1`, [S2])
  await no('un codice di tre mesi fa non vale più', 'attesa', `select usa_codice_titolare($1)`, [cod])
  const y = await si('l\'admin ne riceve uno nuovo', 'admin', `select admin_codice_titolare($1) c`, [S2])
  prova('ed è diverso', y.r[0].c !== cod)
  await si('quello nuovo funziona', 'attesa', `select usa_codice_titolare($1)`, [y.r[0].c])
})

await gruppo('GARE FIN', async ({ root, conta, si, no }) => {
  const m = U('61')
  await root(`insert into manifestazioni_fin(id,squadra_id,nome,citta,vasca,created_by) values($1,$2,'Trofeo','Lodi',25,$3)`, [m, S1, P.coach1])
  for (const [i, a] of [[U('66'), P.a1], [U('67'), P.a2]]) await root(`insert into iscrizioni_fin(id,manifestazione_id,atleta_id,nome_fin,societa,distanza,stile,data,stato) values($1,$2,$3,'N','SOC',200,'Rana',current_date+3,'confermata')`, [i, m, a])
  await root(`update profiles set squadra_id=$1 where id=$2`, [S2, P.a1])
  prova('chi lascia la squadra porta via le iscrizioni future', await conta('coach1', 'iscrizioni_fin', `atleta_id='${P.a1}'`) === 0)
  const x = await si('il coach pubblica la gara FIN', 'coach1', `select pubblica_manifestazione_fin($1) n`, [m])
  prova('nasce la gara solo per chi è in squadra', x.r?.[0].n === 1 && (await root(`select 1 from gare where atleta_id=$1 and nome_gara='Trofeo'`, [P.a1])).length === 0, x.r?.[0].n)
  const g = (await root(`select id from gare where atleta_id=$1`, [P.b1]))[0].id
  await no('iscrizione legata alla gara di un altro', 'coach1', `update iscrizioni_fin set gara_id=$1 where atleta_id=$2 returning 1`, [g, P.a2])
})

await gruppo('ISCRIZIONI CHIUSE', async ({ root, permessi, iscrivi, avvisi, no, codice }) => {
  const c = { codice_ingresso: await codice(S1), squadra_codice: S1 }
  await permessi({ s_iscrizioni: true })
  const id = await iscrivi({ role: 'atleta', nome: 'Passo', cognome: 'Dietro', ...c })
  prova('la registrazione riesce', !!id)
  prova('ma la domanda non parte e il coach non riceve niente', (await root(`select 1 from richieste_squadra where persona_id=$1`, [id])).length === 0 && await avvisi('coach1') === 0)
  await no('strada normale chiusa anche col codice giusto', 'solo', `select entra_con_codice($1,$2)`, [c.codice_ingresso, S1])
  await permessi({})
  const id2 = await iscrivi({ role: 'atleta', nome: 'Entra', cognome: 'Bene', ...c })
  prova('riaperte: la domanda parte e il coach lo sa', (await root(`select 1 from richieste_squadra where persona_id=$1`, [id2])).length === 1 && await avvisi('coach1') === 1)
})

await gruppo('QUANTITÀ', async ({ root, fa, si, no, conta, avvisi }) => {
  await no('senza squadra: 300 gare in un colpo', 'solo', `insert into gare(atleta_id,nome_gara,distanza,stile,data_gara,vasca) select $1::uuid,'F'||n,50,'Rana',current_date-n,25 from generate_series(1,300) n`, [P.solo])
  await no('atleta: 600 allenamenti in un colpo', 'a1', `insert into allenamenti(atleta_id,distanza) select $1::uuid,50 from generate_series(1,600)`, [P.a1])
  let quanti = 0; for (let i = 0; i < 12; i++) if (!(await fa('a1', `insert into allenamenti(atleta_id,distanza) select $1::uuid,50 from generate_series(1,50)`, [P.a1])).e) quanti += 50
  prova('atleta: a pezzi si ferma a 500 al giorno', quanti === 500, quanti)
  await root(`update scritture_giorno set giorno=giorno-1`)
  await si('il giorno dopo riparte', 'a1', `insert into allenamenti(atleta_id,distanza) values($1,50)`, [P.a1])
  await no('riga da 35 KB', 'a2', `insert into allenamenti(atleta_id,distanza,commento) values($1,50,repeat('x',35000))`, [P.a2])
  let spazio = 0; for (let i = 0; i < 60; i++) if (!(await fa('a2', `insert into allenamenti(atleta_id,distanza,commento) values($1,50,repeat('x',28000))`, [P.a2])).e) spazio += 28
  prova('un atleta scrive al massimo 1 MB al giorno', spazio <= 1000, spazio + ' KB')
  await no('anche riscrivendo la stessa riga all\'infinito', 'a2', `update allenamenti set commento=repeat('y',28000) where atleta_id=$1 returning 1`, [P.a2])
  await si('il coach scrive una settimana di presenze (200 righe)', 'coach1', `insert into presenze(atleta_id,data,stato) select p, current_date-60-n,'presente' from unnest(array[$1,$2]::uuid[]) p, generate_series(1,100) n`, [P.a1, P.a2])
  await no('coach: punti con un motivo da 2 MB', 'coach1', `insert into punti_movimenti(atleta_id,squadra_id,punti,motivo,riferimento) values($1,$2,10,repeat('x',2000000),'voce:x')`, [P.a1, S1])
  await root(`insert into notifiche(destinatario_id,tipo,titolo) values($1,'gare','t')`, [P.a1])
  await no('gonfiare una propria notifica', 'a1', `update notifiche set testo=repeat('x',500000) where destinatario_id=$1 returning 1`, [P.a1])
  await si('segnarla come letta', 'a1', `update notifiche set letta=true where destinatario_id=$1 returning 1`, [P.a1])
  await root(`delete from notifiche`)
  for (let i = 0; i < 60; i++) await root(`select crea_notifica($1,'record','t','x','/',null)`, [P.a1])
  prova('60 notifiche dello stesso tipo in un\'ora: al massimo 30', await avvisi('a1') === 30, await avvisi('a1'))
  await root(`select crea_notifica($1,'assenza','t','x','/',null)`, [P.a1]); prova('un avviso di un altro tipo passa lo stesso', await avvisi('a1') === 31)
  for (let i = 0; i < 250; i++) await fa('anon', `select registra_errore($1,'d','/p','t','1')`, ['falso ' + i])
  await fa('a1', `select registra_errore('errore vero','d','/p','t','1')`)
  prova('250 errori finti da fuori: quello vero si registra', (await root(`select 1 from errori_app where messaggio='errore vero'`)).length === 1)
  prova('e quelli finti sono pochi', (await root(`select count(*)::int n from errori_app`))[0].n <= 40)
  const x = (await root(`select copie.fai_copia() t`))[0].t; prova('la copia notturna riesce', /4\d tabelle$/.test(x), x)
  await root(`alter table video rename to video_x`); await root(`create view video as select 1/0 as rotto`)
  await root(`delete from notifiche`)
  const y = (await root(`select copie.fai_copia() t`))[0].t; prova('una tabella rotta non ferma le altre e l\'admin lo sa', /4\d tabelle, saltate: video/.test(y) && await avvisi('admin') === 1, y)
  prova('nessuno legge il contatore', await conta('a1', 'scritture_giorno') === 0 && await conta('coach1', 'coach_rifiutati') === 0)
})

await gruppo('PUNTI E PREMI', async ({ root, si, no }) => {
  const v = U('71'), v2 = U('72')
  await root(`insert into punti_voci(id,squadra_id,nome,punti) values($1,$2,'Extra',20),($3,$4,'Altro',30)`, [v, S1, v2, S2])
  const P1 = `insert into punti_movimenti(atleta_id,squadra_id,punti,motivo,riferimento) values($1,$2,$3,'Extra',$4)`
  await si('il coach dà i punti di una sua voce', 'coach1', P1, [P.a1, S1, 20, 'voce:' + v + ':abc'])
  await no('punti diversi dalla voce', 'coach1', P1, [P.a1, S1, 99999, 'voce:' + v + ':b'])
  await no('punti negativi', 'coach1', P1, [P.a1, S1, -50, 'voce:' + v + ':c'])
  await no('voce inventata', 'coach1', P1, [P.a1, S1, 20, 'voce:finta:d'])
  await no('voce di un\'altra squadra', 'coach1', P1, [P.a1, S1, 30, 'voce:' + v2 + ':e'])
  await root(`insert into premi_atleta(atleta_id,squadra_id,premio_nome) values($1,$2,'Cuffia')`, [P.a1, S1])
  await si('il coach segna il premio come consegnato', 'coach1', `update premi_atleta set usato=true, usato_il=now() where atleta_id=$1 returning 1`, [P.a1])
  await no('ma non lo cambia e non lo sposta', 'coach1', `update premi_atleta set squadra_id=$1, premio_nome='x' where atleta_id=$2 returning 1`, [S2, P.a1])
})

await gruppo('TRACCE E TELEFONI', async ({ root, no, si }) => {
  await root(`insert into accessi_admin(admin_id,target_id) values($1,$2)`, [P.admin, P.a1])
  await root(`delete from auth.users where id=$1`, [P.a1])
  prova('l\'accesso dell\'admin resta scritto anche se l\'account sparisce', (await root(`select 1 from accessi_admin where admin_id=$1`, [P.admin])).length === 1)
  const T = `insert into push_iscrizioni(utente_id,endpoint,p256dh,auth) values($1,$2,'a','b')`
  for (const h of ['https://run.googleapis.com/x', 'https://x.cloudapp.windows.com/x', 'https://web.push.apple.com/a\nb', 'https://web.push.apple.com.male.example/a', 'https://push.apple.com@male.example/a']) await no('indirizzo falso ' + JSON.stringify(h), 'a2', T, [P.a2, h])
  for (const h of ['https://fcm.googleapis.com/fcm/send/abc:APA91b', 'https://web.push.apple.com/QDx', 'https://updates.push.services.mozilla.com/wpush/v2/gA', 'https://wns2-par02p.notify.windows.com/w/?token=Bg%3d']) await si('telefono vero ' + new URL(h).hostname, 'a2', T, [P.a2, h])
})

console.log(`\nTOTALE ok ${ok}, buchi ${ko}`)
process.exit(ko ? 1 : 0)
