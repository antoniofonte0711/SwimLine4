// Il campo di prova: copia della banca dati piena di persone finte, e la funzione come() per agire come una di loro.
// const { come, root, conta, db }=await campo()
//   come('a1', sql, parametri)        -> esegue come l'atleta a1 e poi ANNULLA
//   come('a1', sql, parametri, true)  -> esegue e CONFERMA
//   root(sql, parametri)              -> esegue da padrone (per controllare cos'è successo davvero)
import { crea, FINO } from './db.mjs'
import { P, S1, S2, U, popola } from './persone.mjs'
export { P, S1, S2, U }

export async function campo({extra=[],log=false,fino=FINO}={}){
 const db=await crea(extra,log,fino)
 const root=async(s,p=[])=>(await db.query(s,p)).rows
 await popola(async(s,p)=>p?db.query(s,p):db.exec(s))
 async function come(chi,sql,par=[],tieni=false){
  await db.exec('begin')
  try{
   await db.exec(`set local role ${chi==='anon'?'anon':'authenticated'}`)
   await db.query(`select set_config('request.jwt.claims',$1,true)`,[JSON.stringify(chi==='anon'?{role:'anon'}:{sub:P[chi]||chi,role:'authenticated'})])
   const r=await db.query(sql,par)
   await db.exec(tieni?'commit':'rollback'); return {r:r.rows,n:Math.max(r.affectedRows??0,r.rows.length)}
  }catch(e){ await db.exec('rollback'); return {e:e.message} }
 }
 const conta=async(chi,t,w='true')=>{const x=await come(chi,`select count(*)::int n from ${t} where ${w}`);return x.e?0:x.r[0].n}
 return { db, root, come, conta }
}
