-- ============================================
-- SwimLine4 — 59: più coach nella stessa squadra — 30 novembre 2026
-- Il primo coach (squadre.coach_id) resta quello con la priorità: solo lui (o l'admin) approva o toglie
-- gli altri coach e rinomina la squadra. I secondi coach approvati fanno tutto il resto come lui:
-- vedono gli atleti, scrivono e pubblicano gli allenamenti, gestiscono gare, presenze e regole.
-- Come si entra: un coach scrive il nome della squadra ("chiedi_di_allenare"); il primo coach riceve
-- l'avviso e approva o rifiuta. Se chi chiede aveva una squadra sua VUOTA (nata con l'iscrizione), sparisce;
-- se la sua squadra ha già atleti non può entrare come secondo coach (prima va sistemata dall'admin).
-- Va eseguita dopo la 58. Si può rieseguire.
-- ============================================

create table if not exists public.coach_squadra (
  squadra_id uuid not null references public.squadre(id) on delete cascade,
  coach_id uuid not null references public.profiles(id) on delete cascade,
  stato text not null default 'in_attesa' check (stato in ('in_attesa', 'approvato')),
  chiesto_il timestamptz not null default now(),
  approvato_il timestamptz,
  primary key (squadra_id, coach_id)
);
create unique index if not exists coach_squadra_una_approvata on public.coach_squadra (coach_id) where stato = 'approvato';
alter table public.coach_squadra enable row level security;
-- si legge con allenatori_squadra(); si scrive solo con le funzioni qui sotto

-- Sono un secondo coach approvato di questa squadra?
create or replace function public.sono_vice_coach(p_squadra uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from coach_squadra where squadra_id = p_squadra and coach_id = auth.uid() and stato = 'approvato')
$$;
revoke all on function public.sono_vice_coach(uuid) from public, anon;
grant execute on function public.sono_vice_coach(uuid) to authenticated;

-- Il coach: primo coach, secondo coach approvato o admin
create or replace function public.sono_coach_squadra(p_squadra uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from squadre where id = p_squadra and coach_id = auth.uid())
      or exists (select 1 from coach_squadra where squadra_id = p_squadra and coach_id = auth.uid() and stato = 'approvato')
      or coalesce(public.is_admin(), false)
$$;

create or replace function public.sono_coach_di(atleta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_admin(), false) or exists (
    select 1 from profiles p
    join squadre s on s.id = p.squadra_id
    where p.id = atleta and (s.coach_id = auth.uid()
      or exists (select 1 from coach_squadra c where c.squadra_id = s.id and c.coach_id = auth.uid() and c.stato = 'approvato'))
  )
$$;

-- La squadra che alleno: la mia come primo coach, altrimenti quella in cui sono secondo coach
create or replace function public.mia_squadra_coach()
returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(
    (select id from squadre where coach_id = auth.uid() order by created_at limit 1),
    (select squadra_id from coach_squadra where coach_id = auth.uid() and stato = 'approvato' limit 1))
$$;
revoke all on function public.mia_squadra_coach() from public, anon;
grant execute on function public.mia_squadra_coach() to authenticated;

-- A chi vanno gli avvisi del coach: primo coach e secondi coach approvati
create or replace function public.coach_della_squadra(p_squadra uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select coach_id from squadre where id = p_squadra and coach_id is not null
  union
  select coach_id from coach_squadra where squadra_id = p_squadra and stato = 'approvato'
$$;
revoke all on function public.coach_della_squadra(uuid) from public, anon, authenticated;

-- Regole che guardavano solo squadre.coach_id: si aggiungono quelle per i secondi coach (le vecchie restano)
drop policy if exists "vice coach vede gli atleti della squadra" on public.profiles;
create policy "vice coach vede gli atleti della squadra" on public.profiles for select to authenticated
  using (squadra_id in (select c.squadra_id from coach_squadra c where c.coach_id = (select auth.uid()) and c.stato = 'approvato'));
drop policy if exists "vice coach gestisce il piano della squadra" on public.allenamenti_squadra;
create policy "vice coach gestisce il piano della squadra" on public.allenamenti_squadra for all to authenticated
  using (exists (select 1 from coach_squadra c where c.squadra_id = allenamenti_squadra.squadra_id and c.coach_id = (select auth.uid()) and c.stato = 'approvato'))
  with check (exists (select 1 from coach_squadra c where c.squadra_id = allenamenti_squadra.squadra_id and c.coach_id = (select auth.uid()) and c.stato = 'approvato'));

-- Funzioni che cercavano "la squadra di cui sono coach" con squadre.coach_id
create or replace function public.aggiungi_atleta_squadra(p_atleta uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_squadra uuid;
begin
  if not exists (select 1 from profiles me where me.id = auth.uid() and me.role in ('coach', 'admin')) then
    raise exception 'Non hai i permessi per aggiungere atleti';
  end if;
  v_squadra := public.mia_squadra_coach();
  if v_squadra is null then
    raise exception 'Nessuna squadra: creala prima dal Profilo';
  end if;
  if not exists (
    select 1 from profiles
    where id = p_atleta
      and (
        (role = 'atleta' and (squadra_id is null or squadra_id = v_squadra or coalesce(public.is_admin(), false)))
        or (id = auth.uid() and coalesce(public.is_admin(), false))
      )
  ) then
    raise exception 'Questo atleta non è disponibile (è già in un''altra squadra)';
  end if;
  update profiles set squadra_id = v_squadra where id = p_atleta;
end $$;

create or replace function public.atleti_disponibili()
returns table(id uuid, nome text, cognome text, nella_mia_squadra boolean, sono_io boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.cognome,
         (p.squadra_id is not null and p.squadra_id = public.mia_squadra_coach()),
         (p.id = auth.uid())
  from profiles p
  where (p.role = 'atleta' or (p.id = auth.uid() and coalesce(public.is_admin(), false)))
    and p.eliminato_il is null
    and exists (select 1 from profiles me where me.id = auth.uid() and me.role in ('coach', 'admin'))
    and (
      p.squadra_id is null
      or p.squadra_id = public.mia_squadra_coach()
      or coalesce(public.is_admin(), false)
    )
  order by (p.id = auth.uid()) desc, p.cognome, p.nome
$$;

-- Avvisi al coach: ora a tutti i coach della squadra
create or replace function public.avvisa_coach_domanda(p_squadra uuid, p_persona uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_coach uuid; v_squadra text; v_chi text; v_ruolo text;
begin
  select nome into v_squadra from squadre where id = p_squadra;
  select trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')), role into v_chi, v_ruolo from profiles where id = p_persona;
  for v_coach in select * from public.coach_della_squadra(p_squadra) loop
    perform crea_notifica(v_coach, 'domanda_squadra', 'Nuova richiesta di entrare',
      coalesce(nullif(v_chi, ''), 'Una persona') || case when v_ruolo = 'genitore' then ' (genitore)' else '' end
        || ' chiede di entrare in ' || coalesce(v_squadra, 'squadra') || '. Approva o rifiuta dalla pagina Oggi.',
      '/dashboard', 'domanda:' || p_persona || ':' || p_squadra);
  end loop;
end $$;

create or replace function public.proponi_allenamento_extra(p_data date, p_metri integer, p_minuti integer, p_descrizione text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_io record; v_coach uuid; v_id uuid;
begin
  select id, nome, cognome, role, squadra_id into v_io from profiles where id = auth.uid();
  if v_io.id is null then raise exception 'Non autenticato'; end if;
  if v_io.role not in ('atleta', 'admin') then raise exception 'Solo gli atleti propongono allenamenti'; end if;
  if v_io.squadra_id is null then raise exception 'Prima entra in una squadra: è il coach che approva'; end if;
  if regola_squadra(v_io.squadra_id, 's_sola') or not regola_squadra(v_io.squadra_id, 'a_tempi') then
    raise exception 'In questa squadra ora non si possono aggiungere allenamenti';
  end if;
  if p_data is null or p_data > current_date or p_data < current_date - 30 then
    raise exception 'Scegli un giorno degli ultimi 30 (non nel futuro)';
  end if;
  if coalesce(p_metri, 0) < 100 or p_metri > 30000 then raise exception 'Scrivi quanti metri hai fatto (da 100 a 30.000)'; end if;
  insert into allenamenti_extra (atleta_id, squadra_id, data, metri, minuti, descrizione)
  values (v_io.id, v_io.squadra_id, p_data, p_metri, nullif(p_minuti, 0), left(nullif(trim(p_descrizione), ''), 1000))
  returning id into v_id;
  for v_coach in select * from public.coach_della_squadra(v_io.squadra_id) loop
    perform crea_notifica(v_coach, 'fuori_piano', 'Allenamento fuori piano',
      trim(coalesce(v_io.nome, '') || ' ' || coalesce(v_io.cognome, '')) || ' ha nuotato da solo ' || p_metri || ' m il '
        || to_char(p_data, 'DD/MM') || ': accettalo o rifiutalo dalla pagina Oggi.',
      '/dashboard', 'fuori_piano:' || v_id);
  end loop;
  return v_id;
exception when unique_violation then
  raise exception 'Per questo giorno hai già proposto un allenamento';
end $$;

-- Calendario personale (migrazione 57): vale anche per i secondi coach
create or replace function public.calendario_squadra(p_chiave text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_squadra uuid; v_nome text; v_oggi date := (now() at time zone 'Europe/Rome')::date;
begin
  select c.squadra_id, s.nome into v_squadra, v_nome
    from calendari_personali c
    join squadre s on s.id = c.squadra_id
    join profiles p on p.id = c.utente_id and p.eliminato_il is null
    where c.chiave = p_chiave and length(p_chiave) >= 32
      and (s.coach_id = c.utente_id or p.role = 'admin'
           or exists (select 1 from coach_squadra v where v.squadra_id = s.id and v.coach_id = c.utente_id and v.stato = 'approvato'));
  if v_squadra is null then return null; end if;
  return jsonb_build_object(
    'squadra', v_nome,
    'allenamenti', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'data', a.data, 'titolo', a.titolo, 'categorie', a.categorie,
        'righe', a.righe, 'pubblicato', a.pubblicato) order by a.data)
      from allenamenti_squadra a where a.squadra_id = v_squadra and a.data between v_oggi - 60 and v_oggi + 365), '[]'::jsonb),
    'gare', coalesce((
      select jsonb_agg(jsonb_build_object('data', x.data_gara, 'nome', x.nome_gara, 'luogo', x.luogo) order by x.data_gara)
      from (
        select g.data_gara, g.nome_gara, max(g.luogo) as luogo
        from gare g join profiles p on p.id = g.atleta_id
        where p.squadra_id = v_squadra and p.role in ('atleta', 'admin') and p.eliminato_il is null
          and g.data_gara between v_oggi - 60 and v_oggi + 365
        group by g.data_gara, g.nome_gara) x), '[]'::jsonb));
end $$;

-- ---------- entrare, approvare, togliere ----------

-- Un coach chiede di allenare in un'altra squadra (scrive il nome della squadra)
create or replace function public.chiedi_di_allenare(p_nome text)
returns text language plpgsql security definer set search_path = public as $$
declare v_io record; v_squadra record; v_mia uuid;
begin
  select id, nome, cognome, role into v_io from profiles where id = auth.uid() and eliminato_il is null;
  if v_io.id is null or v_io.role not in ('coach', 'admin') then raise exception 'Solo un coach può chiedere di allenare in una squadra'; end if;
  select id, nome, coach_id into v_squadra from squadre where lower(trim(nome)) = lower(trim(coalesce(p_nome, ''))) limit 1;
  if v_squadra.id is null then raise exception 'Non trovo una squadra con questo nome: scrivilo come lo vedi nell''app del suo coach'; end if;
  if v_squadra.coach_id = v_io.id then raise exception 'Sei già il primo coach di questa squadra'; end if;
  if exists (select 1 from coach_squadra where coach_id = v_io.id and stato = 'approvato') then
    raise exception 'Alleni già in un''altra squadra come secondo coach';
  end if;
  select id into v_mia from squadre where coach_id = v_io.id and id <> v_squadra.id
    and exists (select 1 from profiles p where p.squadra_id = squadre.id and p.id <> v_io.id and p.eliminato_il is null) limit 1;
  if v_mia is not null then raise exception 'La tua squadra ha già degli atleti: per unirla a un''altra scrivi all''amministratore'; end if;
  insert into coach_squadra (squadra_id, coach_id) values (v_squadra.id, v_io.id)
    on conflict (squadra_id, coach_id) do update set chiesto_il = now() where coach_squadra.stato = 'in_attesa';
  if v_squadra.coach_id is not null then
    perform crea_notifica(v_squadra.coach_id, 'coach_squadra', 'Un coach chiede di allenare con te',
      trim(coalesce(v_io.nome, '') || ' ' || coalesce(v_io.cognome, '')) || ' chiede di allenare ' || v_squadra.nome
        || ' insieme a te. Approva o rifiuta dal Profilo, sezione Allenatori.', '/profilo', 'coach_squadra:' || v_io.id);
  end if;
  return v_squadra.nome;
end $$;
revoke all on function public.chiedi_di_allenare(text) from public, anon;
grant execute on function public.chiedi_di_allenare(text) to authenticated;

-- Il primo coach (o l'admin) approva o rifiuta un secondo coach
create or replace function public.rispondi_coach_squadra(p_squadra uuid, p_coach uuid, p_accetta boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_nome text;
begin
  if not (exists (select 1 from squadre where id = p_squadra and coach_id = auth.uid()) or coalesce(public.is_admin(), false)) then
    raise exception 'Solo il primo coach della squadra può approvare gli altri coach';
  end if;
  if not exists (select 1 from coach_squadra where squadra_id = p_squadra and coach_id = p_coach and stato = 'in_attesa') then
    raise exception 'Nessuna richiesta in attesa da questo coach';
  end if;
  if not p_accetta then
    delete from coach_squadra where squadra_id = p_squadra and coach_id = p_coach;
    return;
  end if;
  if exists (select 1 from squadre s where s.coach_id = p_coach and s.id <> p_squadra
             and exists (select 1 from profiles p where p.squadra_id = s.id and p.id <> p_coach and p.eliminato_il is null)) then
    raise exception 'Questo coach ha già una squadra con atleti: serve l''amministratore';
  end if;
  update coach_squadra set stato = 'approvato', approvato_il = now() where squadra_id = p_squadra and coach_id = p_coach;
  update profiles set squadra_id = p_squadra, role = case when role = 'admin' then 'admin' else 'coach' end where id = p_coach;
  -- la sua squadra vuota (nata con l'iscrizione) non serve più: altrimenti l'app gli mostrerebbe quella.
  -- Se non si riesce a cancellarla (dati collegati), almeno non è più "sua".
  begin
    delete from squadre s where s.coach_id = p_coach and s.id <> p_squadra
      and not exists (select 1 from profiles p where p.squadra_id = s.id)
      and not exists (select 1 from allenamenti_squadra a where a.squadra_id = s.id);
  exception when others then null;
  end;
  update squadre set coach_id = null where coach_id = p_coach and id <> p_squadra;
  select nome into v_nome from squadre where id = p_squadra;
  perform crea_notifica(p_coach, 'coach_squadra', 'Sei coach di ' || coalesce(v_nome, 'una squadra'),
    'Il primo coach ti ha approvato: ora vedi gli atleti e puoi scrivere gli allenamenti.', '/dashboard', 'coach_ok:' || p_squadra);
end $$;
revoke all on function public.rispondi_coach_squadra(uuid, uuid, boolean) from public, anon;
grant execute on function public.rispondi_coach_squadra(uuid, uuid, boolean) to authenticated;

-- Il primo coach (o l'admin) toglie un secondo coach; un secondo coach può anche uscire da solo
create or replace function public.togli_coach_squadra(p_squadra uuid, p_coach uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (p_coach = auth.uid() or exists (select 1 from squadre where id = p_squadra and coach_id = auth.uid())
          or coalesce(public.is_admin(), false)) then
    raise exception 'Solo il primo coach può togliere un altro coach';
  end if;
  if exists (select 1 from squadre where id = p_squadra and coach_id = p_coach) then
    raise exception 'Il primo coach non si può togliere da qui: serve l''amministratore';
  end if;
  delete from coach_squadra where squadra_id = p_squadra and coach_id = p_coach;
  update profiles set squadra_id = null where id = p_coach and squadra_id = p_squadra and role <> 'admin';
end $$;
revoke all on function public.togli_coach_squadra(uuid, uuid) from public, anon;
grant execute on function public.togli_coach_squadra(uuid, uuid) to authenticated;

-- Gli allenatori di una squadra (per il Profilo): primo coach, secondi coach e richieste in attesa
create or replace function public.allenatori_squadra(p_squadra uuid)
returns table(coach_id uuid, nome text, cognome text, primo boolean, stato text)
language sql stable security definer set search_path = public as $$
  select p.id, p.nome, p.cognome, true, 'approvato'
    from squadre s join profiles p on p.id = s.coach_id
    where s.id = p_squadra and (public.sono_coach_squadra(p_squadra) or public.sono_in_squadra(p_squadra))
  union all
  select p.id, p.nome, p.cognome, false, c.stato
    from coach_squadra c join profiles p on p.id = c.coach_id
    where c.squadra_id = p_squadra and public.sono_coach_squadra(p_squadra)
  order by 4 desc, 5, 3, 2
$$;
revoke all on function public.allenatori_squadra(uuid) from public, anon;
grant execute on function public.allenatori_squadra(uuid) to authenticated;

-- Le mie richieste di allenare (per chi le ha fatte)
create or replace function public.mie_richieste_coach()
returns table(squadra_id uuid, squadra_nome text, stato text)
language sql stable security definer set search_path = public as $$
  select c.squadra_id, s.nome, c.stato from coach_squadra c join squadre s on s.id = c.squadra_id where c.coach_id = auth.uid()
$$;
revoke all on function public.mie_richieste_coach() from public, anon;
grant execute on function public.mie_richieste_coach() to authenticated;
