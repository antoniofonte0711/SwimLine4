-- ============================================
-- SwimLine4 — 62: nessun coach crea squadre; si diventa titolare con un codice — 30 novembre 2026
-- La squadra la crea l'admin (dopo il pagamento) e genera un "codice titolare", valido una volta sola:
-- l'allenatore lo scrive in registrazione (o nella pagina di attesa) e diventa il primo coach.
-- Gli altri coach continuano a chiedere di entrare e li approva il titolare (migrazioni 59 e 61).
-- Chi è già coach resta com'è. Va eseguita dopo la 61. Si può rieseguire.
-- ============================================

-- I codici stanno in una tabella a parte: "squadre" la leggono tutti
create table if not exists public.codici_titolare (
  squadra_id uuid primary key references public.squadre(id) on delete cascade,
  codice text not null unique,
  creato_il timestamptz not null default now()
);
alter table public.codici_titolare enable row level security; -- nessuna regola: solo le funzioni qui sotto
revoke all on table public.codici_titolare from anon, authenticated;

-- Come lo scrive la persona → come è salvato (maiuscole, senza spazi e trattini)
create or replace function public.pulisci_codice(p_codice text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(upper(coalesce(p_codice, '')), '[^A-Z0-9]', '', 'g')
$$;

-- Admin: il codice di una squadra senza titolare. p_nuovo: butta il vecchio e ne fa un altro
create or replace function public.admin_codice_titolare(p_squadra uuid, p_nuovo boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_lettere constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 segni, senza 0/O e 1/I
  v_codice text; v_byte bytea; i int;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Solo l''amministratore'; end if;
  if not exists (select 1 from squadre where id = p_squadra) then raise exception 'Squadra non trovata'; end if;
  if exists (select 1 from squadre where id = p_squadra and coach_id is not null) then
    raise exception 'Questa squadra ha già un titolare: toglilo prima di creare un codice';
  end if;
  if not p_nuovo then
    select codice into v_codice from codici_titolare where squadra_id = p_squadra;
    if v_codice is not null then return v_codice; end if;
  end if;
  v_byte := uuid_send(gen_random_uuid());
  v_codice := '';
  -- si saltano i byte 6 e 8, che in questi numeri casuali hanno una parte fissa
  foreach i in array array[0, 1, 2, 3, 4, 5, 9, 10] loop
    v_codice := v_codice || substr(v_lettere, get_byte(v_byte, i) % 32 + 1, 1);
  end loop;
  insert into codici_titolare (squadra_id, codice) values (p_squadra, v_codice)
    on conflict (squadra_id) do update set codice = excluded.codice, creato_il = now();
  return v_codice;
end $$;
revoke all on function public.admin_codice_titolare(uuid, boolean) from public, anon;
grant execute on function public.admin_codice_titolare(uuid, boolean) to authenticated;

-- In registrazione, prima di creare l'account: il codice vale? Restituisce il nome della squadra
create or replace function public.controlla_codice_titolare(p_codice text)
returns text language sql stable security definer set search_path = public as $$
  select s.nome from codici_titolare c join squadre s on s.id = c.squadra_id
  where c.codice = public.pulisci_codice(p_codice) and s.coach_id is null
$$;
revoke all on function public.controlla_codice_titolare(text) from public;
grant execute on function public.controlla_codice_titolare(text) to anon, authenticated;

-- Usa il codice: la persona diventa titolare e il codice sparisce. Solo per le funzioni qui sotto
create or replace function public.assegna_titolare(p_persona uuid, p_codice text)
returns text language plpgsql security definer set search_path = public as $$
declare v_squadra uuid; v_nome text; v_chi text; v_admin uuid;
begin
  -- cancellando la riga, due persone con lo stesso codice non possono passare tutte e due
  delete from codici_titolare c using squadre s
    where c.codice = public.pulisci_codice(p_codice) and s.id = c.squadra_id and s.coach_id is null
    returning s.id, s.nome into v_squadra, v_nome;
  if v_squadra is null then raise exception 'Codice non valido o già usato: chiedine uno nuovo'; end if;
  update squadre set coach_id = p_persona where id = v_squadra and coach_id is null;
  if not found then raise exception 'Questa squadra ha già un titolare'; end if;
  update profiles set squadra_id = v_squadra, role = case when role = 'admin' then 'admin' else 'coach' end
    where id = p_persona;
  delete from coach_squadra where coach_id = p_persona and stato = 'in_attesa';
  -- l'admin sa subito chi ha usato il codice (se è la persona sbagliata, la toglie dal Pannello)
  begin
    select trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')) into v_chi from profiles where id = p_persona;
    for v_admin in select id from profiles where role = 'admin' and eliminato_il is null and id <> p_persona loop
      perform crea_notifica(v_admin, 'coach_squadra', 'Codice titolare usato',
        coalesce(nullif(v_chi, ''), 'Un coach') || ' è il titolare di ' || v_nome || '.', '/dashboard', 'titolare:' || v_squadra);
    end loop;
  exception when others then null;
  end;
  return v_nome;
end $$;
revoke all on function public.assegna_titolare(uuid, text) from public, anon, authenticated;

-- Il coach in attesa scrive il codice dall'app
create or replace function public.usa_codice_titolare(p_codice text)
returns text language plpgsql security definer set search_path = public as $$
declare v_ruolo text;
begin
  select role into v_ruolo from profiles where id = auth.uid() and eliminato_il is null;
  if v_ruolo is null or v_ruolo not in ('coach', 'coach_in_attesa') then
    raise exception 'Il codice titolare è per gli allenatori';
  end if;
  if exists (select 1 from squadre where coach_id = auth.uid())
     or exists (select 1 from coach_squadra where coach_id = auth.uid() and stato = 'approvato') then
    raise exception 'Alleni già una squadra: per cambiarla scrivi all''amministratore';
  end if;
  return public.assegna_titolare(auth.uid(), p_codice);
end $$;
revoke all on function public.usa_codice_titolare(text) from public, anon;
grant execute on function public.usa_codice_titolare(text) to authenticated;

-- Registrazione: il coach non crea più squadre
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_ruolo text := new.raw_user_meta_data->>'role';
  v_sesso text := new.raw_user_meta_data->>'sesso';
  v_ps text := new.raw_user_meta_data->>'proprio_stile';
  v_nome text := new.raw_user_meta_data->>'nome';
  v_cognome text := new.raw_user_meta_data->>'cognome';
  v_con_coach text := new.raw_user_meta_data->>'squadra_coach_id';
  v_codice text := new.raw_user_meta_data->>'codice_titolare';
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
  elsif v_ruolo = 'coach_in_attesa' and v_codice is not null then
    -- se nel frattempo il codice non vale più, resta in attesa e lo può riscrivere dall'app
    begin
      perform public.assegna_titolare(new.id, v_codice);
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

-- Chiuse le altre strade per creare una squadra da soli
revoke all on function public.crea_mia_squadra(text) from public, anon, authenticated;
drop policy if exists "coach crea la propria squadra" on public.squadre;
create policy "coach crea la propria squadra" on public.squadre for insert
  with check (coalesce(public.is_admin(), false));

-- Il titolare di una squadra non passa da solo a un'altra: la sua (pagata) verrebbe cancellata se vuota
create or replace function public.chiedi_di_allenare(p_nome text)
returns text language plpgsql security definer set search_path = public as $$
declare v_io record; v_squadra record;
begin
  select id, nome, cognome, role into v_io from profiles where id = auth.uid() and eliminato_il is null;
  if v_io.id is null or v_io.role not in ('coach', 'coach_in_attesa', 'admin') then raise exception 'Solo un coach può chiedere di allenare in una squadra'; end if;
  select id, nome, coach_id into v_squadra from squadre where lower(trim(nome)) = lower(trim(coalesce(p_nome, ''))) limit 1;
  if v_squadra.id is null then raise exception 'Non trovo una squadra con questo nome: scrivilo come lo vedi nell''app del suo coach'; end if;
  if v_squadra.coach_id is null then raise exception 'Questa squadra non ha ancora un titolare: se sei tu, usa il codice titolare'; end if;
  if v_squadra.coach_id = v_io.id then raise exception 'Sei già il primo coach di questa squadra'; end if;
  if exists (select 1 from coach_squadra where coach_id = v_io.id and stato = 'approvato') then
    raise exception 'Alleni già in un''altra squadra come secondo coach';
  end if;
  if v_io.role <> 'admin' and exists (select 1 from squadre where coach_id = v_io.id) then
    raise exception 'Sei il titolare di una squadra: per cambiarla scrivi all''amministratore';
  end if;
  insert into coach_squadra (squadra_id, coach_id) values (v_squadra.id, v_io.id)
    on conflict (squadra_id, coach_id) do update set chiesto_il = now() where coach_squadra.stato = 'in_attesa';
  perform crea_notifica(v_squadra.coach_id, 'coach_squadra', 'Un coach chiede di allenare con te',
    trim(coalesce(v_io.nome, '') || ' ' || coalesce(v_io.cognome, '')) || ' chiede di allenare ' || v_squadra.nome
      || ' insieme a te. Approva o rifiuta dalla pagina Oggi.', '/dashboard', 'coach_squadra:' || v_io.id);
  return v_squadra.nome;
end $$;
revoke all on function public.chiedi_di_allenare(text) from public, anon;
grant execute on function public.chiedi_di_allenare(text) to authenticated;
