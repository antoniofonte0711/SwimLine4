-- ============================================
-- Migrazione 90: si entra solo col codice (Antonio, 25/12/2026)
-- Ogni società ha un codice univoco, creato quando l'admin crea la società. Atleti, genitori e coach
-- scrivono il codice, poi scelgono la squadra della società; decide sempre il coach.
-- Le squadre senza società hanno un codice loro. Nessuna squadra è visibile a chi ne è fuori.
-- ============================================

-- una riga per società, oppure per squadra senza società. Tabella chiusa: si legge solo con le funzioni
create table if not exists public.codici_ingresso (
  id uuid primary key default gen_random_uuid(),
  societa_id uuid unique references public.societa(id) on delete cascade,
  squadra_id uuid unique references public.squadre(id) on delete cascade,
  codice text not null unique,
  check ((societa_id is null) <> (squadra_id is null))
);
alter table public.codici_ingresso enable row level security;
revoke all on public.codici_ingresso from anon, authenticated;

create or replace function public.genera_codice_ingresso()
returns text language sql volatile set search_path = public as $$
  -- 8 caratteri senza lettere che si confondono (0/O, 1/I); i byte 6-9 di un uuid non sono tutti casuali
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b, i) % 32 + 1, 1), '' order by i)
  from (select uuid_send(gen_random_uuid()) b) u, unnest(array[0, 1, 2, 3, 10, 11, 12, 13]) i
$$;
revoke all on function public.genera_codice_ingresso() from public, anon, authenticated;

create or replace function public.codice_pulito(p_codice text)
returns text language sql immutable as $$
  select upper(regexp_replace(coalesce(p_codice, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

-- la squadra scelta appartiene davvero a quel codice?
create or replace function public.codice_apre(p_codice text, p_squadra uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from codici_ingresso c join squadre s on s.id = p_squadra
    where c.codice = codice_pulito(p_codice) and (c.squadra_id = s.id or c.societa_id = s.societa_id))
$$;
revoke all on function public.codice_apre(text, uuid) from public, anon, authenticated;

-- codice corretto: il nome e le squadre tra cui scegliere (anche in registrazione)
create or replace function public.controlla_codice(p_codice text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nome', coalesce(so.nome, sq.nome), 'squadre', coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome, 'con_coach', s.coach_id is not null) order by s.nome)
    from squadre s where s.id = c.squadra_id or s.societa_id = c.societa_id), '[]'::jsonb))
  from codici_ingresso c
  left join societa so on so.id = c.societa_id
  left join squadre sq on sq.id = c.squadra_id
  where c.codice = codice_pulito(p_codice)
$$;
revoke all on function public.controlla_codice(text) from public;
grant execute on function public.controlla_codice(text) to anon, authenticated;

-- chi vede una squadra: chi ne fa parte, la allena, la guida come capo società, è genitore di chi c'è o ha una richiesta
create or replace function public.vedo_squadra(p_squadra uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_admin(), false)
    or exists (select 1 from profiles where id = auth.uid() and squadra_id = p_squadra)
    or exists (select 1 from squadre s left join societa so on so.id = s.societa_id
               where s.id = p_squadra and (s.coach_id = auth.uid() or so.capo_id = auth.uid()))
    or exists (select 1 from coach_squadra where squadra_id = p_squadra and coach_id = auth.uid())
    or exists (select 1 from richieste_squadra where squadra_id = p_squadra and persona_id = auth.uid() and stato = 'in_attesa')
    or exists (select 1 from genitori_figli g join profiles f on f.id = g.atleta_id
               where g.genitore_id = auth.uid() and g.stato = 'approvato' and f.squadra_id = p_squadra)
$$;
revoke all on function public.vedo_squadra(uuid) from public;
grant execute on function public.vedo_squadra(uuid) to anon, authenticated;

drop policy if exists "tutti vedono le squadre" on public.squadre;
create policy "tutti vedono le squadre" on public.squadre for select using (public.vedo_squadra(id));

-- nessuna richiesta di entrare se non passa dal codice (le funzioni qui sotto lo segnano)
create or replace function public.richiede_codice()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('swimline.codice_ok', true), '') <> new.squadra_id::text then
    raise exception 'Per entrare serve il codice: chiedilo al coach';
  end if;
  return new;
end $$;
drop trigger if exists serve_il_codice on public.richieste_squadra;
create trigger serve_il_codice before insert on public.richieste_squadra
  for each row when (new.tipo = 'domanda') execute function public.richiede_codice();
drop trigger if exists serve_il_codice on public.coach_squadra;
create trigger serve_il_codice before insert on public.coach_squadra
  for each row when (new.stato = 'in_attesa') execute function public.richiede_codice();

-- le vecchie strade per nome: chi ha ancora l'app vecchia legge cosa fare
create or replace function public.chiedi_di_entrare(p_nome text)
returns text language plpgsql security definer set search_path = public as $$
begin raise exception 'Ora si entra col codice: aggiorna l''app e scrivi il codice che ti dà il coach'; end $$;
create or replace function public.chiedi_di_allenare(p_nome text)
returns text language plpgsql security definer set search_path = public as $$
begin raise exception 'Ora si entra col codice: aggiorna l''app e scrivi il codice che ti dà il coach'; end $$;

-- la richiesta vera: atleta e genitore chiedono di entrare, il coach chiede di allenare
create or replace function public.invia_richiesta_codice(p_persona uuid, p_squadra uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_io record; v_s record;
begin
  select id, nome, cognome, role, squadra_id into v_io from profiles where id = p_persona and eliminato_il is null;
  select id, nome, coach_id into v_s from squadre where id = p_squadra;
  if v_io.id is null or v_s.id is null then raise exception 'Squadra non trovata'; end if;
  perform set_config('swimline.codice_ok', p_squadra::text, true);
  if v_io.role in ('coach', 'coach_in_attesa') then
    if v_s.coach_id is null then raise exception 'Questa squadra non ha ancora un titolare: se sei tu, usa il codice titolare'; end if;
    if v_s.coach_id = v_io.id then raise exception 'Sei già il primo coach di questa squadra'; end if;
    if exists (select 1 from coach_squadra where coach_id = v_io.id and stato = 'approvato') then
      raise exception 'Alleni già in un''altra squadra come secondo coach';
    end if;
    if exists (select 1 from squadre where coach_id = v_io.id) then
      raise exception 'Sei il titolare di una squadra: per cambiarla scrivi all''amministratore';
    end if;
    insert into coach_squadra (squadra_id, coach_id) values (p_squadra, v_io.id)
      on conflict (squadra_id, coach_id) do update set chiesto_il = now() where coach_squadra.stato = 'in_attesa';
    perform crea_notifica(v_s.coach_id, 'coach_squadra', 'Un coach chiede di allenare con te',
      trim(coalesce(v_io.nome, '') || ' ' || coalesce(v_io.cognome, '')) || ' chiede di allenare ' || v_s.nome
        || ' insieme a te. Approva o rifiuta dalla pagina Oggi.', '/dashboard', 'coach_squadra:' || v_io.id);
  else
    if v_io.squadra_id = p_squadra then raise exception 'Sei già in questa squadra'; end if;
    if regola_squadra(p_squadra, 's_iscrizioni') then raise exception 'Questa squadra al momento non accetta nuove iscrizioni'; end if;
    insert into richieste_squadra (squadra_id, persona_id, richiesta_da, tipo)
      values (p_squadra, v_io.id, v_io.id, 'domanda')
      on conflict (squadra_id, persona_id) where stato = 'in_attesa' do nothing;
    if found then perform avvisa_coach_domanda(p_squadra, v_io.id); end if;
  end if;
  return v_s.nome;
end $$;
revoke all on function public.invia_richiesta_codice(uuid, uuid) from public, anon, authenticated;

create or replace function public.entra_con_codice(p_codice text, p_squadra uuid)
returns text language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not codice_apre(p_codice, p_squadra) then raise exception 'Codice non valido'; end if;
  return invia_richiesta_codice(auth.uid(), p_squadra);
end $$;
revoke all on function public.entra_con_codice(text, uuid) from public, anon;
grant execute on function public.entra_con_codice(text, uuid) to authenticated;

-- la richiesta di chi si registra (parte dopo on_auth_user_created, che crea il profilo).
-- Non blocca mai la registrazione: se qualcosa non va, la persona riprova da dentro l'app
create or replace function public.registrazione_con_codice()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_codice text := new.raw_user_meta_data->>'codice_ingresso'; v_squadra uuid;
begin
  if v_codice is null then return new; end if;
  select id into v_squadra from squadre where id::text = new.raw_user_meta_data->>'squadra_codice';
  if v_squadra is null or not codice_apre(v_codice, v_squadra) then return new; end if;
  begin
    perform invia_richiesta_codice(new.id, v_squadra);
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public.registrazione_con_codice() from public, anon, authenticated;
drop trigger if exists zz_codice_squadra on auth.users;
create trigger zz_codice_squadra after insert on auth.users
  for each row execute function public.registrazione_con_codice();

-- i coach vedono il codice da dare: quello della società, o quello della squadra se non ne ha
create or replace function public.codice_ingresso_squadra(p_squadra uuid)
returns text language sql stable security definer set search_path = public as $$
  select substr(c.codice, 1, 4) || '-' || substr(c.codice, 5)
  from squadre s join codici_ingresso c on c.squadra_id = s.id or c.societa_id = s.societa_id
  where s.id = p_squadra and public.sono_coach_squadra(p_squadra)
$$;
revoke all on function public.codice_ingresso_squadra(uuid) from public, anon;
grant execute on function public.codice_ingresso_squadra(uuid) to authenticated;

-- cambiare: il coach solo il codice della propria squadra senza società; quello della società lo cambia l'admin
create or replace function public.nuovo_codice_ingresso(p_squadra uuid)
returns text language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.sono_coach_squadra(p_squadra), false) then raise exception 'Non puoi gestire questa squadra'; end if;
  update codici_ingresso set codice = genera_codice_ingresso() where squadra_id = p_squadra;
  if not found then raise exception 'Il codice della società lo cambia l''amministratore'; end if;
  return codice_ingresso_squadra(p_squadra);
end $$;
revoke all on function public.nuovo_codice_ingresso(uuid) from public, anon;
grant execute on function public.nuovo_codice_ingresso(uuid) to authenticated;

create or replace function public.admin_codici_societa()
returns table (societa_id uuid, codice text) language sql stable security definer set search_path = public as $$
  select c.societa_id, substr(c.codice, 1, 4) || '-' || substr(c.codice, 5)
  from codici_ingresso c where c.societa_id is not null and coalesce(public.is_admin(), false)
$$;
revoke all on function public.admin_codici_societa() from public, anon;
grant execute on function public.admin_codici_societa() to authenticated;

create or replace function public.admin_nuovo_codice_societa(p_societa uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Solo l''amministratore'; end if;
  update codici_ingresso set codice = genera_codice_ingresso() where societa_id = p_societa;
end $$;
revoke all on function public.admin_nuovo_codice_societa(uuid) from public, anon;
grant execute on function public.admin_nuovo_codice_societa(uuid) to authenticated;

-- il codice nasce da solo con la società, o con la squadra che non ne ha una
create or replace function public.codice_alla_societa()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into codici_ingresso (societa_id, codice) values (new.id, genera_codice_ingresso()) on conflict (societa_id) do nothing;
  return new;
end $$;
revoke all on function public.codice_alla_societa() from public, anon, authenticated;
drop trigger if exists codice_societa on public.societa;
create trigger codice_societa after insert on public.societa
  for each row execute function public.codice_alla_societa();

create or replace function public.codice_alla_squadra()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.societa_id is null then
    insert into codici_ingresso (squadra_id, codice) values (new.id, genera_codice_ingresso()) on conflict (squadra_id) do nothing;
  else
    delete from codici_ingresso where squadra_id = new.id;
  end if;
  return new;
end $$;
revoke all on function public.codice_alla_squadra() from public, anon, authenticated;
drop trigger if exists codice_squadra on public.squadre;
create trigger codice_squadra after insert or update of societa_id on public.squadre
  for each row execute function public.codice_alla_squadra();

insert into public.codici_ingresso (societa_id, codice)
  select id, public.genera_codice_ingresso() from public.societa on conflict (societa_id) do nothing;
insert into public.codici_ingresso (squadra_id, codice)
  select id, public.genera_codice_ingresso() from public.squadre where societa_id is null on conflict (squadra_id) do nothing;
