-- ============================================
-- Migrazione 101: rinforzi per il lancio (25/12/2026). Va eseguita dopo la 100 e prima delle funzioni e dell'app.
-- Si può rieseguire.
-- ============================================

-- 1) Amministratore con il codice dal telefono (due passaggi). Finché non lo attiva non cambia niente; dopo,
--    chi ha solo la password non è admin: né nel Pannello, né nelle regole dei dati, né nelle funzioni del server.
--    Telefono perso: si toglie il "factor" da Supabase › Authentication › Users.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin')
    and (coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors where user_id = auth.uid() and status::text = 'verified'))
$$;

-- 2) Freno generale: vero se p_chiave ha già fatto p_max cose nel periodo, altrimenti segna questa
create or replace function public.troppo_spesso(p_chiave text, p_max integer, p_ogni interval)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('freno:' || p_chiave));
  delete from limiti_call where il < now() - interval '1 day';
  if (select count(*) from limiti_call where chiave = p_chiave and il > now() - p_ogni) >= p_max then return true; end if;
  insert into limiti_call (chiave) values (p_chiave);
  return false;
end $$;
revoke all on function public.troppo_spesso(text, integer, interval) from public, anon, authenticated;

-- l'impronta dell'indirizzo di chi chiama; vuota se non si conosce
create or replace function public.impronta_indirizzo()
returns text language sql stable security definer set search_path = public as $$
  select md5(nullif(trim(coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1))), ''))
  from (select nullif(current_setting('request.headers', true), '')::jsonb h) x
$$;
revoke all on function public.impronta_indirizzo() from public, anon, authenticated;

-- 3) "Aggiungere e togliere persone" spento per i coach: valeva solo nell'app
create or replace function public.gestisco_persone(p_squadra uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_admin(), false) or coalesce(public.sono_capo_di(p_squadra), false) or coalesce(public.regola_squadra(p_squadra, 'c_persone'), false)
$$;
revoke all on function public.gestisco_persone(uuid) from public, anon, authenticated;

-- 4) Cercare una persona con l'email: chi non è della squadra compare solo con le iniziali, e al massimo 40 ricerche l'ora
create or replace function public.cerca_persone(p_testo text, p_squadra uuid)
returns table(id uuid, nome text, cognome text, ruolo text, squadra_id uuid, squadra_nome text, richiesta_in_attesa boolean)
language plpgsql volatile security definer set search_path = public as $$
#variable_conflict use_column
declare t text := lower(trim(coalesce(p_testo, ''))); v_admin boolean := coalesce(public.is_admin(), false);
begin
  if not coalesce(public.sono_coach_squadra(p_squadra), false) then raise exception 'Non puoi gestire questa squadra'; end if;
  if not public.gestisco_persone(p_squadra) then raise exception 'In questa squadra non puoi aggiungere o togliere persone'; end if;
  if length(t) < 2 then return; end if;
  if position('@' in t) > 0 and not v_admin and troppo_spesso('cerca:' || auth.uid(), 40, interval '1 hour') then
    raise exception 'Hai cercato troppe email: riprova tra un''ora';
  end if;
  return query
    select p.id, case when x.vede then p.nome else left(trim(p.nome), 1) || '.' end, case when x.vede then p.cognome else left(trim(p.cognome), 1) || '.' end, p.role,
      case when v_admin or p.squadra_id = p_squadra then p.squadra_id end,
      case when v_admin or p.squadra_id = p_squadra then s.nome
           when p.squadra_id is not null then 'un''altra squadra' end,
      exists (select 1 from richieste_squadra r where r.squadra_id = p_squadra and r.persona_id = p.id and r.stato = 'in_attesa')
    from profiles p
    left join auth.users u on u.id = p.id
    left join squadre s on s.id = p.squadra_id
    cross join lateral (select coalesce(v_admin or p.squadra_id = p_squadra or p.id = auth.uid()
      or exists (select 1 from richieste_squadra r where r.squadra_id = p_squadra and r.persona_id = p.id
                 and r.tipo = 'domanda' and r.stato = 'in_attesa'), false) as vede) x
    where p.role in ('atleta', 'genitore', 'admin') and p.eliminato_il is null
      and (
        lower(u.email) = t
        or (x.vede and (position(t in lower(coalesce(p.nome, '') || ' ' || coalesce(p.cognome, ''))) > 0
          or position(t in lower(coalesce(p.cognome, '') || ' ' || coalesce(p.nome, ''))) > 0))
      )
    order by p.cognome, p.nome
    limit 20;
end $$;

-- 5) Lista d'attesa: due fratelli con la stessa email del genitore restano tutti e due
drop index if exists public.atleti_attesi_email;
create unique index if not exists atleti_attesi_email_nome on public.atleti_attesi (squadra_id, email, lower(nome));
-- un invito solo per squadra: quello con il mio nome, se c'è. Se ho già chiesto di entrare non ne compare un altro
create or replace function public.mi_aspettano()
returns table (id uuid, squadra text, societa text)
language sql stable security definer set search_path = public as $$
  select x.id, x.squadra, x.societa from (
    select distinct on (a.squadra_id) a.id, s.nome squadra, so.nome societa, a.creato_il
    from auth.users u
    join profiles p on p.id = u.id and p.eliminato_il is null and p.squadra_id is null and p.role in ('atleta', 'admin')
    join atleti_attesi a on a.email = lower(u.email) and a.entrato_il is null and a.profilo_id is null
    join squadre s on s.id = a.squadra_id left join societa so on so.id = s.societa_id
    where u.id = auth.uid() and u.email_confirmed_at is not null
      and not exists (select 1 from richieste_squadra r where r.persona_id = u.id and r.squadra_id = a.squadra_id and r.stato = 'in_attesa')
    order by a.squadra_id, (lower(a.nome) = lower(trim(p.nome))) desc nulls last, a.creato_il desc
  ) x order by x.creato_il desc limit 3
$$;

-- 6) Ritocchi dentro funzioni che per il resto non cambiano (come nella 100: se il testo atteso manca, si ferma)
do $$
declare
  c record; d text;
  k_persone constant text := chr(10) || '  if not public.gestisco_persone(%s) then raise exception ''In questa squadra non puoi aggiungere o togliere persone''; end if;';
  k_no_robot constant text := 'if coalesce(p_dati ->> ''sito'', '''') <> '''' then return; end if; -- casella nascosta: la riempiono solo i robot';
begin
  for c in select * from (values
    ('public.attesi_importa(uuid,jsonb)', 'on conflict (squadra_id, email) do nothing', 'on conflict (squadra_id, email, lower(nome)) do nothing'),
    ('public.iscrizione_chiudi(uuid,uuid)', 'on conflict (squadra_id, email) do nothing', 'on conflict (squadra_id, email, lower(nome)) do nothing'),
    ('public.chiedi_ingresso(uuid,uuid)', 'if v_ruolo is null then raise exception ''Persona non trovata''; end if;',
     'if v_ruolo is null then raise exception ''Persona non trovata''; end if;' || format(k_persone, 'p_squadra')),
    ('public.togli_da_squadra(uuid)', 'if v_ruolo = ''coach'' then', ltrim(format(k_persone, 'v_squadra'), chr(10) || ' ') || chr(10) || '  if v_ruolo = ''coach'' then'),
    ('public.togli_e_cancella_attivita(uuid,uuid)', 'select squadra_id, role into v_squadra, v_ruolo from profiles where id = p_persona for update;',
     ltrim(format(k_persone, 'p_squadra'), chr(10) || ' ') || chr(10) || '  select squadra_id, role into v_squadra, v_ruolo from profiles where id = p_persona for update;'),
    ('vedo_gare_compagni', 'when io.role = ''admin'' then true', 'when public.is_admin() then true'),
    -- modulo pubblico: al massimo 8 iscrizioni l'ora dallo stesso indirizzo
    ('public.modulo_invia(text,jsonb)', 'perform 1 from societa where id = v_societa for update;',
     k_no_robot || chr(10) || '  if impronta_indirizzo() is not null and troppo_spesso(''modulo:'' || impronta_indirizzo(), 8, interval ''1 hour'') then' || chr(10)
       || '    raise exception ''Troppe richieste da questo collegamento: riprova tra un''''ora'';' || chr(10) || '  end if;' || chr(10)
       || '  perform 1 from societa where id = v_societa for update;'),
    -- limiti giornalieri: due richieste nello stesso istante non li superano
    ('public.convoca(uuid,text,date,text,text,uuid[])', 'if (select count(*) from convocazioni where',
     'perform pg_advisory_xact_lock(hashtext(''convoca:'' || p_squadra));' || chr(10) || '  if (select count(*) from convocazioni where'),
    ('comunicazioni', 'if (select count(*) from comunicazioni where', 'perform pg_advisory_xact_lock(hashtext(''comunicazioni:'' || auth.uid()));' || chr(10) || '  if (select count(*) from comunicazioni where')
  ) x(f, prima, dopo) loop
    -- queste due si cercano: per il testo o per il nome
    if c.f = 'comunicazioni' then
      select oid::regprocedure::text into strict c.f from pg_proc where pronamespace = 'public'::regnamespace and position(c.prima in prosrc) > 0;
    elsif c.f = 'vedo_gare_compagni' then
      select oid::regprocedure::text into strict c.f from pg_proc where pronamespace = 'public'::regnamespace and proname = c.f;
    end if;
    d := replace(pg_get_functiondef(c.f::regprocedure), chr(13), '');
    if position(c.dopo in d) > 0 then continue; end if;
    if position(c.prima in d) = 0 then raise exception 'Migrazione 101: % è diversa da come me l''aspettavo', c.f; end if;
    execute replace(d, c.prima, c.dopo);
  end loop;
end $$;
