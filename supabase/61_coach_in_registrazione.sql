-- ============================================
-- SwimLine4 — 61: il secondo coach si inserisce già alla registrazione — 30 novembre 2026
-- Chi si registra come coach sceglie: "Creo la mia squadra" (come prima) oppure "La squadra c'è già".
-- Nel secondo caso resta "coach_in_attesa" SENZA squadra (non vede atleti né dati) finché il primo coach non
-- approva. Se viene rifiutato può chiedere un'altra squadra o crearne una sua. Un coach tolto dalla squadra
-- torna "in attesa". Va eseguita dopo la 59. Si può rieseguire.
-- ============================================

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_ruolo text := new.raw_user_meta_data->>'role';
  v_sesso text := new.raw_user_meta_data->>'sesso';
  v_ps text := new.raw_user_meta_data->>'proprio_stile';
  v_nome text := new.raw_user_meta_data->>'nome';
  v_cognome text := new.raw_user_meta_data->>'cognome';
  v_con_coach text := new.raw_user_meta_data->>'squadra_coach_id';
  v_squadra uuid;
  v_primo uuid;
  v_nome_squadra text;
begin
  if v_ruolo = 'coach' then
    v_ruolo := 'coach_in_attesa';
  elsif v_ruolo is null or v_ruolo not in ('atleta', 'genitore') then
    v_ruolo := 'atleta';
  end if;
  insert into public.profiles (id, nome, cognome, data_nascita, role, sesso, proprio_stile)
  values (new.id, v_nome, v_cognome, (new.raw_user_meta_data->>'data_nascita')::date, v_ruolo,
    case when v_sesso in ('M', 'F') then v_sesso end,
    case when v_ruolo = 'atleta' and v_ps in ('Dorso', 'Rana', 'Farfalla') then v_ps end)
  on conflict (id) do nothing;
  if v_ruolo = 'coach_in_attesa' and v_con_coach is not null then
    -- chiede di allenare in una squadra che ha già un coach: decide lui
    select id, coach_id, nome into v_squadra, v_primo, v_nome_squadra from public.squadre
      where id::text = v_con_coach and coach_id is not null;
    if v_squadra is not null then
      insert into public.coach_squadra (squadra_id, coach_id) values (v_squadra, new.id) on conflict do nothing;
      begin
        perform public.crea_notifica(v_primo, 'coach_squadra', 'Un coach chiede di allenare con te',
          trim(coalesce(v_nome, '') || ' ' || coalesce(v_cognome, '')) || ' chiede di allenare ' || v_nome_squadra
            || ' insieme a te. Approva o rifiuta dalla pagina Oggi.', '/dashboard', 'coach_squadra:' || new.id);
      exception when others then null;
      end;
    end if;
  elsif v_ruolo = 'coach_in_attesa' then
    begin
      insert into public.squadre (nome, coach_id)
      values (public.nome_squadra_libero(coalesce(nullif(trim(new.raw_user_meta_data->>'nome_squadra'), ''),
                'Squadra di ' || coalesce(nullif(trim(v_nome), ''), 'nuovo coach')), v_cognome), new.id)
      returning id into v_squadra;
      update public.profiles set role = 'coach', squadra_id = v_squadra where id = new.id;
    exception when others then null;
    end;
  end if;
  if v_ruolo in ('atleta', 'genitore') and new.raw_user_meta_data->>'squadra_id' is not null then
    select id into v_squadra from public.squadre where id::text = new.raw_user_meta_data->>'squadra_id';
    if v_squadra is not null then
      insert into public.richieste_squadra (squadra_id, persona_id, richiesta_da, tipo)
      values (v_squadra, new.id, new.id, 'domanda')
      on conflict (squadra_id, persona_id) where stato = 'in_attesa' do nothing;
      begin
        perform public.avvisa_coach_domanda(v_squadra, new.id);
      exception when others then null;
      end;
    end if;
  end if;
  return new;
end $$;

-- Può chiedere anche chi è ancora in attesa
create or replace function public.chiedi_di_allenare(p_nome text)
returns text language plpgsql security definer set search_path = public as $$
declare v_io record; v_squadra record; v_mia uuid;
begin
  select id, nome, cognome, role into v_io from profiles where id = auth.uid() and eliminato_il is null;
  if v_io.id is null or v_io.role not in ('coach', 'coach_in_attesa', 'admin') then raise exception 'Solo un coach può chiedere di allenare in una squadra'; end if;
  select id, nome, coach_id into v_squadra from squadre where lower(trim(nome)) = lower(trim(coalesce(p_nome, ''))) limit 1;
  if v_squadra.id is null then raise exception 'Non trovo una squadra con questo nome: scrivilo come lo vedi nell''app del suo coach'; end if;
  if v_squadra.coach_id is null then raise exception 'Questa squadra non ha ancora un primo coach: scrivi all''amministratore'; end if;
  if v_squadra.coach_id = v_io.id then raise exception 'Sei già il primo coach di questa squadra'; end if;
  if exists (select 1 from coach_squadra where coach_id = v_io.id and stato = 'approvato') then
    raise exception 'Alleni già in un''altra squadra come secondo coach';
  end if;
  select id into v_mia from squadre where coach_id = v_io.id and id <> v_squadra.id
    and exists (select 1 from profiles p where p.squadra_id = squadre.id and p.id <> v_io.id and p.eliminato_il is null) limit 1;
  if v_mia is not null then raise exception 'La tua squadra ha già degli atleti: per unirla a un''altra scrivi all''amministratore'; end if;
  insert into coach_squadra (squadra_id, coach_id) values (v_squadra.id, v_io.id)
    on conflict (squadra_id, coach_id) do update set chiesto_il = now() where coach_squadra.stato = 'in_attesa';
  perform crea_notifica(v_squadra.coach_id, 'coach_squadra', 'Un coach chiede di allenare con te',
    trim(coalesce(v_io.nome, '') || ' ' || coalesce(v_io.cognome, '')) || ' chiede di allenare ' || v_squadra.nome
      || ' insieme a te. Approva o rifiuta dalla pagina Oggi.', '/dashboard', 'coach_squadra:' || v_io.id);
  return v_squadra.nome;
end $$;
revoke all on function public.chiedi_di_allenare(text) from public, anon;
grant execute on function public.chiedi_di_allenare(text) to authenticated;

-- Il primo coach approva o rifiuta (ora chi è rifiutato riceve l'avviso)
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
  select nome into v_nome from squadre where id = p_squadra;
  if not p_accetta then
    delete from coach_squadra where squadra_id = p_squadra and coach_id = p_coach;
    perform crea_notifica(p_coach, 'coach_squadra', 'Richiesta non accettata',
      'Il primo coach di ' || coalesce(v_nome, 'questa squadra') || ' non ha accettato la richiesta.', '/dashboard', 'coach_no:' || p_squadra);
    return;
  end if;
  if exists (select 1 from squadre s where s.coach_id = p_coach and s.id <> p_squadra
             and exists (select 1 from profiles p where p.squadra_id = s.id and p.id <> p_coach and p.eliminato_il is null)) then
    raise exception 'Questo coach ha già una squadra con atleti: serve l''amministratore';
  end if;
  update coach_squadra set stato = 'approvato', approvato_il = now() where squadra_id = p_squadra and coach_id = p_coach;
  -- le altre sue richieste in attesa non servono più
  delete from coach_squadra where coach_id = p_coach and squadra_id <> p_squadra and stato = 'in_attesa';
  update profiles set squadra_id = p_squadra, role = case when role = 'admin' then 'admin' else 'coach' end where id = p_coach;
  begin
    delete from squadre s where s.coach_id = p_coach and s.id <> p_squadra
      and not exists (select 1 from profiles p where p.squadra_id = s.id)
      and not exists (select 1 from allenamenti_squadra a where a.squadra_id = s.id);
  exception when others then null;
  end;
  update squadre set coach_id = null where coach_id = p_coach and id <> p_squadra;
  perform crea_notifica(p_coach, 'coach_squadra', 'Sei coach di ' || coalesce(v_nome, 'una squadra'),
    'Il primo coach ti ha approvato: ora vedi gli atleti e puoi scrivere gli allenamenti.', '/dashboard', 'coach_ok:' || p_squadra);
end $$;
revoke all on function public.rispondi_coach_squadra(uuid, uuid, boolean) from public, anon;
grant execute on function public.rispondi_coach_squadra(uuid, uuid, boolean) to authenticated;

-- Chi viene tolto (o esce) e non ha un'altra squadra torna "in attesa": non vede più atleti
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
  if found then
    update profiles set squadra_id = null,
      role = case when role = 'coach' and not exists (select 1 from squadre where coach_id = p_coach) then 'coach_in_attesa' else role end
      where id = p_coach and squadra_id = p_squadra and role <> 'admin';
  end if;
end $$;
revoke all on function public.togli_coach_squadra(uuid, uuid) from public, anon;
grant execute on function public.togli_coach_squadra(uuid, uuid) to authenticated;

-- Un coach in attesa si crea la sua squadra (come alla registrazione)
create or replace function public.crea_mia_squadra(p_nome text)
returns text language plpgsql security definer set search_path = public as $$
declare v_io record; v_nome text; v_id uuid;
begin
  select id, nome, cognome, role into v_io from profiles where id = auth.uid() and eliminato_il is null;
  if v_io.id is null or v_io.role <> 'coach_in_attesa' then raise exception 'Hai già una squadra'; end if;
  if length(trim(coalesce(p_nome, ''))) not between 1 and 60 then raise exception 'Scrivi il nome della squadra (al massimo 60 lettere)'; end if;
  v_nome := public.nome_squadra_libero(trim(p_nome), v_io.cognome);
  insert into squadre (nome, coach_id) values (v_nome, v_io.id) returning id into v_id;
  delete from coach_squadra where coach_id = v_io.id and stato = 'in_attesa';
  update profiles set role = 'coach', squadra_id = v_id where id = v_io.id;
  return v_nome;
end $$;
revoke all on function public.crea_mia_squadra(text) from public, anon;
grant execute on function public.crea_mia_squadra(text) to authenticated;

-- Pannello admin: chi aspetta un primo coach non è "da approvare" dall'admin (altrimenti gli nascerebbe una squadra)
create or replace function public.coach_da_approvare()
returns table(id uuid, nome text, cognome text, email text, nome_squadra text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Solo l''amministratore'; end if;
  return query
    select p.id, p.nome, p.cognome, u.email::text, u.raw_user_meta_data->>'nome_squadra', p.created_at
    from profiles p join auth.users u on u.id = p.id
    where p.role = 'coach_in_attesa'
      and not exists (select 1 from coach_squadra c where c.coach_id = p.id and c.stato = 'in_attesa')
    order by p.created_at;
end $$;
