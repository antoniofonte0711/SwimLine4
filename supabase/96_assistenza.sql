-- ============================================
-- Migrazione 96: assistenza (25/12/2026)
-- Le segnalazioni diventano una bacheca: stato, urgenza, società e risposte. Chi ha scritto vede a che punto è
-- e, se il problema c'è ancora, lo dice: torna in cima, urgente.
-- Si può rieseguire. Va eseguita dopo la 95 e prima dell'app.
-- ============================================

alter table public.segnalazioni add column if not exists stato text not null default 'nuova';
alter table public.segnalazioni add column if not exists urgente boolean not null default false;
alter table public.segnalazioni add column if not exists societa_id uuid references public.societa(id) on delete set null;
-- le risposte stanno nella riga (così entrano nella copia notturna): [{ admin, testo, il }]
alter table public.segnalazioni add column if not exists risposte jsonb not null default '[]'::jsonb;
alter table public.segnalazioni add column if not exists aggiornata_il timestamptz not null default now();
alter table public.segnalazioni drop constraint if exists segnalazioni_stato_check;
alter table public.segnalazioni add constraint segnalazioni_stato_check check (stato in ('nuova', 'ancora', 'vista', 'in_corso', 'risolta'));

-- la società di una persona: quella del suo gruppo, o quella di cui è capo
create or replace function public.societa_di(p_persona uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(
    (select s.societa_id from profiles p join squadre s on s.id = p.squadra_id where p.id = p_persona),
    (select id from societa where capo_id = p_persona order by nome limit 1))
$$;
revoke all on function public.societa_di(uuid) from public, anon, authenticated;

-- chi scrive non decide stato, urgenza o società: li mette il database. L'admin invece può aggiungere attività sue
create or replace function public.trg_segnalazione_nuova()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not coalesce(public.is_admin(), false) then
    new.stato := 'nuova'; new.urgente := false; new.risposte := '[]'::jsonb; new.societa_id := societa_di(new.autore_id);
  end if;
  new.aggiornata_il := now();
  return new;
end $$;
revoke all on function public.trg_segnalazione_nuova() from public, anon, authenticated;
drop trigger if exists segnalazione_nuova on public.segnalazioni;
create trigger segnalazione_nuova before insert on public.segnalazioni for each row execute function public.trg_segnalazione_nuova();

update public.segnalazioni set societa_id = public.societa_di(autore_id) where societa_id is null and autore_id is not null;

-- il limite di 10 al giorno non vale per le attività dell'admin
create or replace function public.trg_segnalazioni_massimo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  perform pg_advisory_xact_lock(hashtext('segnalazioni:' || auth.uid()::text));
  new.created_at := now();
  if not coalesce(public.is_admin(), false) and (select count(*) from segnalazioni where autore_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Hai già mandato 10 segnalazioni oggi: riprova domani';
  end if;
  return new;
end $$;
revoke all on function public.trg_segnalazioni_massimo() from public, anon, authenticated;

-- "Visto", "In corso", "Risolto" e l'urgenza, dalla bacheca. Vuoto = non cambia
create or replace function public.assistenza_cambia(p_id uuid, p_stato text default null, p_urgente boolean default null)
returns void language plpgsql security definer set search_path = public as $$
declare v record;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Solo l''amministratore'; end if;
  select autore_id, stato, testo into v from segnalazioni where id = p_id for update;
  if not found then raise exception 'Segnalazione non trovata'; end if;
  update segnalazioni set stato = coalesce(p_stato, stato), urgente = coalesce(p_urgente, urgente), aggiornata_il = now() where id = p_id;
  if p_stato is distinct from v.stato and p_stato in ('vista', 'risolta') and v.autore_id is distinct from auth.uid() then
    perform crea_notifica(v.autore_id, 'assistenza',
      case p_stato when 'vista' then 'Abbiamo visto il tuo problema' else 'Problema risolto' end,
      case p_stato when 'vista' then 'Lo stiamo guardando: ' else 'Controlla e, se c''è ancora, scrivicelo dal Profilo: ' end || left(v.testo, 120),
      '/profilo#assistenza', p_stato || ':' || p_id);
  end if;
end $$;
revoke all on function public.assistenza_cambia(uuid, text, boolean) from public, anon;
grant execute on function public.assistenza_cambia(uuid, text, boolean) to authenticated;

-- risposta: l'admin a chi ha scritto, o chi ha scritto all'admin. p_ancora = "il problema c'è ancora"
create or replace function public.assistenza_scrivi(p_id uuid, p_testo text, p_ancora boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v record; v_admin boolean := coalesce(public.is_admin(), false); v_chi text; d uuid; v_testo text := trim(coalesce(p_testo, ''));
begin
  select autore_id, stato, risposte into v from segnalazioni where id = p_id for update;
  if not found or not (v_admin or v.autore_id = auth.uid()) then raise exception 'Segnalazione non trovata'; end if;
  if length(v_testo) not between 1 and 1000 then raise exception 'Scrivi il messaggio (massimo 1000 lettere)'; end if;
  if jsonb_array_length(v.risposte) >= 30 then raise exception 'Qui ci sono già troppi messaggi: apri una segnalazione nuova'; end if;
  v_admin := v.autore_id is distinct from auth.uid(); -- sulle proprie, l'admin scrive come autore
  update segnalazioni set risposte = risposte || jsonb_build_object('admin', v_admin, 'testo', v_testo, 'il', now()),
    stato = case when p_ancora and not v_admin then 'ancora' else stato end,
    urgente = urgente or (p_ancora and not v_admin), aggiornata_il = now()
  where id = p_id;
  if v_admin then
    perform crea_notifica(v.autore_id, 'assistenza', 'Risposta dall''assistenza', left(v_testo, 200), '/profilo#assistenza', null);
  else
    select trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')) into v_chi from profiles where id = auth.uid();
    for d in select id from profiles where role = 'admin' and eliminato_il is null and id <> auth.uid() loop
      perform crea_notifica(d, 'segnalazione', case when p_ancora then 'URGENTE: il problema c''è ancora' else 'Messaggio in assistenza' end,
        coalesce(nullif(v_chi, ''), 'Un utente') || ': ' || left(v_testo, 140), '/admin?sezione=segnalazioni', null);
    end loop;
  end if;
end $$;
revoke all on function public.assistenza_scrivi(uuid, text, boolean) from public, anon;
grant execute on function public.assistenza_scrivi(uuid, text, boolean) to authenticated;

-- le mie, per il Profilo
create or replace function public.mie_segnalazioni()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'testo', testo, 'stato', stato, 'risposte', risposte, 'creata_il', created_at)
    order by aggiornata_il desc), '[]'::jsonb)
  from (select * from segnalazioni where autore_id = auth.uid() order by aggiornata_il desc limit 20) s
$$;
revoke all on function public.mie_segnalazioni() from public, anon;
grant execute on function public.mie_segnalazioni() to authenticated;

-- la Dashboard conta solo quelle ancora aperte
create or replace function public.admin_statistiche()
returns json language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'Solo per l''amministratore'; end if;
  return json_build_object(
    'nuovi_utenti_7gg', (select count(*) from auth.users where created_at > now() - interval '7 days'),
    'accessi_7gg', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
    'coach_in_attesa', (select count(*) from public.profiles where role = 'coach_in_attesa'),
    'allenamenti_in_programma', (select count(*) from public.allenamenti_squadra where pubblicato and data >= current_date),
    'segnalazioni', (select count(*) from public.segnalazioni where stato <> 'risolta')
  );
end $$;
revoke all on function public.admin_statistiche() from public, anon;
grant execute on function public.admin_statistiche() to authenticated;
