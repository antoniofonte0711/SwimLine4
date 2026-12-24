-- ============================================
-- SwimLine4 — 87: chi ha accettato l'informativa privacy, quale versione e quando — 23 dicembre 2026
-- - in registrazione la casella c'era già: ora la risposta finisce in una tabella che nessuno può ritoccare
-- - al primo accesso (e ogni volta che cambia VERSIONE_INFORMATIVA in src/lib/privacy.js) l'app la richiede
-- - sotto i 14 anni si accetta solo dichiarando di essere il genitore
-- - l'admin entrato con "Entra al suo posto" non accetta per un altro
-- L'app funziona anche prima di questa migrazione (la richiesta non compare). Si può rieseguire.
-- ============================================

create table if not exists public.privacy_accettazioni (
  persona_id uuid not null references public.profiles(id) on delete cascade,
  versione text not null check (versione ~ '^\d{4}-\d{2}-\d{2}$'),
  da_genitore boolean not null default false,
  accettata_il timestamptz not null default now(),
  primary key (persona_id, versione)
);
alter table public.privacy_accettazioni enable row level security;
revoke all on public.privacy_accettazioni from public, anon, authenticated;
grant select on public.privacy_accettazioni to authenticated;

drop policy if exists "privacy accettata lettura" on public.privacy_accettazioni;
create policy "privacy accettata lettura" on public.privacy_accettazioni for select to authenticated
  using (persona_id = (select auth.uid()) or (select public.is_admin()));

-- Il link di "Entra al suo posto" vale al massimo un'ora: se l'accesso di questa sessione è arrivato
-- entro un'ora da un ingresso dell'admin può essere lui. Se era la persona vera, si richiede la volta dopo.
create or replace function public.forse_admin_al_suo_posto()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from accessi_admin a,
      (select to_timestamp((auth.jwt() -> 'amr' -> 0 ->> 'timestamp')::double precision) as entrato) s
    where a.target_id = auth.uid()
      and a.created_at between s.entrato - interval '61 minutes' and s.entrato + interval '1 minute')
$$;
revoke all on function public.forse_admin_al_suo_posto() from public, anon, authenticated;

-- L'ultima versione accettata (null se nessuna) e se in questa sessione si può chiedere
create or replace function public.stato_privacy()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when auth.uid() is not null then jsonb_build_object(
    'versione', (select max(versione) from privacy_accettazioni where persona_id = auth.uid()),
    'chiedi', not forse_admin_al_suo_posto()) end
$$;
revoke all on function public.stato_privacy() from public, anon;
grant execute on function public.stato_privacy() to authenticated;

create or replace function public.accetta_privacy(p_versione text, p_genitore boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_ruolo text;
  v_sotto boolean;
begin
  select role, coalesce(sotto_14(id), false) into v_ruolo, v_sotto from profiles where id = auth.uid();
  if v_ruolo is null then raise exception 'Devi prima entrare nel tuo account'; end if;
  if forse_admin_al_suo_posto() then raise exception 'Può accettare solo la persona, non l''amministratore al suo posto'; end if;
  v_sotto := v_sotto and v_ruolo = 'atleta';
  if v_sotto and p_genitore is not true then raise exception 'Sotto i 14 anni serve il consenso di un genitore'; end if;
  insert into privacy_accettazioni (persona_id, versione, da_genitore) values (auth.uid(), p_versione, v_sotto)
  on conflict do nothing;
end $$;
revoke all on function public.accetta_privacy(text, boolean) from public, anon;
grant execute on function public.accetta_privacy(text, boolean) to authenticated;

-- Registrazione: la casella spuntata nel form (dati dell'account) diventa una riga qui
create or replace function public.trg_privacy_in_registrazione()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into privacy_accettazioni (persona_id, versione, da_genitore)
  select new.id, u.raw_user_meta_data ->> 'privacy_versione', coalesce(u.raw_user_meta_data ->> 'consenso_genitore', '') = 'true'
  from auth.users u where u.id = new.id and u.raw_user_meta_data ->> 'privacy_versione' is not null
  on conflict do nothing;
  return new;
exception when others then
  return new; -- mai bloccare una registrazione: al primo accesso l'app lo richiede
end $$;
revoke all on function public.trg_privacy_in_registrazione() from public, anon, authenticated;
drop trigger if exists privacy_in_registrazione on public.profiles;
create trigger privacy_in_registrazione after insert on public.profiles
  for each row execute function public.trg_privacy_in_registrazione();

-- Chi si era già registrato: vale la versione che aveva accettato allora, con la data dell'iscrizione
insert into public.privacy_accettazioni (persona_id, versione, da_genitore, accettata_il)
select p.id, u.raw_user_meta_data ->> 'privacy_versione', coalesce(u.raw_user_meta_data ->> 'consenso_genitore', '') = 'true', u.created_at
from public.profiles p join auth.users u on u.id = p.id
where u.raw_user_meta_data ->> 'privacy_versione' ~ '^\d{4}-\d{2}-\d{2}$'
on conflict do nothing;

-- copia notturna: aggiunge la tabella all'elenco di fai_copia (come la migrazione 86)
do $$
declare d text;
begin
  if to_regprocedure('copie.fai_copia()') is null then return; end if;
  select pg_get_functiondef('copie.fai_copia()'::regprocedure) into d;
  if position('''privacy_accettazioni''' in d) = 0 and position('''gare_commenti''' in d) > 0 then
    execute replace(d, '''gare_commenti''', '''gare_commenti'', ''privacy_accettazioni''');
  end if;
end $$;
