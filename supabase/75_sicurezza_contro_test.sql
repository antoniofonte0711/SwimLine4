-- ============================================
-- Migrazione 75 - sicurezza, contro-test del 13 dicembre 2026 (5 attacchi indipendenti). Va applicata DOPO la 74.
-- Si può rieseguire senza danni. Numerazione dei punti: continua quella della 74.
-- 10) Genitore tolto dalla squadra: perde anche i ragazzi (prima continuava a vederli).
-- 11) Richieste dei genitori: il coach lo sa, dopo un "no" si aspetta 7 giorni, al massimo 5 in attesa.
-- 12) Nomi: niente caratteri invisibili, 40 lettere; se chi è in squadra cambia nome il coach riceve un avviso.
-- 13) Cuori e "bravo": il testo lo scrive la banca dati, non il telefono.
-- 14) Gare dei compagni: si leggono da gare_compagni, senza note, luogo e orario; il genitore senza figlio
--     approvato non vede niente; gli interruttori del Pannello valgono davvero.
-- 15) Coach tolto o cambiato di ruolo: perde subito i poteri. Domande vecchie di ingresso: si chiudono.
-- 16) Quantità: limite al giorno di quello che ognuno scrive, notifiche a raffica, registro errori, copie notturne.
-- 17) Punti del coach: solo voci vere. Notifiche: si possono solo segnare lette.
-- 18) Iscrizioni bloccate: valgono anche per chi sceglie la squadra alla registrazione.
-- 19) Traccia degli accessi dell'admin, indirizzi delle notifiche.
-- 20) Gare FIN: niente gare a chi ha lasciato la squadra. 21) Ogni account si può cancellare davvero. 22) Premi.
-- ============================================

-- 10) chi esce dalla squadra perde i legami (approvati e in attesa) con gli atleti di quella squadra.
-- Se passa in un'altra squadra i legami restano (figli in due gruppi): il coach li vede in genitori_della_squadra.
create or replace function public.trg_genitore_esce()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_coach uuid; v_chi text; v_figli text;
begin
  -- account chiuso: i legami restano (ma non valgono, vedi sono_genitore_di) così se torna entro 30 giorni li ritrova
  if new.eliminato_il is not null then return null; end if;
  if old.role = 'genitore' and old.squadra_id is not null and new.squadra_id is null
     and exists (select 1 from squadre where id = old.squadra_id) then -- non quando si elimina l'intero gruppo
    delete from genitori_figli g using profiles p
      where g.genitore_id = new.id and p.id = g.atleta_id and p.squadra_id = old.squadra_id;
  elsif old.role = 'genitore' and old.squadra_id is not null and new.squadra_id is distinct from old.squadra_id then
    select string_agg(trim(coalesce(p.nome, '') || ' ' || coalesce(p.cognome, '')), ', ') into v_figli
      from genitori_figli g join profiles p on p.id = g.atleta_id
      where g.genitore_id = new.id and g.stato <> 'rifiutato' and p.squadra_id = old.squadra_id;
    if v_figli is not null then
      v_chi := trim(coalesce(new.nome, '') || ' ' || coalesce(new.cognome, ''));
      for v_coach in select * from coach_della_squadra(old.squadra_id) loop
        perform crea_notifica(v_coach, 'domanda_squadra', 'Un genitore ha cambiato squadra',
          v_chi || ' è passato a un''altra squadra ma segue ancora ' || v_figli || '. Se non va bene, scollegalo dalle Impostazioni della squadra.',
          '/impostazioni', 'genitore_sposta:' || new.id);
      end loop;
    end if;
  end if;
  return null;
end $$;
revoke all on function public.trg_genitore_esce() from public, anon, authenticated;
drop trigger if exists genitore_esce on public.profiles;
create trigger genitore_esce after update of squadra_id on public.profiles for each row execute function public.trg_genitore_esce();

-- elenco per il coach: chi segue (o chiede di seguire) i suoi atleti, anche se non è più in squadra
create or replace function public.genitori_della_squadra(p_squadra uuid)
returns table(id uuid, genitore text, atleta text, stato text, in_squadra boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not sono_coach_squadra(p_squadra) then raise exception 'Non puoi gestire questa squadra'; end if;
  return query select g.id, trim(coalesce(p.nome, '') || ' ' || coalesce(p.cognome, '')), trim(coalesce(a.nome, '') || ' ' || coalesce(a.cognome, '')),
      g.stato, p.squadra_id is not distinct from p_squadra
    from genitori_figli g join profiles a on a.id = g.atleta_id join profiles p on p.id = g.genitore_id
    where a.squadra_id = p_squadra and g.stato <> 'rifiutato' and g.genitore_id <> g.atleta_id
      and a.eliminato_il is null and p.eliminato_il is null
    order by 2, 3;
end $$;
revoke all on function public.genitori_della_squadra(uuid) from public, anon;
grant execute on function public.genitori_della_squadra(uuid) to authenticated;

-- un account chiuso non vede più il figlio, anche se il telefono è ancora collegato
create or replace function public.sono_genitore_di(p_atleta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from genitori_figli g join profiles p on p.id = g.atleta_id join profiles io on io.id = g.genitore_id
    where g.genitore_id = auth.uid() and g.atleta_id = p_atleta and g.stato = 'approvato' and p.eliminato_il is null and io.eliminato_il is null)
$$;

-- 11) richieste dei genitori
create or replace function public.chiedi_figli(p_atleti uuid[])
returns integer language plpgsql security definer set search_path = public as $$
declare v_io record; v_atleta record; n integer := 0; v_coach uuid; v_chi text;
begin
  select id, nome, cognome, role, squadra_id into v_io from profiles where id = auth.uid() and eliminato_il is null;
  if v_io.id is null then raise exception 'Non autenticato'; end if;
  if v_io.role not in ('genitore', 'admin') then raise exception 'Solo i genitori possono collegarsi a un atleta'; end if;
  if v_io.squadra_id is not null and regola_squadra(v_io.squadra_id, 's_genitori') then
    raise exception 'In questa squadra i collegamenti dei genitori sono chiusi: chiedi al coach';
  end if;
  perform pg_advisory_xact_lock(hashtext('chiedi_figli:' || v_io.id::text));
  v_chi := trim(coalesce(v_io.nome, '') || ' ' || coalesce(v_io.cognome, ''));
  for v_atleta in select id, trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')) as chi from profiles
    where id = any(p_atleti) and role in ('atleta', 'admin') and squadra_id is not null and squadra_id = v_io.squadra_id
      and eliminato_il is null and (id <> v_io.id or v_io.role = 'admin')
  loop
    if v_io.role <> 'admin' and (select count(*) from genitori_figli where genitore_id = v_io.id and stato = 'in_attesa') >= 5 then
      raise exception 'Puoi avere al massimo 5 richieste in attesa: aspetta le risposte';
    end if;
    insert into genitori_figli (genitore_id, atleta_id) values (v_io.id, v_atleta.id)
    on conflict (genitore_id, atleta_id) do update set stato = 'in_attesa', created_at = now(), risposta_il = null
      where genitori_figli.stato = 'rifiutato' and genitori_figli.risposta_il < now() - interval '7 days';
    if found then
      n := n + 1;
      perform crea_notifica(v_atleta.id, 'richiesta_genitore', 'Un genitore vuole seguirti',
        v_chi || ' chiede di vedere gare e presenze. Approva solo se è davvero un tuo genitore.', '/profilo', 'richiesta:' || v_io.id);
      for v_coach in select * from coach_della_squadra(v_io.squadra_id) loop
        if v_coach <> v_io.id then
          perform crea_notifica(v_coach, 'domanda_squadra', 'Un genitore si collega a un atleta',
            v_chi || ' ha chiesto di seguire ' || v_atleta.chi || '. Se non è un suo genitore, scollegalo dalle Impostazioni della squadra.',
            '/impostazioni', 'genitore:' || v_io.id || ':' || v_atleta.id);
        end if;
      end loop;
    end if;
  end loop;
  return n;
end $$;
-- il genitore non cancella un rifiuto (altrimenti richiederebbe subito) e ritira una richiesta solo dopo un giorno
drop policy if exists "genitori_figli scollega" on public.genitori_figli;
create policy "genitori_figli scollega" on public.genitori_figli for delete to authenticated
  using ((genitore_id = (select auth.uid()) and (stato = 'approvato' or (stato = 'in_attesa' and created_at < now() - interval '1 day')))
    or atleta_id = (select auth.uid()) or sono_coach_di(atleta_id));

-- l'atleta legge solo nome e cognome di chi vuole seguirlo (prima tutto il profilo, data di nascita compresa)
drop policy if exists "atleta vede chi lo segue" on public.profiles;
create or replace function public.chi_mi_segue()
returns table(id uuid, genitore_id uuid, nome text, cognome text, stato text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select g.id, g.genitore_id, p.nome, p.cognome, g.stato, g.created_at
  from genitori_figli g join profiles p on p.id = g.genitore_id
  where g.atleta_id = auth.uid() and g.stato <> 'rifiutato' and p.eliminato_il is null
  order by g.created_at desc
$$;
revoke all on function public.chi_mi_segue() from public, anon;
grant execute on function public.chi_mi_segue() to authenticated;

-- un coach rifiutato non richiede subito: aspetta 7 giorni
create table if not exists public.coach_rifiutati (
  squadra_id uuid not null references public.squadre(id) on delete cascade,
  coach_id uuid not null references public.profiles(id) on delete cascade,
  il timestamptz not null default now(), primary key (squadra_id, coach_id));
alter table public.coach_rifiutati enable row level security;
revoke all on public.coach_rifiutati from public, anon, authenticated;
create or replace function public.trg_coach_rifiutato()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.stato = 'in_attesa' and exists (select 1 from squadre where id = old.squadra_id and coach_id = auth.uid())
       and exists (select 1 from profiles where id = old.coach_id) then
      insert into coach_rifiutati (squadra_id, coach_id) values (old.squadra_id, old.coach_id)
        on conflict (squadra_id, coach_id) do update set il = now();
    end if;
    return null;
  end if;
  if new.stato = 'in_attesa' and exists (select 1 from coach_rifiutati where squadra_id = new.squadra_id and coach_id = new.coach_id and il > now() - interval '7 days') then
    raise exception 'Il coach di questa squadra ha già detto di no: puoi richiederlo tra una settimana';
  end if;
  return new;
end $$;
revoke all on function public.trg_coach_rifiutato() from public, anon, authenticated;
drop trigger if exists coach_rifiutato on public.coach_squadra;
create trigger coach_rifiutato after delete on public.coach_squadra for each row execute function public.trg_coach_rifiutato();
drop trigger if exists coach_richiede on public.coach_squadra;
create trigger coach_richiede before insert on public.coach_squadra for each row execute function public.trg_coach_rifiutato();

-- chi ha solo chiesto di entrare non legge il nome del coach (chi è invitato sì)
create or replace function public.mie_richieste()
returns table(id uuid, squadra_id uuid, squadra_nome text, coach_nome text, created_at timestamptz, tipo text)
language sql stable security definer set search_path = public as $$
  select r.id, r.squadra_id, s.nome,
    case when r.tipo = 'invito' then trim(coalesce(c.nome, '') || ' ' || coalesce(c.cognome, '')) end, r.created_at, r.tipo
  from richieste_squadra r
  join squadre s on s.id = r.squadra_id
  left join profiles c on c.id = coalesce(r.richiesta_da, s.coach_id)
  where r.persona_id = auth.uid() and r.stato = 'in_attesa'
  order by r.created_at desc
$$;

-- 12) nomi
create or replace function public.pulisci_nome(p text)
returns text language sql immutable set search_path = public as $$
  select left(trim(regexp_replace(p, '[\u0001-\u001F\u007F-\u00A0\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\u3164\uFEFF\uFFA0]+', ' ', 'g')), 40)
$$;
create or replace function public.trg_nomi_corti()
returns trigger language plpgsql set search_path = public as $$
begin
  new.nome := pulisci_nome(new.nome);
  new.cognome := pulisci_nome(new.cognome);
  if tg_op = 'UPDATE' and coalesce(new.nome, '') = '' and coalesce(old.nome, '') <> '' then raise exception 'Il nome non può essere vuoto'; end if;
  return new;
end $$;
revoke all on function public.trg_nomi_corti() from public, anon, authenticated;

create or replace function public.trg_nome_cambiato()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_coach uuid;
begin
  if new.squadra_id is null or (new.nome, new.cognome) is not distinct from (old.nome, old.cognome) then return null; end if;
  for v_coach in select * from coach_della_squadra(new.squadra_id) loop
    if v_coach <> new.id and v_coach is distinct from auth.uid() then
      perform crea_notifica(v_coach, 'domanda_squadra', 'Cambio di nome',
        trim(coalesce(old.nome, '') || ' ' || coalesce(old.cognome, '')) || ' ora si chiama '
          || trim(coalesce(new.nome, '') || ' ' || coalesce(new.cognome, '')) || '.', '/impostazioni', 'nome:' || new.id);
    end if;
  end loop;
  return null;
exception when others then return null; -- un avviso non blocca mai il salvataggio
end $$;
revoke all on function public.trg_nome_cambiato() from public, anon, authenticated;
drop trigger if exists nome_cambiato on public.profiles;
create trigger nome_cambiato after update of nome, cognome on public.profiles for each row execute function public.trg_nome_cambiato();

-- nomi di squadra "quasi uguali" (spazi, punti, maiuscole) e lettere di altri alfabeti che sembrano le nostre
create or replace function public.nome_confronto(p text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(lower(normalize(coalesce(p, ''), NFKC)), '[[:space:][:punct:]]+', '', 'g')
$$;
create or replace function public.trg_nome_squadra()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.nome := trim(regexp_replace(normalize(new.nome, NFC), '\s+', ' ', 'g'));
  if auth.uid() is not null and not coalesce(is_admin(), false) and new.nome ~ '[^ -~\u00A1-\u00AC\u00AE-\u024F\u2018\u2019]' then
    raise exception 'Nel nome della squadra usa solo lettere, numeri e punteggiatura normale';
  end if;
  if exists (select 1 from squadre where id <> new.id and nome_confronto(nome) = nome_confronto(new.nome)) then
    raise exception 'Esiste già una squadra con un nome uguale o quasi: scegline un altro';
  end if;
  return new;
end $$;
revoke all on function public.trg_nome_squadra() from public, anon, authenticated;
drop trigger if exists nome_squadra on public.squadre;
create trigger nome_squadra before insert or update of nome on public.squadre for each row execute function public.trg_nome_squadra();

-- 13) cuori e "bravo": p_descrizione resta per le app non ancora aggiornate, ma non si usa più
create or replace function public.incoraggia(p_atleta uuid, p_tipo text, p_riferimento text, p_descrizione text)
returns void language plpgsql security definer set search_path = public as $$
declare v_nome text; g record; v_per text; v_squadra uuid;
begin
  if not sono_genitore_di(p_atleta) then raise exception 'Puoi incoraggiare solo i tuoi figli'; end if;
  if p_tipo not in ('cuore', 'bravo') then raise exception 'Tipo non valido'; end if;
  select squadra_id into v_squadra from profiles where id = p_atleta;
  if v_squadra is not null and not regola_squadra(v_squadra, 'g_cuori') then raise exception 'In questa squadra i cuori sono spenti'; end if;
  if p_riferimento ~ '^gara:[0-9a-f-]{36}$' then
    select distanza, stile, tempo into g from gare where id::text = substr(p_riferimento, 6) and atleta_id = p_atleta and tempo is not null;
    if not found then raise exception 'Questa gara non c''è più'; end if;
    v_per := 'i ' || g.distanza || ' ' || coalesce(stile_breve(g.stile), '') || ' in gara in ' || left(g.tempo, 12);
  elsif p_riferimento ~ '^allenamento:[0-9a-f-]{36}$' and coalesce(is_admin(), false) then
    v_per := 'un allenamento'; -- l'admin che guarda l'app come genitore di sé stesso
  else
    raise exception 'Si incoraggia una gara';
  end if;
  perform pg_advisory_xact_lock(hashtext('incoraggia:' || auth.uid()::text));
  if (select count(*) from incoraggiamenti where genitore_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Per oggi ne hai mandati abbastanza: riprova domani';
  end if;
  insert into incoraggiamenti (genitore_id, atleta_id, tipo, riferimento, descrizione)
  values (auth.uid(), p_atleta, p_tipo, p_riferimento, left(v_per, 200)) on conflict (genitore_id, riferimento, tipo) do nothing;
  if not found then return; end if;
  select trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')) into v_nome from profiles where id = auth.uid();
  perform crea_notifica(p_atleta, 'incoraggiamento',
    case p_tipo when 'cuore' then '❤️ Un cuore per te' else '👏 Bravo!' end,
    coalesce(nullif(v_nome, ''), 'Un genitore') || case p_tipo when 'cuore' then ' ti ha mandato un cuore' else ' ti dice bravo' end
      || ' per ' || v_per || '.', '/dashboard', null);
end $$;

-- 14) gare dei compagni: solo le colonne che l'app mostra, niente note, luogo, orario.
-- Gli atleti vedono anche le gare in arrivo; il genitore (con un figlio approvato in squadra) solo i risultati.
create or replace function public.vedo_gare_compagni(p_future boolean)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select case
      when io.eliminato_il is not null or io.squadra_id is null then false
      when io.role = 'admin' then true
      when not (regola_squadra(io.squadra_id, 'a_compagni') or regola_squadra(io.squadra_id, 'a_record')) then false
      when io.role = 'genitore' then not p_future and exists (select 1 from genitori_figli g join profiles f on f.id = g.atleta_id
          where g.genitore_id = io.id and g.stato = 'approvato' and f.squadra_id = io.squadra_id and f.eliminato_il is null)
      else true end
    from profiles io where io.id = auth.uid()), false)
$$;
revoke all on function public.vedo_gare_compagni(boolean) from public, anon;
grant execute on function public.vedo_gare_compagni(boolean) to authenticated;
drop policy if exists "atleta vede le gare dei compagni" on public.gare;
create or replace view public.gare_compagni with (security_barrier = true) as
  select g.id, g.atleta_id, g.nome_gara, g.distanza, g.stile, g.vasca, g.tempo, g.passaggi, g.data_gara, g.created_at, g.da_confermare, g.piazzamento, g.partenza
  from public.gare g join public.compagni_squadra c on c.id = g.atleta_id
  where not g.da_confermare and c.tempi_visibili
    and ((select public.vedo_gare_compagni(true)) or (g.tempo is not null and (select public.vedo_gare_compagni(false))));
revoke all on public.gare_compagni from public, anon, authenticated;
grant select on public.gare_compagni to authenticated;

-- interruttori del Pannello: chi scrive tempi, gare, presenze e piano (l'admin può sempre)
create or replace function public.puo_scrivere(p_squadra uuid, p_chiave text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_admin(), false) or p_squadra is null
    or (not regola_squadra(p_squadra, 's_sola') and (p_chiave is null or regola_squadra(p_squadra, p_chiave)))
$$;
create or replace function public.puo_scrivere_di(p_atleta uuid, p_chiave_atleta text, p_chiave_coach text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.puo_scrivere((select squadra_id from profiles where id = p_atleta),
    case when p_atleta = auth.uid() then p_chiave_atleta else p_chiave_coach end)
$$;
revoke all on function public.puo_scrivere(uuid, text), public.puo_scrivere_di(uuid, text, text) from public, anon;
grant execute on function public.puo_scrivere(uuid, text), public.puo_scrivere_di(uuid, text, text) to authenticated;
do $$
declare x text[];
begin
  foreach x slice 1 in array array[
    ['allenamenti', 'puo_scrivere_di(atleta_id, ''a_tempi'', null)', 'puo_scrivere_di(atleta_id, null, null)'],
    ['gare', 'puo_scrivere_di(atleta_id, ''a_gare'', ''c_gare'')', 'puo_scrivere_di(atleta_id, null, null)'],
    ['presenze', 'puo_scrivere_di(atleta_id, null, ''c_presenze'')', 'puo_scrivere_di(atleta_id, null, ''c_presenze'')'],
    ['allenamenti_squadra', 'puo_scrivere(squadra_id, ''c_pubblica'')', 'puo_scrivere(squadra_id, ''c_pubblica'')']] loop
    execute format('drop policy if exists "interruttori inserire" on public.%I', x[1]);
    execute format('drop policy if exists "interruttori cambiare" on public.%I', x[1]);
    execute format('drop policy if exists "interruttori togliere" on public.%I', x[1]);
    execute format('create policy "interruttori inserire" on public.%I as restrictive for insert to authenticated with check (%s)', x[1], x[2]);
    execute format('create policy "interruttori cambiare" on public.%I as restrictive for update to authenticated using (%s)', x[1], x[3]);
    execute format('create policy "interruttori togliere" on public.%I as restrictive for delete to authenticated using (%s)', x[1], x[3]);
  end loop;
end $$;

-- 15) coach: i poteri seguono il ruolo e la squadra; le domande vecchie si chiudono quando si entra in una squadra
create or replace function public.trg_ruolo_e_squadra()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and old.role in ('coach', 'admin') and new.role not in ('coach', 'admin') then
    delete from coach_squadra where coach_id = new.id;
    update squadre set coach_id = null where coach_id = new.id;
    delete from calendari_personali where utente_id = new.id;
  end if;
  if new.squadra_id is distinct from old.squadra_id and new.squadra_id is not null then
    delete from richieste_squadra where persona_id = new.id and stato = 'in_attesa' and squadra_id <> new.squadra_id;
  end if;
  return null;
end $$;
revoke all on function public.trg_ruolo_e_squadra() from public, anon, authenticated;
drop trigger if exists ruolo_e_squadra on public.profiles;
create trigger ruolo_e_squadra after update of role, squadra_id on public.profiles for each row execute function public.trg_ruolo_e_squadra();

-- una domanda fatta mentre si è in un'altra squadra vale 7 giorni (poi va rifatta), e il coach di prima lo viene a sapere
create or replace function public.rispondi_domanda(p_richiesta uuid, p_accetta boolean)
returns text language plpgsql security definer set search_path = public as $$
declare v_squadra uuid; v_persona uuid; v_nome text; v_nome_squadra text; v_quando timestamptz; v_prima uuid; v_coach uuid;
begin
  select squadra_id, persona_id, created_at into v_squadra, v_persona, v_quando from richieste_squadra
  where id = p_richiesta and tipo = 'domanda' and stato = 'in_attesa' for update;
  if v_squadra is null then raise exception 'Domanda non trovata o già gestita'; end if;
  if not public.sono_coach_squadra(v_squadra) then raise exception 'Non puoi gestire questa squadra'; end if;
  select squadra_id, trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')) into v_prima, v_nome from profiles where id = v_persona;
  if p_accetta and v_prima is not null and v_prima <> v_squadra and v_quando < now() - interval '7 days' then
    raise exception 'Questa domanda è vecchia e la persona è in un''altra squadra: chiedile di rifarla';
  end if;
  update richieste_squadra set stato = case when p_accetta then 'accettata' else 'rifiutata' end, risposta_il = now()
  where id = p_richiesta;
  select nome into v_nome_squadra from squadre where id = v_squadra;
  if p_accetta then
    update profiles set squadra_id = v_squadra where id = v_persona;
    if v_prima is not null and v_prima <> v_squadra then
      for v_coach in select * from coach_della_squadra(v_prima) loop
        perform crea_notifica(v_coach, 'domanda_squadra', 'Cambio di squadra',
          v_nome || ' ha chiesto di passare a ' || coalesce(v_nome_squadra, 'un''altra squadra') || ': la richiesta è stata accettata.', '/squadra', 'cambio:' || v_persona);
      end loop;
    end if;
  end if;
  perform crea_notifica(v_persona, 'squadra',
    case when p_accetta then 'Sei nella squadra ' || coalesce(v_nome_squadra, '') else 'Richiesta non accettata' end,
    case when p_accetta then 'Il coach ha accettato la tua richiesta: da ora valgono le impostazioni di ' || coalesce(v_nome_squadra, 'squadra') || '.'
         else 'Il coach di ' || coalesce(v_nome_squadra, 'questa squadra') || ' non ha accettato la richiesta. Se è uno sbaglio, parlane con lui.' end,
    '/dashboard', 'risposta_domanda:' || p_richiesta);
  return v_nome;
end $$;

-- pulizia una volta sola di quello che è già rimasto indietro (sul sito vero, il 13/12, zero righe)
delete from public.coach_squadra c using public.profiles p where p.id = c.coach_id and p.role in ('atleta', 'genitore');
delete from public.richieste_squadra r using public.profiles p
  where p.id = r.persona_id and r.stato = 'in_attesa' and p.squadra_id is not null and p.squadra_id <> r.squadra_id;

-- il titolare sostituito esce dalla squadra (l'admin può rimetterlo come secondo coach)
create or replace function public.trg_titolare_cambiato()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.coach_id is not null and new.coach_id is not null and new.coach_id <> old.coach_id then
    update profiles set squadra_id = null where id = old.coach_id and role = 'coach' and squadra_id = new.id
      and not exists (select 1 from coach_squadra c where c.coach_id = old.coach_id and c.squadra_id = new.id and c.stato = 'approvato');
  end if;
  return null;
end $$;
revoke all on function public.trg_titolare_cambiato() from public, anon, authenticated;
drop trigger if exists titolare_cambiato on public.squadre;
create trigger titolare_cambiato after update of coach_id on public.squadre for each row execute function public.trg_titolare_cambiato();

-- 16) quantità. Ogni giorno, a persona: chi è in squadra 500 righe e 1 MB, chi non è in squadra 60 righe e 100 KB,
-- il coach 5000 righe e 5 MB (oggi il massimo vero è 7 allenamenti e 3 gare al giorno a persona). L'admin non ha limite.
create table if not exists public.scritture_giorno (
  utente_id uuid not null references public.profiles(id) on delete cascade,
  giorno date not null, righe integer not null default 0, lettere bigint not null default 0,
  primary key (utente_id, giorno));
alter table public.scritture_giorno enable row level security;
revoke all on public.scritture_giorno from public, anon, authenticated;

create or replace function public.trg_scritture_giorno()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_righe int; v_lettere bigint; v_oggi date := (now() at time zone 'Europe/Rome')::date; v_ruolo text; v_squadra uuid; r record; v_mr int; v_ml bigint;
begin
  if auth.uid() is null or pg_trigger_depth() > 1 then return null; end if;
  select count(*), coalesce(sum(octet_length(n::text)), 0) into v_righe, v_lettere from nuove n;
  if v_righe = 0 then return null; end if;
  select role, squadra_id into v_ruolo, v_squadra from profiles where id = auth.uid();
  if v_ruolo is null or v_ruolo = 'admin' then return null; end if;
  insert into scritture_giorno as s (utente_id, giorno, righe, lettere) values (auth.uid(), v_oggi, v_righe, v_lettere)
    on conflict (utente_id, giorno) do update set righe = s.righe + excluded.righe, lettere = s.lettere + excluded.lettere
    returning s.righe, s.lettere into r;
  if v_ruolo = 'coach' then v_mr := 5000; v_ml := 5000000;
  elsif v_squadra is null then v_mr := 60; v_ml := 100000;
  else v_mr := 500; v_ml := 1000000; end if;
  if r.righe > v_mr or r.lettere > v_ml then raise exception 'Hai salvato troppe cose oggi: riprova domani o scrivi all''amministratore'; end if;
  delete from scritture_giorno where utente_id = auth.uid() and giorno < v_oggi - 7;
  return null;
end $$;
revoke all on function public.trg_scritture_giorno() from public, anon, authenticated;

create or replace function public.trg_grandezza_massima()
returns trigger language plpgsql set search_path = public as $$
begin
  if octet_length(new::text) > 30000 then raise exception 'Testo troppo lungo: accorcialo e riprova'; end if;
  return new;
end $$;
-- tutte le tabelle in cui l'app scrive direttamente (prima era un elenco a mano: mancavano i punti e le notifiche)
do $$
declare t text;
begin
  for t in select distinct p.tablename from pg_policies p join pg_class c on c.relname = p.tablename and c.relkind = 'r'
      and c.relnamespace = 'public'::regnamespace where p.schemaname = 'public' and p.cmd in ('INSERT', 'UPDATE', 'ALL') loop
    execute format('drop trigger if exists grandezza_massima on public.%I', t);
    execute format('create trigger grandezza_massima before insert or update on public.%I for each row execute function public.trg_grandezza_massima()', t);
    if t in ('profiles', 'squadre', 'notifiche') then continue; end if;
    execute format('drop trigger if exists scritture_nuove on public.%I', t);
    execute format('create trigger scritture_nuove after insert on public.%I referencing new table as nuove for each statement execute function public.trg_scritture_giorno()', t);
    execute format('drop trigger if exists scritture_cambiate on public.%I', t);
    execute format('create trigger scritture_cambiate after update on public.%I referencing new table as nuove for each statement execute function public.trg_scritture_giorno()', t);
  end loop;
end $$;

-- notifiche a raffica: al massimo 30 all'ora dello stesso tipo alla stessa persona (oggi il massimo vero è 4 in tutto)
create or replace function public.crea_notifica(p_dest uuid, p_tipo text, p_titolo text, p_testo text, p_link text, p_chiave text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_dest is null or not notifica_attiva(p_tipo) or account_eliminato(p_dest) then return; end if;
  if p_chiave is not null and exists (
    select 1 from notifiche where destinatario_id = p_dest and chiave = p_chiave and created_at > now() - interval '10 minutes'
  ) then return; end if;
  if (select count(*) from notifiche where destinatario_id = p_dest and tipo = p_tipo and created_at > now() - interval '1 hour') >= 30 then return; end if;
  insert into notifiche (destinatario_id, tipo, titolo, testo, link, chiave)
  values (p_dest, p_tipo, left(p_titolo, 150), left(p_testo, 1000), p_link, p_chiave);
end $$;

-- registro errori: chi non ha fatto l'accesso non può occupare i posti di chi usa l'app
alter table public.errori_app add column if not exists anonimo boolean not null default false;
create or replace function public.registra_errore(p_messaggio text, p_dettagli text, p_pagina text, p_dispositivo text, p_versione text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_utente uuid := auth.uid();
  v_msg text := left(coalesce(trim(p_messaggio), ''), 500);
  v_pagina text := left(coalesce(p_pagina, ''), 200);
  v_id uuid; v_anonimo boolean;
begin
  if v_msg = '' then return; end if;
  if v_utente is not null and not exists (select 1 from profiles where id = v_utente) then v_utente := null; end if;
  v_anonimo := v_utente is null;
  -- stesso errore, stessa pagina nelle ultime 24 ore: si conta e basta
  update errori_app set volte = volte + 1, ultima_volta = now()
    where id = (select id from errori_app where messaggio = v_msg and coalesce(pagina, '') = v_pagina
                  and ultima_volta > now() - interval '24 hours' order by ultima_volta desc limit 1)
    returning id into v_id;
  if v_id is not null then return; end if;
  if v_anonimo and (select count(*) from errori_app where anonimo and created_at > now() - interval '1 hour') >= 30 then return; end if;
  if not v_anonimo and (select count(*) from errori_app where utente_id = v_utente and created_at > now() - interval '1 hour') >= 30 then return; end if;
  if (select count(*) from errori_app where created_at > now() - interval '1 hour') >= 300 then return; end if;
  insert into errori_app (utente_id, pagina, messaggio, dettagli, dispositivo, versione, anonimo)
  values (v_utente, nullif(v_pagina, ''), v_msg, left(p_dettagli, 4000), left(p_dispositivo, 300), left(p_versione, 20), v_anonimo);
  delete from errori_app where ultima_volta < now() - interval '60 days';
end $$;

-- copia notturna: una tabella che non riesce non ferma le altre; le copie non superano 150 MB (restano sempre le ultime
-- 3 notti); se lo spazio supera 250 MB (la metà del piano gratuito) gli admin ricevono un avviso
create or replace function copie.fai_copia()
returns text language plpgsql security definer set search_path = public, copie as $$
declare t text; oggi date := (now() at time zone 'Europe/Rome')::date; totale int := 0; saltate text := ''; v_peso bigint; a uuid;
begin
  foreach t in array array['squadre', 'profiles', 'allenamenti_squadra', 'presenze', 'allenamenti', 'gare',
    'punti_movimenti', 'punti_config', 'premi_catalogo', 'premi_atleta', 'genitori_figli', 'incoraggiamenti',
    'notifiche', 'atleta_riferimenti', 'richieste_squadra', 'segnalazioni', 'accessi_admin', 'tipi_lavoro',
    'tipi_lavoro_squadra', 'impostazioni_app', 'impostazioni_squadra', 'errori_app', 'video', 'allenamenti_extra',
    'societa', 'registro_modifiche', 'punti_voci', 'premi_proposte', 'riscaldamenti', 'manifestazioni_fin', 'iscrizioni_fin', 'gare_squadra', 'gare_commenti']
  loop
    if to_regclass('public.' || t) is null then continue; end if;
    begin
      execute format('insert into copie.istantanee (giorno, tabella, righe, quante)
        select $1, $2, coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb), count(*) from public.%I x
        on conflict (giorno, tabella) do update set righe = excluded.righe, quante = excluded.quante, fatta_il = now()', t)
        using oggi, t;
      totale := totale + 1;
    exception when others then saltate := saltate || ' ' || t;
    end;
  end loop;
  delete from copie.istantanee where giorno < oggi - 14;
  loop
    select coalesce(sum(pg_column_size(righe)), 0) into v_peso from copie.istantanee;
    exit when v_peso < 150000000 or (select count(distinct giorno) from copie.istantanee) <= 3;
    delete from copie.istantanee where giorno = (select min(giorno) from copie.istantanee);
  end loop;
  if saltate <> '' or pg_database_size(current_database()) > 250000000 then
    for a in select id from profiles where role = 'admin' and eliminato_il is null loop
      perform crea_notifica(a, 'avviso', 'Controllare la banca dati',
        case when saltate <> '' then 'La copia di stanotte non è riuscita per:' || saltate || '. ' else '' end
          || 'Spazio usato: ' || pg_database_size(current_database()) / 1000000 || ' MB su 500.', '/admin', null);
    end loop;
  end if;
  return format('Copia del %s: %s tabelle%s', oggi, totale, case when saltate <> '' then ', saltate:' || saltate else '' end);
end $$;

-- risultati ufficiali: si cercano solo per chi è in una squadra
create or replace function public.chiama_risultati()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_chiave text; v_ora timestamp := now() at time zone 'Europe/Rome'; v_oggi date := v_ora::date;
begin
  if not exists (
    select 1 from gare g join profiles p on p.id = g.atleta_id and p.squadra_id is not null and p.eliminato_il is null
    where g.piazzamento is null and (
      g.data_gara between v_oggi - 1 and v_oggi                                             -- giorno di gara e dopo: ogni 30 minuti
      or (g.data_gara between v_oggi - 7 and v_oggi - 2                                     -- poi tre volte al giorno
          and extract(hour from v_ora) in (8, 14, 20) and extract(minute from v_ora) < 30))
  ) then return; end if;
  select valore into v_url from segreti where chiave = 'url_funzioni';
  select valore into v_chiave from segreti where chiave = 'chiave_interna';
  if v_url is null or v_chiave is null then return; end if;
  perform net.http_post(url := v_url || '/risultati', body := jsonb_build_object('interno', v_chiave),
    headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 60000);
end $$;

-- 17) punti dati a mano: solo da una voce della squadra dell'atleta, con i punti di quella voce
create or replace function public.voce_valida(p_atleta uuid, p_squadra uuid, p_punti integer, p_riferimento text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from punti_voci v join profiles p on p.id = p_atleta and p.squadra_id = v.squadra_id
    where v.squadra_id = p_squadra and v.punti = p_punti and p_riferimento like 'voce:' || v.id || ':%')
$$;
revoke all on function public.voce_valida(uuid, uuid, integer, text) from public, anon;
grant execute on function public.voce_valida(uuid, uuid, integer, text) to authenticated;
drop policy if exists "movimenti bonus coach" on public.punti_movimenti;
create policy "movimenti bonus coach" on public.punti_movimenti for insert to authenticated
  with check (sono_coach_di(atleta_id) and length(motivo) <= 200 and length(riferimento) <= 200 and voce_valida(atleta_id, squadra_id, punti, riferimento));
alter table public.punti_voci drop constraint if exists punti_voci_massimo;
alter table public.punti_voci add constraint punti_voci_massimo check (punti <= 1000 and length(nome) <= 200);
revoke update on public.notifiche from authenticated;
grant update (letta) on public.notifiche to authenticated;

-- 18) iscrizioni bloccate dal Pannello: la registrazione riesce, la domanda alla squadra non parte e il coach non riceve avvisi
create or replace function public.trg_iscrizioni_chiuse()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tipo = 'domanda' and new.stato = 'in_attesa'
     and (regola_squadra(new.squadra_id, 's_iscrizioni') or account_eliminato(new.persona_id)) then return null; end if;
  return new;
end $$;
revoke all on function public.trg_iscrizioni_chiuse() from public, anon, authenticated;
drop trigger if exists iscrizioni_chiuse on public.richieste_squadra;
create trigger iscrizioni_chiuse before insert on public.richieste_squadra for each row execute function public.trg_iscrizioni_chiuse();
create or replace function public.avvisa_coach_domanda(p_squadra uuid, p_persona uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_coach uuid; v_squadra text; v_chi text; v_ruolo text;
begin
  if not exists (select 1 from richieste_squadra where squadra_id = p_squadra and persona_id = p_persona and stato = 'in_attesa') then return; end if;
  select nome into v_squadra from squadre where id = p_squadra;
  select trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')), role into v_chi, v_ruolo from profiles where id = p_persona;
  for v_coach in select * from public.coach_della_squadra(p_squadra) loop
    perform crea_notifica(v_coach, 'domanda_squadra', 'Nuova richiesta di entrare',
      coalesce(nullif(v_chi, ''), 'Una persona') || case when v_ruolo = 'genitore' then ' (genitore)' else '' end
        || ' chiede di entrare in ' || coalesce(v_squadra, 'squadra') || '. Approva o rifiuta dalla pagina Oggi.',
      '/dashboard', 'domanda:' || p_persona || ':' || p_squadra);
  end loop;
end $$;
revoke all on function public.avvisa_coach_domanda(uuid, uuid) from public, anon, authenticated;

-- 19) traccia degli accessi dell'admin: resta anche se uno dei due account viene cancellato
alter table public.accessi_admin alter column admin_id drop not null, alter column target_id drop not null;
alter table public.accessi_admin drop constraint if exists accessi_admin_admin_id_fkey, drop constraint if exists accessi_admin_target_id_fkey;
alter table public.accessi_admin add constraint accessi_admin_admin_id_fkey foreign key (admin_id) references public.profiles(id) on delete set null,
  add constraint accessi_admin_target_id_fkey foreign key (target_id) references public.profiles(id) on delete set null;

-- notifiche sul telefono: solo gli indirizzi precisi dei quattro servizi
alter table public.push_iscrizioni drop constraint if exists push_iscrizioni_indirizzo;
alter table public.push_iscrizioni add constraint push_iscrizioni_indirizzo check (
  length(endpoint) <= 1000 and length(p256dh) <= 200 and length(auth) <= 100
  and endpoint ~ '^https://(fcm\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)/[^[:space:]]+$');

-- 20) chi lascia la squadra non riceve più le gare preparate prima (e il vecchio coach non ne legge le iscrizioni future)
create or replace function public.trg_iscrizioni_fin_uscita()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.squadra_id is not null and new.squadra_id is distinct from old.squadra_id then
    delete from iscrizioni_fin i using manifestazioni_fin m
      where m.id = i.manifestazione_id and m.squadra_id = old.squadra_id and i.atleta_id = new.id
        and (i.gara_id is null or i.data >= (now() at time zone 'Europe/Rome')::date);
  end if;
  return null;
end $$;
revoke all on function public.trg_iscrizioni_fin_uscita() from public, anon, authenticated;
drop trigger if exists iscrizioni_fin_uscita on public.profiles;
create trigger iscrizioni_fin_uscita after update of squadra_id on public.profiles for each row execute function public.trg_iscrizioni_fin_uscita();

create or replace function public.crea_gare_fin(p_manifestazione uuid, p_atleta uuid default null)
returns integer language plpgsql security definer set search_path = public as $$
declare v_m record; v_i record; v_id uuid; v_n integer := 0;
begin
  select * into v_m from manifestazioni_fin where id = p_manifestazione;
  if v_m.id is null or not v_m.pubblicata then return 0; end if;
  for v_i in
    select i.* from iscrizioni_fin i join profiles p on p.id = i.atleta_id and p.squadra_id = v_m.squadra_id and p.eliminato_il is null
      where i.manifestazione_id = p_manifestazione and i.stato = 'confermata' and i.gara_id is null
      and (p_atleta is null or i.atleta_id = p_atleta)
    order by i.atleta_id, i.data nulls last, i.orario nulls last
  loop
    select id into v_id from gare
      where atleta_id = v_i.atleta_id and data_gara = coalesce(v_i.data, current_date)
        and distanza = v_i.distanza and stile = v_i.stile
      limit 1;
    if v_id is null then
      insert into gare (atleta_id, nome_gara, distanza, stile, data_gara, orario, luogo, vasca, tempo_iscrizione, passaggi, ordine, note)
      values (v_i.atleta_id, v_m.nome, v_i.distanza, v_i.stile, coalesce(v_i.data, current_date), v_i.orario,
        v_m.citta || coalesce(' · ' || v_m.impianto, ''), v_m.vasca, v_i.tempo_iscrizione, '[]'::jsonb,
        (select count(*) from iscrizioni_fin x where x.manifestazione_id = p_manifestazione and x.atleta_id = v_i.atleta_id
          and x.gara_id is not null)::smallint,
        'FIN · ' || coalesce(v_i.societa, ''))
      returning id into v_id;
      v_n := v_n + 1;
    end if;
    update iscrizioni_fin set gara_id = v_id where id = v_i.id;
    v_id := null;
  end loop;
  return v_n;
end $$;

-- un'iscrizione si lega solo a una gara dello stesso atleta
create or replace function public.trg_iscrizione_gara_giusta()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.gara_id is not null and not exists (select 1 from gare where id = new.gara_id and atleta_id = new.atleta_id) then
    raise exception 'La gara non è di questo atleta';
  end if;
  return new;
end $$;
revoke all on function public.trg_iscrizione_gara_giusta() from public, anon, authenticated;
drop trigger if exists iscrizione_gara_giusta on public.iscrizioni_fin;
create trigger iscrizione_gara_giusta before insert or update of gara_id, atleta_id on public.iscrizioni_fin for each row execute function public.trg_iscrizione_gara_giusta();

-- 21) ogni account si può cancellare davvero: chi ha scritto una presenza o un piano resta solo come "nessuno",
-- e l'autore è sempre chi sta scrivendo (prima si poteva indicare un'altra persona, e bloccarne la cancellazione)
alter table public.presenze drop constraint if exists presenze_segnato_da_fkey;
alter table public.presenze add constraint presenze_segnato_da_fkey foreign key (segnato_da) references public.profiles(id) on delete set null;
alter table public.allenamenti_squadra drop constraint if exists allenamenti_squadra_coach_id_fkey;
alter table public.allenamenti_squadra add constraint allenamenti_squadra_coach_id_fkey foreign key (coach_id) references public.profiles(id) on delete set null;
-- cancellare un coach non deve portarsi via la squadra: resta senza primo coach
alter table public.squadre drop constraint if exists squadre_coach_id_fkey;
alter table public.squadre add constraint squadre_coach_id_fkey foreign key (coach_id) references public.profiles(id) on delete set null;
create or replace function public.trg_autore_vero()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_table_name = 'presenze' then
    if new.segnato_da is not null and (tg_op = 'INSERT' or new.segnato_da is distinct from old.segnato_da) then new.segnato_da := auth.uid(); end if;
  elsif new.coach_id is not null and (tg_op = 'INSERT' or new.coach_id is distinct from old.coach_id) then new.coach_id := auth.uid(); end if;
  return new;
end $$;
revoke all on function public.trg_autore_vero() from public, anon, authenticated;
drop trigger if exists autore_vero on public.presenze;
create trigger autore_vero before insert or update on public.presenze for each row execute function public.trg_autore_vero();
drop trigger if exists autore_vero on public.allenamenti_squadra;
create trigger autore_vero before insert or update on public.allenamenti_squadra for each row execute function public.trg_autore_vero();

-- 22) premi vinti: il coach può solo segnarli come consegnati (prima poteva cambiarne nome, costo e squadra)
revoke update on public.premi_atleta from authenticated;
grant update (usato, usato_il) on public.premi_atleta to authenticated;

-- 23) il codice titolare dura 90 giorni: uno vecchio rimasto in una chat non consegna la squadra a chi lo trova
CREATE OR REPLACE FUNCTION public.assegna_titolare(p_persona uuid, p_codice text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_squadra uuid; v_nome text; v_chi text; v_admin uuid;
begin
  -- cancellando la riga, due persone con lo stesso codice non possono passare tutte e due
  delete from codici_titolare c using squadre s
    where c.codice = public.pulisci_codice(p_codice) and s.id = c.squadra_id and s.coach_id is null
      and c.creato_il > now() - interval '90 days'
    returning s.id, s.nome into v_squadra, v_nome;
  if v_squadra is null then raise exception 'Codice non valido, scaduto o già usato: chiedine uno nuovo'; end if;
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
end $function$;
CREATE OR REPLACE FUNCTION public.controlla_codice_titolare(p_codice text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select s.nome from codici_titolare c join squadre s on s.id = c.squadra_id
  where c.codice = public.pulisci_codice(p_codice) and s.coach_id is null
    and c.creato_il > now() - interval '90 days'
$function$;
CREATE OR REPLACE FUNCTION public.admin_codice_titolare(p_squadra uuid, p_nuovo boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    select codice into v_codice from codici_titolare where squadra_id = p_squadra and creato_il > now() - interval '90 days';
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
end $function$;

-- 24) "avvisi ai genitori" spento dal coach vale anche per le assenze
CREATE OR REPLACE FUNCTION public.trg_notifica_assenza()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare g record; v_nome text;
begin
  if new.stato = 'assente' and (tg_op = 'INSERT' or old.stato is distinct from 'assente') then
    begin
      select coalesce(nullif(trim(nome), ''), 'Tuo figlio') into v_nome from profiles where id = new.atleta_id;
      for g in select f.genitore_id from genitori_figli f join profiles p on p.id = f.atleta_id
        where f.atleta_id = new.atleta_id and f.stato = 'approvato'
          and (p.squadra_id is null or public.regola_squadra(p.squadra_id, 'g_avvisi')) loop
        perform crea_notifica(g.genitore_id, 'assenza', 'Assenza segnata',
          'Assenza di ' || v_nome || ' all''allenamento del ' || to_char(new.data, 'DD/MM') || '.',
          '/dashboard', 'assenza:' || new.atleta_id || ':' || new.data);
      end loop;
    exception when others then null; -- mai bloccare il segnare le presenze
    end;
  end if;
  return new;
end $function$;
