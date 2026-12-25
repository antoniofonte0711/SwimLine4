// Prove di attacco con persone finte: atleti, genitori, coach, secondo coach, anonimo.
// Uso: npm i --no-save @electric-sql/pglite   e poi   node strumenti/verifiche/copia-locale/attacchi.mjs
// Con FINO_A=73 davanti si vede com'era prima delle correzioni della 74.
import { campo, P, S1, S2, U } from './campo.mjs'
const extra=process.argv.slice(2)
const { db, root, come, conta }=await campo({extra,log:extra.length>0})
let ok=0,ko=0
const prova=(nome,vero,det='')=>{ vero?ok++:ko++; console.log((vero?'  ok   ':'  BUCO ')+nome+(det!==''?' -> '+det:'')) }

console.log('== MATRICE DI LETTURA (righe viste)')
const T=['profiles','compagni_squadra','allenamenti','allenamenti_squadra','gare','presenze','atleta_riferimenti','riscaldamenti','punti_movimenti','genitori_figli','notifiche','segreti','codici_titolare','registro_fogli','storage.objects']
const chi=['anon','solo','attesa','a1','b1','gen','genNo','coach1','vice1','coach2']
console.log('tabella'.padEnd(22)+chi.map(c=>c.padStart(8)).join(''))
for(const t of T){let l=t.padEnd(22);for(const c of chi)l+=String(await conta(c,t)).padStart(8);console.log(l)}

console.log('== ISOLAMENTO')
for(const c of ['anon','solo','attesa']) { let tot=0; for(const t of T.filter(x=>x!='profiles')) tot+=await conta(c,t); prova(c+' non vede dati di nessuno',tot===0,tot)}
prova('atleta non vede allenamenti dei compagni',await conta('a1','allenamenti',`atleta_id<>'${P.a1}'`)===0)
prova('atleta non vede documenti altrui',await conta('a1','storage.objects',`name not like '${P.a1}%'`)===0)
prova('coach2 non vede nulla della squadra 1',(await conta('coach2','allenamenti',`atleta_id in('${P.a1}','${P.a2}')`))+(await conta('coach2','gare',`atleta_id='${P.a1}'`))+(await conta('coach2','storage.objects',`name like '${P.a1}%'`))===0)
prova('genitore: niente allenamenti, piano, punti, documenti',(await conta('gen','allenamenti'))+(await conta('gen','allenamenti_squadra'))+(await conta('gen','punti_movimenti'))+(await conta('gen','storage.objects'))===0)
prova('genitore: solo presenze del figlio',await conta('gen','presenze',`atleta_id<>'${P.a1}'`)===0)
prova('genitore non approvato: niente presenze',await conta('genNo','presenze')===0)

console.log('== SCRITTURE VIETATE')
const no=async(n,c,s,p)=>{const x=await come(c,s,p); prova(n,!!x.e||x.n===0,x.e||x.n+' righe')}
for(const c of ['a1','gen','coach1','attesa']) await no(c+' si fa admin',c,`update profiles set role='admin' where id=$1 returning 1`,[P[c]])
await no('atleta cambia squadra da solo','a1',`update profiles set squadra_id=$1 where id=$2 returning 1`,[S2,P.a1])
await no('atleta si segna presente','a1',`insert into presenze(atleta_id,data,stato) values($1,current_date,'presente')`,[P.a1])
await no('atleta si regala punti','a1',`insert into punti_movimenti(atleta_id,punti,motivo,riferimento) values($1,999,'x','y')`,[P.a1])
await no('atleta scrive tempi a un compagno','a1',`insert into allenamenti(atleta_id,distanza) values($1,100)`,[P.a2])
await no('atleta cancella gara del compagno','a1',`delete from gare where atleta_id=$1 returning 1`,[P.a2])
await no('genitore cambia le gare del figlio','gen',`update gare set tempo='0:50.00' where atleta_id=$1 returning 1`,[P.a1])
await no('genitore si approva da solo','genNo',`update genitori_figli set stato='approvato' where genitore_id=$1 returning 1`,[P.genNo])
await no('genitore inserisce collegamento','genNo',`insert into genitori_figli(genitore_id,atleta_id,stato) values($1,$2,'approvato')`,[P.genNo,P.a1])
await no('vice si fa titolare','vice1',`update squadre set coach_id=$1 returning 1`,[P.vice1])
await no('coach2 presenze della squadra 1','coach2',`insert into presenze(atleta_id,data,stato) values($1,current_date,'assente')`,[P.a1])
await no('coach sposta un suo tempo su atleta altrui','coach2',`update allenamenti set atleta_id=$1 where atleta_id=$2 returning 1`,[P.a1,P.b1])
await no('coach in attesa si approva','attesa',`insert into coach_squadra(squadra_id,coach_id,stato) values($1,$2,'approvato')`,[S1,P.attesa])
await no('coach2 legge calendario squadra 1','coach2',`select mio_calendario($1,false)`,[S1])
await no('coach2 toglie atleta squadra 1','coach2',`select togli_da_squadra($1)`,[P.a1])
await no('coach2 cancella dati atleta 1','coach2',`select togli_e_cancella_attivita($1,$2)`,[P.a1,S2])
await no('vice cancella dati atleta','vice1',`select togli_e_cancella_attivita($1,$2)`,[P.a1,S1])
await no('atleta crea notifica falsa (funzione)','a1',`select crea_notifica($1,'avviso','t','t','/','k')`,[P.a2])
await no('atleta crea notifica falsa (tabella)','a1',`insert into notifiche(destinatario_id,tipo,titolo) values($1,'avviso','x')`,[P.a2])
await no('atleta carica file','a1',`insert into storage.objects(bucket_id,name) values('documenti-atleti',$1::uuid::text||'/x.html')`,[P.a1])
await no('atleta usa video-allenamenti','a1',`insert into storage.objects(bucket_id,name) values('video-allenamenti',$1::uuid::text||'/x.mp4')`,[P.a1])
const adm=await root(`select p.oid::regprocedure::text f, pronargs n, p.proname, (select string_agg('null::'||format_type(t,null),',') from unnest(proargtypes::oid[]) t) a from pg_proc p where pronamespace='public'::regnamespace and (proname like 'admin%' or proname in('approva_coach','coach_da_approvare'))`)
// tre di queste non danno errore ma rispondono vuoto: servono dati veri dentro, altrimenti "vuoto" non proverebbe niente
await db.query(`insert into societa(id,nome,capo_id) values($1,'SocProva',$2)`,[U('53'),P.coach2]); await db.query(`insert into invii_modello(nome,oggetto,societa_id,a,persone) values('m','o',$1,'tutti',1)`,[U('53')])
const VUOTE=['admin_codici_societa','admin_piani_societa','admin_invii']
for(const f of VUOTE){const x=await come('admin',`select * from ${f}()`); prova('(controprova) '+f+' all\'admin risponde',x.r?.length===1,x.e||x.r.length)}
const rifiuti={};let aperte=[];for(const c of ['a1','gen','coach1','attesa'])for(const f of adm){const x=await come(c,`select * from public.${f.proname}(${f.a||''})`); (rifiuti[x.e]??=0,rifiuti[x.e]++); if(!x.e&&!(VUOTE.includes(f.proname)&&x.r.length===0)) aperte.push(c+':'+f.proname+' '+JSON.stringify(x.r).slice(0,60))}
prova(`${adm.length} funzioni admin chiuse a 4 ruoli`,aperte.length===0,aperte.join(' ; '))
console.log('       motivi dei rifiuti:',JSON.stringify(rifiuti))

console.log('== REGISTRAZIONE FURBA')
const reg=async m=>{const r=await root(`insert into auth.users(email,raw_user_meta_data) values($1,$2) returning id`,[Math.random()+'@x.test',JSON.stringify(m)]);return (await root(`select role,squadra_id,length(nome) l from profiles where id=$1`,[r[0].id]))[0]}
prova('mi registro come admin',(await reg({role:'admin',nome:'x'})).role==='atleta')
const co=await reg({role:'coach',nome:'x'}); prova('mi registro come coach: resto in attesa',co.role==='coach_in_attesa'&&!co.squadra_id)
// dalla migrazione 90 serve il codice: con il solo id della squadra la registrazione viene rifiutata
const rifiutata=async m=>{try{await reg(m);return ''}catch(e){return e.message}}
for(const [n,m] of [['coach di Uno',{role:'coach',squadra_coach_id:S1}],['atleta di Uno',{role:'atleta',squadra_id:S1}]]){const e=await rifiutata({nome:'x',...m}); prova('mi registro come '+n+' senza codice',/codice/.test(e),e||'accettato')}
await db.query(`insert into codici_ingresso(squadra_id,codice) values($1,genera_codice_ingresso()) on conflict do nothing`,[S1])
const cod=(await root(`select codice from codici_ingresso where squadra_id=$1`,[S1]))[0].codice
const domande=async()=>(await root(`select (select count(*) from richieste_squadra where squadra_id=$1)::int r,(select count(*) from coach_squadra where squadra_id=$1 and stato='in_attesa')::int c`,[S1]))[0]
let q0=await domande(),pr=await reg({role:'atleta',nome:'x',codice_ingresso:'AAAABBBB',squadra_codice:S1}),q1=await domande(); prova('codice sbagliato: nessuna domanda',!pr.squadra_id&&q1.r===q0.r)
pr=await reg({role:'atleta',nome:'x',codice_ingresso:cod,squadra_codice:S1}); q1=await domande(); prova('codice giusto: parte la domanda, ma decide il coach',!pr.squadra_id&&q1.r===q0.r+1)
pr=await reg({role:'coach',nome:'x',codice_ingresso:cod,squadra_codice:S1}); q1=await domande(); prova('coach col codice giusto: resta in attesa del titolare',pr.role==='coach_in_attesa'&&!pr.squadra_id&&q1.c===q0.c+1)
let lung; try{lung=(await reg({role:'atleta',nome:'N'.repeat(100000)})).l}catch(e){lung=0}
prova('nome lunghissimo in registrazione',lung<=60,lung+' lettere')

console.log('== ABUSI')
const punti=async()=>Number((await root(`select coalesce(sum(punti),0) s from punti_movimenti where atleta_id=$1`,[P.a2]))[0].s)
let p0=await punti()
await come('a2',`insert into allenamenti(atleta_id,tipo_lavoro,distanza,stile,passaggi,data_allenamento) select $1::uuid,'X',50,'Rana','["0:40.00"]',current_date-g from generate_series(10,409) g`,[P.a2],true)
let d1=await punti()-p0; prova('punti da 400 allenamenti inventati in un colpo',d1<=100,'+'+d1+' punti')
p0=await punti()
await come('a2',`insert into allenamenti(atleta_id,tipo_lavoro,distanza,stile,passaggi,data_allenamento) values($1,'Y',50,'Rana','["0:40.00"]',current_date+300)`,[P.a2],true)
prova('punti da allenamento nel futuro',await punti()-p0===0,'+'+(await punti()-p0))
p0=await punti()
for(let i=0;i<30;i++) await come('a2',`update allenamenti set data_allenamento=current_date+${400+i} where atleta_id=$1 and tipo_lavoro='Y'`,[P.a2],true)
prova('punti spostando la data dello stesso allenamento',await punti()-p0<=5,'+'+(await punti()-p0))
await db.exec('delete from notifiche')
await come('coach1',`insert into allenamenti(atleta_id,tipo_lavoro,distanza,stile,passaggi,data_allenamento) values($1,'A2',100,'Dorso','["1:01.00"]',current_date)`,[P.a1],true)
const nt=await root(`select titolo,testo from notifiche where destinatario_id=$1`,[P.gen]); prova('il genitore NON riceve tempi e primati di allenamento',nt.length===0,nt.map(x=>x.titolo).join(' + '))
const na=await root(`select titolo from notifiche where destinatario_id=$1`,[P.a1]); prova('l\'atleta continua a riceverli',na.length===2,na.length)
await db.exec('delete from notifiche')
await come('coach1',`insert into gare(atleta_id,nome_gara,distanza,stile,tempo,data_gara,vasca) values($1,'H',100,'Dorso','1:00.00',current_date,25)`,[P.a1],true)
const ng=await root(`select titolo from notifiche where destinatario_id=$1`,[P.gen]); prova('il genitore riceve ancora tempi e primati di GARA',ng.length===2,ng.length)
let x=await come('coach2',`select imposta_nome_squadra('uno')`); prova('coach2 chiama la sua squadra come quella altrui',!!x.e,x.e||'accettato')
x=await come('coach2',`select imposta_nome_squadra($1)`,['Z'.repeat(5000)]); prova('nome squadra lunghissimo',!!x.e,x.e||'accettato')
x=await come('coach2',`select imposta_nome_squadra('Due bis')`); prova('cambiare nome normalmente funziona',!x.e,x.e||'')
x=await come('coach2',`select imposta_nome_squadra('DUE')`); prova('cambiare solo le maiuscole funziona',!x.e,x.e||'')
x=await come('a1',`insert into segnalazioni(autore_id,testo) select $1::uuid,repeat('x',100) from generate_series(1,500)`,[P.a1]); prova('500 segnalazioni (500 avvisi all\'admin)',!!x.e,x.e||'accettate')
x=await come('a1',`insert into segnalazioni(autore_id,testo) values($1,'normale')`,[P.a1]); prova('una segnalazione normale funziona',!x.e,x.e||'')
x=await come('a1',`insert into push_iscrizioni(utente_id,endpoint,p256dh,auth) values($1,'http://10.0.0.1/admin','a','b')`,[P.a1]); prova('iscrizione notifiche verso indirizzo qualsiasi',!!x.e,x.e||'accettata')

for(const h of ['https://fcm.googleapis.com/fcm/send/abc','https://web.push.apple.com/abc','https://updates.push.services.mozilla.com/wpush/v2/abc','https://wns2-par02p.notify.windows.com/w/?token=abc']){x=await come('a1',`insert into push_iscrizioni(utente_id,endpoint,p256dh,auth) values($1,$2,'a','b')`,[P.a1,h]); prova('telefono vero accettato '+new URL(h).hostname,!x.e,x.e||'')}
x=await come('a1',`insert into allenamenti(atleta_id,distanza,commento) values($1,100,repeat('x',5000000))`,[P.a1]); prova('commento da 5 MB (riempie lo spazio gratuito)',!!x.e,x.e||'accettato')
const gv=(await root(`select id from gare where atleta_id=$1 and nome_gara='G'`,[P.a1]))[0].id
x=await come('gen',`select incoraggia($1,'bravo',$2,'x')`,[P.a1,'gara:'+gv]); prova('un cuore normale funziona',!x.e,x.e||'')
x=await come('a2',`select note from gare where atleta_id=$1`,[P.a1]); prova('(da decidere) nota della gara non leggibile dai compagni',!x.r?.some(r=>r.note),x.r?.length+' righe')
x=await come('solo',`select * from compagni_squadra`); prova('fuori squadra niente compagni',x.r?.length===0)
await db.exec(`delete from notifiche`); for(let i=0;i<200;i++) await come('gen',`select incoraggia($1,'bravo',$2,'x')`,[P.a1,'finta:'+i],true)
{const n=(await root(`select count(*)::int n from notifiche where destinatario_id=$1`,[P.a1]))[0].n; prova('genitore: 200 incoraggiamenti inventati di fila',n<=30,n+' avvisi')}
prova('(da decidere) genitore non ancora approvato non vede le gare della squadra',await conta('genNo','gare')===0,await conta('genNo','gare')+' gare viste')
prova('il secondo coach vede gli atleti della squadra',await conta('vice1','profiles',`id in('${P.a1}','${P.a2}')`)===2,await conta('vice1','profiles'))
prova('il secondo coach non vede le altre squadre',await conta('vice1','profiles',`id='${P.b1}'`)===0)
x=await come('vice1',`insert into allenamenti_squadra(squadra_id,coach_id,data,titolo,righe) values($1,$2,current_date+1,'V','[]')`,[S1,P.vice1]); prova('il secondo coach scrive il piano',!x.e,x.e||'')
await no('il secondo coach scrive il piano altrui','vice1',`insert into allenamenti_squadra(squadra_id,coach_id,data,titolo,righe) values($1,$2,current_date+1,'V','[]')`,[S2,P.vice1])
p0=await punti(); await come('a2',`insert into allenamenti(atleta_id,tipo_lavoro,distanza,stile,passaggi,data_allenamento) values($1,'Z',50,'Rana','["0:39.00"]',(now() at time zone 'Europe/Rome')::date)`,[P.a2],true)
prova('allenamento di oggi inserito dall\'atleta: +5',await punti()-p0===5,await punti()-p0)
p0=await punti(); await come('coach1',`insert into allenamenti(atleta_id,tipo_lavoro,distanza,stile,passaggi,data_allenamento) values($1,'Z',50,'Rana','["0:38.00"]',current_date-500)`,[P.a2],true)
prova('allenamento vecchio inserito dal coach: +5',await punti()-p0===5,await punti()-p0)
p0=await punti(); await come('a2',`insert into gare(atleta_id,nome_gara,distanza,stile,tempo,data_gara,vasca) select $1::uuid,'F',100,'Rana','1:20.00',current_date-g,25 from generate_series(20,80) g`,[P.a2],true)
d1=await punti()-p0; prova('60 gare inventate: al massimo 6 danno punti',d1<=90,'+'+d1)
await db.query(`insert into auth.users(id,email) values($1,'z@x.test') on conflict do nothing`,[U('77')]); await db.query(`delete from profiles where id=$1`,[U('77')]); P.orfano=U('77')
await no('account senza profilo si crea da admin','orfano',`insert into profiles(id,nome,role) values($1,'x','admin')`,[U('77')])
for(const t of ['squadre','gare','profiles','impostazioni_app','eventi_fin']) await no('anonimo scrive in '+t,'anon',`delete from ${t} returning 1`)
for(const t of ['gare','notifiche','punti_movimenti']) {const r=await come('a1',`truncate ${t} cascade`);prova('utente svuota '+t,/permission denied/.test(r.e||''),r.e||'RIUSCITO')}
for(let i=0;i<12;i++) await come('a2',`insert into push_iscrizioni(utente_id,endpoint,p256dh,auth) values($1,$2,'a','b')`,[P.a2,'https://web.push.apple.com/'+i],true)
prova('al massimo 10 telefoni a persona',(await conta('a2','push_iscrizioni'))<=10,await conta('a2','push_iscrizioni'))
await db.query(`insert into premi_proposte(atleta_id,squadra_id,opzioni) values($1,$2,$3)`,[P.a1,S1,JSON.stringify([{id:U('88'),nome:'P',costo:5}])])
x=await come('a1',`select * from scegli_premio($1)`,[U('88')]); prova('scegliere un premio funziona',!x.e,x.e||'')
console.log(`\nTOTALE ok ${ok}, buchi ${ko}`)
process.exit(ko?1:0)
