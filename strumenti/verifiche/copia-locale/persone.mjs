// Persone finte per le prove: due squadre ("Uno" e "Due"), coach, secondo coach, atleti, genitori, admin.
export const U=n=>`a0000000-0000-4000-8000-0000000000${n}`
export const P={coach1:U('01'),vice1:U('02'),attesa:U('03'),coach2:U('04'),a1:U('11'),a2:U('12'),b1:U('13'),solo:U('14'),gen:U('21'),genNo:U('22'),admin:U('99')}
export const S1=U('51'),S2=U('52')

// q(sql, parametri) = come eseguire un comando da padrone della banca dati
export async function popola(q){
 await q(`set session_replication_role=replica;`)
 for(const [n,id] of Object.entries(P)) await q(`insert into auth.users(id,email) values($1,$2)`,[id,n+'@prova.test'])
 const ruolo={coach1:'coach',vice1:'coach',coach2:'coach',attesa:'coach_in_attesa',gen:'genitore',genNo:'genitore',admin:'admin'}
 const sq={coach1:S1,vice1:S1,coach2:S2,a1:S1,a2:S1,b1:S2,gen:S1,genNo:S1}
 for(const [n,id] of Object.entries(P)) await q(`insert into profiles(id,nome,cognome,role,data_nascita) values($1,$2,$3,$4,'2012-03-03')`,[id,n,'C'+n,ruolo[n]||'atleta'])
 await q(`insert into squadre(id,nome,coach_id) values($1,'Uno',$2),($3,'Due',$4)`,[S1,P.coach1,S2,P.coach2])
 for(const [n,s] of Object.entries(sq)) await q(`update profiles set squadra_id=$1 where id=$2`,[s,P[n]])
 await q(`insert into coach_squadra(squadra_id,coach_id,stato) values($1,$2,'approvato')`,[S1,P.vice1])
 await q(`insert into genitori_figli(genitore_id,atleta_id,stato) values($1,$2,'approvato'),($3,$4,'in_attesa')`,[P.gen,P.a1,P.genNo,P.a2])
 for(const a of ['a1','a2','b1']){
  await q(`insert into allenamenti(atleta_id,tipo_lavoro,distanza,stile,passaggi,data_allenamento) values($1,'A2',100,'Dorso','["1:10.00"]',current_date-5)`,[P[a]])
  await q(`insert into gare(atleta_id,nome_gara,distanza,stile,tempo,data_gara,vasca,note) values($1,'G',100,'Dorso','1:08.00',current_date-9,25,'nota privata')`,[P[a]])
  await q(`insert into presenze(atleta_id,data,stato) values($1,current_date-5,'presente')`,[P[a]])
  await q(`insert into atleta_riferimenti(atleta_id,note) values($1,'x')`,[P[a]])
  await q(`insert into riscaldamenti(atleta_id,gara,righe) values($1,'G','[]')`,[P[a]])
  await q(`insert into storage.objects(bucket_id,name) values('documenti-atleti',$1::uuid::text||'/certificato.pdf')`,[P[a]])
  await q(`insert into punti_movimenti(atleta_id,squadra_id,punti,motivo,riferimento) values($1,$2,10,'x','x:'||$1::uuid::text)`,[P[a],sq[a]])
 }
 await q(`insert into allenamenti_squadra(squadra_id,coach_id,data,titolo,righe,visibilita,pubblicato) values($1,$2,current_date,'T','[]','squadra',true),($3,$4,current_date,'T','[]','squadra',true)`,[S1,P.coach1,S2,P.coach2])
 await q(`insert into segreti values('chiave_interna',repeat('k',36)),('url_funzioni','http://x') on conflict do nothing`)
 await q(`set session_replication_role=origin`)
}
