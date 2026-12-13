-- ============================================
-- SwimLine4 — 74: correzioni del controllo di sicurezza del 12 dicembre 2026
-- 1) Secondo coach: la regola sui profili leggeva coach_squadra, che è chiusa a tutti: il secondo coach
--    approvato vedeva solo sé stesso (elenchi atleti vuoti). Ora passa da sono_vice_coach().
-- 2) Genitori: i tempi e i primati di ALLENAMENTO non arrivano più nelle loro notifiche (decisione
--    dell'11 dicembre, migrazione 73). Tempi e primati di GARA restano.
-- 3) Punti "risultati inseriti": se l'atleta inserisce da solo valgono gli ultimi 14 giorni, mai il futuro.
-- 4) Nome della squadra: al massimo 60 lettere e mai uguale a quello di un'altra squadra.
-- 5) Notifiche sul telefono: solo indirizzi dei servizi veri, al massimo 10 apparecchi a persona.
-- 6) Segnalazioni: al massimo 10 al giorno a persona; cuori e "bravo" del genitore: al massimo 30 al giorno.
-- 7) Premi: due richieste nello stesso istante non spendono due volte gli stessi punti.
-- 8) Grandezza massima delle righe scritte dagli utenti, dei nomi e delle notifiche; documenti: solo foto o PDF
--    fino a 10 MB.
-- 9) Permessi di scrittura tolti a chi non ha fatto l'accesso (oggi li fermano le regole: è una seconda serratura).
-- Va eseguita dopo la 73. Si può rieseguire.
-- ============================================

-- 1) secondo coach
drop policy if exists "vice coach vede gli atleti della squadra" on public.profiles;
create policy "vice coach vede gli atleti della squadra" on public.profiles for select to authenticated
  using (public.sono_vice_coach(squadra_id));
drop policy if exists "vice coach gestisce il piano della squadra" on public.allenamenti_squadra;
create policy "vice coach gestisce il piano della squadra" on public.allenamenti_squadra for all to authenticated
  using (public.sono_vice_coach(squadra_id)) with check (public.sono_vice_coach(squadra_id));

-- 2) allenamenti: avviso solo all'atleta
create or replace function public.trg_record_allenamenti()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_nuovo numeric; v_prima numeric; v_cosa text;
begin
  select min(public.tempo_sec(p)) into v_nuovo from jsonb_array_elements_text(coalesce(new.passaggi, '[]'::jsonb)) p;
  if v_nuovo is null then return new; end if;
  select min(public.tempo_sec(p)) into v_prima
    from allenamenti a, jsonb_array_elements_text(coalesce(a.passaggi, '[]'::jsonb)) p
    where a.atleta_id = new.atleta_id and a.id <> new.id and a.tipo_lavoro is not distinct from new.tipo_lavoro
      and a.distanza = new.distanza and a.stile is not distinct from new.stile;
  if v_prima is null or v_nuovo >= v_prima then return new; end if;
  v_cosa := 'i ' || new.distanza || ' ' || stile_breve(new.stile) || coalesce(' (' || new.tipo_lavoro || ')', '') || ' in ' || tempo_testo(v_nuovo)
    || ', -' || tempo_testo(v_prima - v_nuovo) || ' rispetto al record precedente.';
  perform crea_notifica(new.atleta_id, 'record', 'Nuovo primato!', 'Hai nuotato ' || v_cosa, '/progressi', 'record:' || new.id);
  return new;
end $$;

create or replace function public.trg_tempi_dal_coach()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_nome text; v_cosa text;
begin
  if auth.uid() is null or auth.uid() = new.atleta_id then return null; end if;
  if tg_table_name = 'allenamenti' then
    -- più righe salvate insieme = una notifica sola (stessa chiave per 10 minuti)
    perform crea_notifica(new.atleta_id, 'tempi', 'Nuovi tempi dal coach',
      'Il coach ha inserito i tempi dell''allenamento del ' || to_char(coalesce(new.data_allenamento, current_date), 'DD/MM')
        || ': li trovi nei Progressi.',
      '/progressi', 'tempi:' || new.atleta_id || ':' || coalesce(new.data_allenamento, current_date));
  else
    if new.tempo is null or (tg_op = 'UPDATE' and old.tempo is not distinct from new.tempo) then return null; end if;
    select nome into v_nome from profiles where id = new.atleta_id;
    v_cosa := 'il tempo dei ' || new.distanza || ' ' || stile_breve(new.stile) || coalesce(' (' || nullif(new.nome_gara, '') || ')', '')
      || ': ' || new.tempo;
    perform notifica_famiglia(new.atleta_id, 'tempi', 'Tempo di gara dal coach',
      'Il coach ha inserito ' || v_cosa || '.', coalesce(v_nome, 'Tuo figlio') || ': il coach ha inserito ' || v_cosa || '.',
      '/gare', 'tempo_gara:' || new.id);
  end if;
  return null;
end $$;

-- 3) punti degli allenamenti
create or replace function public.trg_punti_allenamenti()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_oggi date := (now() at time zone 'Europe/Rome')::date;
begin
  if auth.uid() is not null and auth.uid() = new.atleta_id
     and (new.data_allenamento is null or new.data_allenamento > v_oggi or new.data_allenamento < v_oggi - 14) then
    return new; -- l'allenamento si salva lo stesso, ma non dà punti
  end if;
  if coalesce(jsonb_array_length(new.passaggi), 0) > 0 or new.tempo_totale is not null then
    perform public.punti_assegna(new.atleta_id, 'risultati', 'risultati:' || new.data_allenamento::text, new.data_allenamento);
  end if;
  return new;
end $$;

-- 4) nome della squadra
create or replace function public.imposta_nome_squadra(p_nome text)
returns text language plpgsql security definer set search_path = public as $$
declare v_nome text := trim(coalesce(p_nome, '')); v_id uuid;
begin
  if length(v_nome) < 2 then raise exception 'Scrivi un nome di almeno 2 lettere'; end if;
  if length(v_nome) > 60 then raise exception 'Nome troppo lungo: al massimo 60 lettere'; end if;
  select id into v_id from squadre where coach_id = auth.uid() order by created_at limit 1;
  if v_id is null then raise exception 'Nessuna squadra: viene creata quando l''amministratore approva il tuo account coach'; end if;
  if exists (select 1 from squadre where lower(trim(nome)) = lower(v_nome) and id <> v_id) then
    raise exception 'Esiste già una squadra con questo nome: scegline un altro';
  end if;
  update squadre set nome = v_nome where id = v_id;
  return v_nome;
end $$;
create unique index if not exists squadre_nome_unico on public.squadre (lower(trim(nome)));

-- 5) notifiche sul telefono
alter table public.push_iscrizioni drop constraint if exists push_iscrizioni_indirizzo;
alter table public.push_iscrizioni add constraint push_iscrizioni_indirizzo check (
  length(endpoint) <= 1000 and length(p256dh) <= 200 and length(auth) <= 100
  and endpoint ~ '^https://([a-z0-9-]+\.)+(googleapis\.com|google\.com|apple\.com|mozilla\.com|windows\.com)/');

create or replace function public.trg_push_massimo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- oltre i 10 apparecchi escono i più vecchi (telefoni cambiati, app reinstallata)
  delete from push_iscrizioni where id in (
    select id from push_iscrizioni where utente_id = new.utente_id order by created_at desc, id offset 10);
  return null;
end $$;
revoke all on function public.trg_push_massimo() from public, anon, authenticated;
drop trigger if exists push_massimo on public.push_iscrizioni;
create trigger push_massimo after insert on public.push_iscrizioni for each row execute function public.trg_push_massimo();

-- 6) segnalazioni
create or replace function public.trg_segnalazioni_massimo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  perform pg_advisory_xact_lock(hashtext('segnalazioni:' || auth.uid()::text));
  new.created_at := now();
  if (select count(*) from segnalazioni where autore_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Hai già mandato 10 segnalazioni oggi: riprova domani';
  end if;
  return new;
end $$;
revoke all on function public.trg_segnalazioni_massimo() from public, anon, authenticated;
drop trigger if exists segnalazioni_massimo on public.segnalazioni;
create trigger segnalazioni_massimo before insert on public.segnalazioni for each row execute function public.trg_segnalazioni_massimo();

create or replace function public.incoraggia(p_atleta uuid, p_tipo text, p_riferimento text, p_descrizione text)
returns void language plpgsql security definer set search_path = public as $$
declare v_nome text;
begin
  if not sono_genitore_di(p_atleta) then raise exception 'Puoi incoraggiare solo i tuoi figli'; end if;
  if p_tipo not in ('cuore', 'bravo') then raise exception 'Tipo non valido'; end if;
  perform pg_advisory_xact_lock(hashtext('incoraggia:' || auth.uid()::text));
  if (select count(*) from incoraggiamenti where genitore_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Per oggi ne hai mandati abbastanza: riprova domani';
  end if;
  insert into incoraggiamenti (genitore_id, atleta_id, tipo, riferimento, descrizione)
  values (auth.uid(), p_atleta, p_tipo, left(p_riferimento, 200), left(p_descrizione, 200))
  on conflict (genitore_id, riferimento, tipo) do nothing;
  if not found then return; end if;
  select trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')) into v_nome from profiles where id = auth.uid();
  perform crea_notifica(p_atleta, 'incoraggiamento',
    case p_tipo when 'cuore' then '❤️ Un cuore per te' else '👏 Bravo!' end,
    coalesce(nullif(v_nome, ''), 'Un genitore') || case p_tipo when 'cuore' then ' ti ha mandato un cuore' else ' ti dice bravo' end
      || coalesce(' per ' || left(p_descrizione, 200), '') || '.',
    '/dashboard', null);
end $$;

-- 7) premi: la riga della proposta si blocca, la seconda richiesta contemporanea non la trova più
create or replace function public.scegli_premio(p_premio uuid)
returns premi_atleta language plpgsql security definer set search_path = public as $$
declare v_sq uuid; v_soglia int; v_op jsonb; v_scelta jsonb; r premi_atleta;
begin
  select squadra_id into v_sq from profiles where id = auth.uid();
  select opzioni into v_op from premi_proposte where atleta_id = auth.uid() and squadra_id = v_sq for update;
  if v_op is null then raise exception 'Nessun premio da scegliere'; end if;
  select e into v_scelta from jsonb_array_elements(v_op) e where e->>'id' = p_premio::text;
  if v_scelta is null then raise exception 'Questo premio non è tra quelli proposti'; end if;
  select coalesce((select soglia_premio from punti_config where squadra_id = v_sq), 1000) into v_soglia;
  if saldo_punti(auth.uid(), v_soglia) < (v_scelta->>'costo')::int then raise exception 'Non hai abbastanza punti per questo premio'; end if;
  insert into premi_atleta (atleta_id, squadra_id, premio_nome, costo)
    values (auth.uid(), v_sq, v_scelta->>'nome', (v_scelta->>'costo')::int) returning * into r;
  delete from premi_proposte where atleta_id = auth.uid();
  return r;
end $$;

-- 8) grandezza massima (oggi la riga più grande è sotto i 4 KB: 60 KB lasciano spazio in abbondanza)
create or replace function public.trg_grandezza_massima()
returns trigger language plpgsql set search_path = public as $$
begin
  if octet_length(new::text) > 60000 then raise exception 'Testo troppo lungo: accorcialo e riprova'; end if;
  return new;
end $$;
revoke all on function public.trg_grandezza_massima() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['allenamenti', 'gare', 'allenamenti_squadra', 'allenamenti_extra', 'riscaldamenti', 'gare_commenti',
    'gare_squadra', 'segnalazioni', 'video', 'atleta_riferimenti', 'impostazioni_squadra', 'presenze', 'premi_catalogo',
    'punti_voci', 'tipi_lavoro', 'tipi_lavoro_squadra'] loop
    execute format('drop trigger if exists grandezza_massima on public.%I', t);
    execute format('create trigger grandezza_massima before insert or update on public.%I for each row execute function public.trg_grandezza_massima()', t);
  end loop;
end $$;

create or replace function public.trg_nomi_corti()
returns trigger language plpgsql set search_path = public as $$
begin
  new.nome := left(new.nome, 60);
  new.cognome := left(new.cognome, 60);
  return new;
end $$;
revoke all on function public.trg_nomi_corti() from public, anon, authenticated;
drop trigger if exists nomi_corti on public.profiles;
create trigger nomi_corti before insert or update of nome, cognome on public.profiles for each row execute function public.trg_nomi_corti();

create or replace function public.crea_notifica(p_dest uuid, p_tipo text, p_titolo text, p_testo text, p_link text, p_chiave text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_dest is null or not notifica_attiva(p_tipo) or account_eliminato(p_dest) then return; end if;
  if p_chiave is not null and exists (
    select 1 from notifiche where destinatario_id = p_dest and chiave = p_chiave and created_at > now() - interval '10 minutes'
  ) then return; end if;
  insert into notifiche (destinatario_id, tipo, titolo, testo, link, chiave)
  values (p_dest, p_tipo, left(p_titolo, 150), left(p_testo, 1000), p_link, p_chiave);
end $$;

update storage.buckets set file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
  where id = 'documenti-atleti';

-- 9) seconda serratura: chi non ha fatto l'accesso non scrive niente; nessuno dall'app svuota tabelle intere
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
alter default privileges in schema public revoke insert, update, delete, truncate, references, trigger on tables from anon;
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated;
