-- ============================================
-- Migrazione 100: sicurezza per il lancio, dopo le prove di attacco del 25/12/2026
-- Trovati e corretti sulla copia locale con persone finte (strumenti/verifiche/copia-locale/attacchi-stato-finale.mjs).
-- Si può rieseguire. Va eseguita dopo la 99 e PRIMA di pubblicare l'app e la funzione "call".
-- ============================================

-- 1) Il secondo coach spostato o tolto dall'admin ("Sposta" / "Togli" nel Pannello) restava coach approvato della
--    squadra di prima: continuava a leggere e cambiare tempi, certificati medici e "Com'è andata?" dei ragazzi.
create or replace function public.trg_vice_esce()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.squadra_id is distinct from old.squadra_id and new.role <> 'admin' then
    delete from coach_squadra where coach_id = new.id and stato = 'approvato' and squadra_id is distinct from new.squadra_id;
    delete from calendari_personali k where k.utente_id = new.id and k.squadra_id is distinct from new.squadra_id
      and not exists (select 1 from squadre s where s.id = k.squadra_id and s.coach_id = new.id);
  end if;
  return null;
end $$;
revoke all on function public.trg_vice_esce() from public, anon, authenticated;
drop trigger if exists vice_esce on public.profiles;
create trigger vice_esce after update of squadra_id on public.profiles
  for each row execute function public.trg_vice_esce();
-- chi è già rimasto indietro (prima guardare quanti sono: select * con la stessa condizione)
delete from public.coach_squadra c using public.profiles p
  where p.id = c.coach_id and c.stato = 'approvato' and p.role <> 'admin' and p.squadra_id is distinct from c.squadra_id;

-- 2) Il titolare tolto senza un sostituto restava "dentro" la squadra (vedeva piano, nomi e gare dei ragazzi)
create or replace function public.trg_titolare_cambiato()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.coach_id is not null and new.coach_id is distinct from old.coach_id then
    update profiles set squadra_id = null where id = old.coach_id and role = 'coach' and squadra_id = new.id
      and not exists (select 1 from coach_squadra c where c.coach_id = old.coach_id and c.squadra_id = new.id and c.stato = 'approvato');
  end if;
  return null;
end $$;

-- 3) Avvisi ai genitori spenti: la 93 ha riscritto questa funzione perdendo il controllo aggiunto dalla 75
create or replace function public.trg_notifica_assenza()
returns trigger language plpgsql security definer set search_path = public as $$
declare g record; v_nome text;
begin
  if new.stato = 'assente' and new.data >= (now() at time zone 'Europe/Rome')::date - 7
     and (tg_op = 'INSERT' or old.stato is distinct from 'assente') then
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
end $$;

-- 4) Le società (nome, id del capo, piano, omaggio) si leggevano anche senza accesso: ora solo chi ne fa parte.
--    La regola su squadre vale anche dentro questa: si vedono solo le società delle squadre che già si vedono.
drop policy if exists "tutti vedono le societa" on public.societa;
drop policy if exists "vede la societa chi ne fa parte" on public.societa;
create policy "vede la societa chi ne fa parte" on public.societa for select to authenticated
  using ((select public.is_admin()) or capo_id = (select auth.uid())
         or exists (select 1 from public.squadre s where s.societa_id = societa.id));
revoke select on public.societa from anon;

-- 5) Dato l'id, chiunque con un account leggeva il nome di una squadra nascosta. L'app non la chiama
revoke execute on function public.nome_gruppo(uuid) from public, anon, authenticated;

-- 6) Privacy: chi si registra sotto i 14 anni saltando la casella del genitore risultava lo stesso "accettato",
--    e una versione del futuro valeva per tutte le informative che verranno
create or replace function public.trg_privacy_in_registrazione()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into privacy_accettazioni (persona_id, versione, da_genitore)
  select new.id, u.raw_user_meta_data ->> 'privacy_versione', coalesce(u.raw_user_meta_data ->> 'consenso_genitore', '') = 'true'
  from auth.users u where u.id = new.id and u.raw_user_meta_data ->> 'privacy_versione' is not null
    and (u.raw_user_meta_data ->> 'privacy_versione')::date <= oggi_roma() + 1
    and (new.role <> 'atleta' or sotto_14(new.id) is not true or coalesce(u.raw_user_meta_data ->> 'consenso_genitore', '') = 'true')
  on conflict do nothing;
  return new;
exception when others then
  return new; -- mai bloccare una registrazione: al primo accesso l'app lo richiede
end $$;
do $$
declare d text := pg_get_functiondef('public.accetta_privacy(text,boolean)'::regprocedure);
begin
  if position('oggi_roma() + 1' in d) = 0 then
    execute replace(d, '  if forse_admin_al_suo_posto()', '  if p_versione::date > oggi_roma() + 1 then raise exception ''Versione non valida''; end if;' || chr(10) || '  if forse_admin_al_suo_posto()');
  end if;
end $$;

-- 7) L'elenco dei compagni: senza questa opzione un filtro fatto apposta può leggere righe di altre squadre
alter view public.compagni_squadra set (security_barrier = true);

-- 8) Il genitore che ha chiuso l'account vedeva ancora le convocazioni del figlio (finché dura il suo accesso, al massimo un'ora)
create or replace function public.mie_convocazioni()
returns table(id uuid, nome text, data date, luogo text, nota text, atleta_id uuid, atleta text, risposta boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.nome, c.data, c.luogo, c.nota, p.id, p.nome, x.risposta
  from convocati x join convocazioni c on c.id = x.convocazione_id join profiles p on p.id = x.atleta_id and p.eliminato_il is null
  where c.data >= current_date and p.squadra_id = c.squadra_id
    and (x.atleta_id = auth.uid() or sono_genitore_di(x.atleta_id))
  order by c.data
$$;

-- 9) Certificati medici: la cartella è l'id dell'atleta scritto normale e senza sottocartelle. Altrimenti "pulizia"
--    (cancellazione definitiva dell'account) non trova il file e il documento resta per sempre
drop policy if exists "coach gestisce i documenti degli atleti" on storage.objects;
create policy "coach gestisce i documenti degli atleti" on storage.objects for all
  using (bucket_id = 'documenti-atleti' and public.sono_coach_di(((storage.foldername(name))[1])::uuid))
  with check (bucket_id = 'documenti-atleti' and name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[^/]+$'
    and public.sono_coach_di(((storage.foldername(name))[1])::uuid));

-- 10) Prudenza: oggi is_admin() non risponde mai "null", ma se un domani lo facesse queste funzioni si aprirebbero a tutti
do $$
declare f regprocedure; d text; n text;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proname in
    ('admin_avviso', 'admin_crea_squadra', 'admin_rinomina_squadra', 'admin_statistiche',
     'imposta_funzione_squadra', 'imposta_giorni_squadra', 'coach_imposta_interruttore') loop
    d := pg_get_functiondef(f);
    n := replace(d, 'if not is_admin() then', 'if not coalesce(is_admin(), false) then');
    n := replace(n, 'if not (is_admin() or sono_coach_squadra(p_squadra)) then', 'if not coalesce(is_admin() or sono_coach_squadra(p_squadra), false) then');
    if n <> d then execute n; end if;
  end loop;
end $$;

-- 11) Data di nascita "infinity" o assurda in registrazione: accettata dal coach, l'atleta rompeva la Segreteria e i compagni
--     di tutta la squadra. "not valid": non controlla le righe già scritte, solo quelle nuove o cambiate
alter table public.profiles drop constraint if exists data_nascita_vera;
alter table public.profiles add constraint data_nascita_vera check (data_nascita between date '1900-01-01' and date '2100-01-01') not valid;

-- 12) Chi è in lista d'attesa (importato da Excel o dal modulo) non entra più da solo: parte la richiesta e il coach
--     approva, come con il codice. Prima bastava registrarsi con quell'email, anche con un altro nome
create or replace function public.mi_aspettano()
returns table (id uuid, squadra text, societa text)
language sql stable security definer set search_path = public as $$
  select a.id, s.nome, so.nome
  from auth.users u
  join profiles p on p.id = u.id and p.eliminato_il is null and p.squadra_id is null and p.role in ('atleta', 'admin')
  join atleti_attesi a on a.email = lower(u.email) and a.entrato_il is null and a.profilo_id is null
  join squadre s on s.id = a.squadra_id left join societa so on so.id = s.societa_id
  where u.id = auth.uid() and u.email_confirmed_at is not null
  order by a.creato_il desc limit 3
$$;
create or replace function public.entra_da_lista(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_squadra uuid;
begin
  if not exists (select 1 from mi_aspettano() m where m.id = p_id) then raise exception 'Invito non trovato'; end if;
  update atleti_attesi set profilo_id = auth.uid() where id = p_id and profilo_id is null returning squadra_id into v_squadra;
  if v_squadra is null then raise exception 'Invito non trovato'; end if;
  perform invia_richiesta_codice(auth.uid(), v_squadra);
end $$;
-- quando il coach accetta, nella lista risulta entrato
create or replace function public.trg_atteso_entrato()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update atleti_attesi set entrato_il = now() where profilo_id = new.persona_id and squadra_id = new.squadra_id and entrato_il is null;
  return null;
end $$;
revoke all on function public.trg_atteso_entrato() from public, anon, authenticated;
drop trigger if exists atteso_entrato on public.richieste_squadra;
create trigger atteso_entrato after update of stato on public.richieste_squadra
  for each row when (new.stato = 'accettata' and old.stato is distinct from 'accettata') execute function public.trg_atteso_entrato();

-- 13) Il capo che ha chiuso l'account perde subito i poteri, e il suo modulo pubblico smette di raccogliere dati
create or replace function public.gestisco_societa(p_societa uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.is_admin(), false) or exists (select 1 from societa where id = p_societa and capo_id = auth.uid() and not public.account_eliminato(auth.uid()))
$$;
create or replace function public.sono_capo_di(p_squadra uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from squadre s join societa so on so.id = s.societa_id
    where s.id = p_squadra and so.capo_id = auth.uid() and not public.account_eliminato(auth.uid()))
$$;
create or replace function public.mie_squadre_gestite()
returns setof uuid language sql stable security definer set search_path = public as $$
  select s.id from squadre s left join societa so on so.id = s.societa_id
  where not public.account_eliminato(auth.uid()) and (s.coach_id = auth.uid() or so.capo_id = auth.uid()
     or exists (select 1 from coach_squadra c where c.squadra_id = s.id and c.coach_id = auth.uid() and c.stato = 'approvato'))
$$;
create or replace function public.modulo_info(p_chiave text)
returns text language sql stable security definer set search_path = public as $$
  select s.nome from moduli_iscrizione m join societa s on s.id = m.societa_id
  where m.chiave = p_chiave and m.attivo and not coalesce(public.account_eliminato(s.capo_id), false)
$$;

-- 14) Ritocchi dentro funzioni che per il resto non cambiano. Se il testo atteso non c'è, si ferma tutto: meglio
--     un errore che una correzione saltata senza accorgersene
do $$
declare
  c record; d text;
begin
  for c in select * from (values
    -- il modulo: se il capo ha chiuso l'account non raccoglie dati; niente link e caratteri invisibili nei nomi
    ('public.modulo_invia(text,jsonb)', 'if v_societa is null then', 'if v_societa is null or modulo_info(p_chiave) is null then'),
    ('public.modulo_invia(text,jsonb)', 'if r.consenso is not true then',
     'r.nome := pulisci_nome(r.nome); r.cognome := pulisci_nome(r.cognome);' || chr(10)
       || '  if r.nome || r.cognome ~* ''(://|www\.)'' then raise exception ''Scrivi nome e cognome''; end if;' || chr(10) || '  if r.consenso is not true then'),
    -- assistenza: una segnalazione rimasta senza autore non è di tutti
    ('public.assistenza_scrivi(uuid,text,boolean)', 'if not found or not (v_admin or v.autore_id = auth.uid()) then', 'if not found or not coalesce(v_admin or v.autore_id = auth.uid(), false) then'),
    -- il capo non si approva coach da solo; se lo approva lui, il primo coach lo viene a sapere
    ('public.rispondi_coach_squadra(uuid,uuid,boolean)', 'select nome into v_nome from squadre where id = p_squadra;',
     'if p_accetta and p_coach = auth.uid() and not coalesce(public.is_admin(), false) then raise exception ''Non puoi approvare te stesso: deve farlo il primo coach''; end if;' || chr(10)
       || '  select nome into v_nome from squadre where id = p_squadra;' || chr(10)
       || '  if p_accetta then' || chr(10)
       || '    perform crea_notifica(s.coach_id, ''coach_squadra'', ''Un nuovo coach nella tua squadra'', (select trim(coalesce(nome, '''') || '' '' || coalesce(cognome, '''')) from profiles where id = p_coach)' || chr(10)
       || '      || '' è stato approvato come coach di '' || s.nome || ''. Se non va bene, toglilo dalle Impostazioni.'', ''/impostazioni'', ''coach_nuovo:'' || p_coach)' || chr(10)
       || '      from squadre s where s.id = p_squadra and s.coach_id is distinct from auth.uid();' || chr(10) || '  end if;')
  ) x(f, prima, dopo) loop
    d := replace(pg_get_functiondef(c.f::regprocedure), chr(13), '');
    if position(c.dopo in d) > 0 then continue; end if;
    if position(c.prima in d) = 0 then raise exception 'Migrazione 100: % è diversa da come me l''aspettavo', c.f; end if;
    execute replace(d, c.prima, c.dopo);
  end loop;
end $$;

-- 15) I codici si leggono solo se sono lunghi come un codice (un testo di 4 MB teneva occupata la banca dati)
create or replace function public.codice_pulito(p_codice text)
returns text language sql immutable set search_path = public as $$
  select upper(regexp_replace(left(coalesce(p_codice, ''), 60), '[^A-Za-z0-9]', '', 'g'))
$$;

-- 16) Copia notturna: mancavano i secondi coach e le tabelle nate dopo la 88 (codici e chiavi restano fuori apposta)
do $$
declare d text; t text;
begin
  if to_regprocedure('copie.fai_copia()') is null then return; end if;
  d := pg_get_functiondef('copie.fai_copia()'::regprocedure);
  foreach t in array array['coach_squadra', 'convocazioni', 'convocati', 'atleti_attesi', 'iscrizioni', 'comunicazioni', 'partecipazioni_fin', 'modelli_email'] loop
    if position('''' || t || '''' in d) = 0 then d := replace(d, '''gare_commenti''', '''gare_commenti'', ''' || t || ''''); end if;
  end loop;
  if position('''coach_squadra''' in d) = 0 then raise exception 'Migrazione 100: elenco della copia notturna non trovato'; end if;
  execute d;
end $$;

-- 17) Prenotazione delle call: la usa solo la funzione "call". Al massimo 6 richieste l'ora dallo stesso indirizzo
--     (se ne tiene solo l'impronta, per un giorno) e un solo invio alla volta per lo stesso orario
create table if not exists public.limiti_call (chiave text not null, il timestamptz not null default now());
create index if not exists limiti_call_chiave on public.limiti_call (chiave, il);
alter table public.limiti_call enable row level security;
revoke all on public.limiti_call from public, anon, authenticated;
create or replace function public.posso_prenotare_call(p_chi text, p_orari text[])
returns boolean language plpgsql security definer set search_path = public as $$
declare v_chi text := 'chi:' || md5(coalesce(p_chi, '')); v_orari text[];
begin
  select array_agg('ora:' || left(x, 20)) into v_orari from unnest(p_orari) x;
  perform pg_advisory_xact_lock(hashtext('limiti_call'));
  delete from limiti_call where il < now() - interval '1 day';
  if (select count(*) from limiti_call where chiave = v_chi and il > now() - interval '1 hour') >= 6
    or exists (select 1 from limiti_call where chiave = any(v_orari) and il > now() - interval '20 seconds') then return false; end if;
  insert into limiti_call (chiave) select v_chi union all select unnest(v_orari);
  return true;
end $$;
revoke all on function public.posso_prenotare_call(text, text[]) from public, anon, authenticated;
grant execute on function public.posso_prenotare_call(text, text[]) to service_role;
