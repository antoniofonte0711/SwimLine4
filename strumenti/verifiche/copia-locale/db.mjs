// Copia della banca dati (solo struttura, nessun dato vero) sul PC: si attacca questa, mai quella vera.
// Due motori: PGlite (dentro la memoria, una connessione sola) oppure un Postgres vero locale (campo-vero.mjs),
// che serve per le prove con più richieste nello stesso istante.
import fs from 'fs'
import { fileURLToPath } from 'url'
const R=fileURLToPath(new URL('../../../supabase/',import.meta.url))
export const FINO=Number(process.env.FINO_A||999) // es. FINO_A=73: la banca dati prima della migrazione 74

// Quello che su Supabase c'è già (accessi, archivio file, chiamate, sveglie): qui è finto
export const BASE=`
 create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create role supabase_auth_admin nologin;
 create schema auth; create schema storage; create schema extensions; create schema net; create schema cron; create schema vault;
 create extension pgcrypto with schema extensions; create extension "uuid-ossp" with schema extensions;
 grant usage on schema public,auth,storage,extensions,net to anon,authenticated,service_role;
 set search_path=public,extensions;
 create table auth.users(id uuid primary key default gen_random_uuid(), email text, encrypted_password text, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}', email_confirmed_at timestamptz, confirmed_at timestamptz, last_sign_in_at timestamptz, banned_until timestamptz, recovery_sent_at timestamptz, recovery_token text, created_at timestamptz default now(), updated_at timestamptz default now(), aud text, role text, instance_id uuid, confirmation_token text,email_change text,email_change_token_new text);
 create table auth.mfa_factors(id uuid default gen_random_uuid(), user_id uuid, status text);
 create table auth.sessions(id uuid, user_id uuid); create table auth.refresh_tokens(id bigint,user_id text); create table auth.identities(id uuid,user_id uuid,provider_id text,identity_data jsonb,provider text,last_sign_in_at timestamptz,created_at timestamptz,updated_at timestamptz);
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
 create function auth.role() returns text language sql stable as $$select auth.jwt()->>'role'$$;
 create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,owner uuid,owner_id text,created_at timestamptz default now(),metadata jsonb); alter table storage.objects enable row level security;
 grant all on storage.objects, storage.buckets to anon,authenticated;
 create function storage.foldername(name text) returns text[] language sql immutable as $$select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1]$$;
 create table net.chiamate(url text, body jsonb);
 create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language plpgsql security definer as $$begin insert into net.chiamate values(url,body); return 1; end$$;
 create function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as $$select 1::bigint$$;
 create table net._http_response(id bigint,status_code int,content text,created timestamptz,error_msg text, timed_out boolean);
 create table cron.job(jobid bigint,jobname text,schedule text,command text,active boolean);
 create function cron.schedule(a text,b text,c text) returns bigint language sql as $$insert into cron.job values(1,a,b,c,true) returning 1::bigint$$;
 create function cron.unschedule(a text) returns boolean language sql as $$delete from cron.job where jobname=a; select true$$;
 create function cron.unschedule(a bigint) returns boolean language sql as $$delete from cron.job where jobid=a; select true$$;
 create publication supabase_realtime;
 alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
 alter default privileges in schema public grant all on functions to anon,authenticated,service_role;
 set check_function_bodies=off;`

// esegui(sql) = come mandare un testo SQL al motore scelto
export async function carica(esegui,{fino=FINO,extra=[],log=false}={}){
 await esegui(BASE)
 const files=fs.readdirSync(R).filter(f=>/^\d+_.*sql$/.test(f)&&parseInt(f)>=15&&parseInt(f)<=fino).sort((a,b)=>parseInt(a)-parseInt(b)||(a<b?-1:1))
 for(const f of ['struttura_attuale.sql',...files,...extra]){
  const s=fs.readFileSync(f.includes('/')?f:R+f,'utf8').replace(/create extension[^;]*;/gi,'').replace(/\r/g,'')
  try{ await esegui(s) }catch(e){ if(log) console.log(f,'->',e.message.slice(0,200)); try{await esegui('rollback')}catch{/* niente da annullare */} ; await esegui('set search_path=public,extensions; set check_function_bodies=off') }
 }
 await esegui('set search_path=public,extensions')
}

export async function crea(extra=[],log=false,fino=FINO){
 const { PGlite }=await import('@electric-sql/pglite')
 const { pgcrypto }=await import('@electric-sql/pglite/contrib/pgcrypto')
 const { uuid_ossp }=await import('@electric-sql/pglite/contrib/uuid_ossp')
 const db=new PGlite({extensions:{pgcrypto,uuid_ossp}})
 await carica((s)=>db.exec(s),{fino,extra,log})
 return db
}
