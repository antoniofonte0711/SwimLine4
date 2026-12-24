-- ============================================
-- SwimLine4 — 88: chi paga online attiva da solo la sua squadra o società; chi non paga entra gratis — 24 dicembre 2026
-- - ogni pagamento di Stripe arriva dalla funzione supabase/functions/pagamenti e diventa una riga di "acquisti"
-- - il coach torna nell'app con il numero del pagamento (cs_...), si registra e al primo accesso attiva l'acquisto:
--   Base = una squadra; Intermedio = una società con lui a capo e fino a 3 squadre
-- - il capo aggiunge le altre squadre da solo e manda ai coach il loro codice titolare (migrazione 62)
-- - un coach può anche iniziare gratis, con una squadra sola (prima serviva sempre il codice titolare)
-- - i pagamenti di prova si registrano ma NON attivano nulla, tranne dove "segreti" contiene acquisti_di_prova = 'si'
-- Va eseguita dopo la 87 e PRIMA di pubblicare l'app. Si può rieseguire.
-- ============================================

create table if not exists public.acquisti (
  sessione text primary key check (sessione ~ '^cs_[A-Za-z0-9_]{10,200}$'),
  tipo text not null check (tipo in ('piano', 'consulenza')),
  piano text check (piano in ('base', 'intermedio')),
  ore smallint check (ore between 1 and 5),
  importo integer not null, -- centesimi
  email text,
  abbonamento text, -- sub_... di Stripe: serve a sapere quando finisce
  persona_id uuid references public.profiles(id) on delete set null,
  squadra_id uuid references public.squadre(id) on delete set null,
  societa_id uuid references public.societa(id) on delete set null,
  attivo boolean not null default true,
  prova boolean not null default false,
  creato_il timestamptz not null default now(),
  usato_il timestamptz,
  check ((tipo = 'piano' and piano is not null and ore is null) or (tipo = 'consulenza' and ore is not null and piano is null))
);
create index if not exists acquisti_persona on public.acquisti (persona_id);
create index if not exists acquisti_squadra on public.acquisti (squadra_id);
create index if not exists acquisti_societa on public.acquisti (societa_id);
create index if not exists acquisti_abbonamento on public.acquisti (abbonamento);
alter table public.acquisti enable row level security;
revoke all on public.acquisti from public, anon, authenticated;
grant select on public.acquisti to authenticated;
drop policy if exists "acquisti lettura" on public.acquisti;
create policy "acquisti lettura" on public.acquisti for select to authenticated
  using (persona_id = (select auth.uid()) or (select public.is_admin()));

create or replace function public.squadre_del_piano(p_piano text)
returns integer language sql immutable set search_path = public as $$
  select case p_piano when 'intermedio' then 3 else 1 end
$$;

-- Avviso a tutti gli admin
create or replace function public.avvisa_admin_acquisto(p_titolo text, p_testo text, p_chiave text)
returns void language plpgsql security definer set search_path = public as $$
declare v_admin uuid;
begin
  for v_admin in select id from profiles where role = 'admin' and eliminato_il is null loop
    perform crea_notifica(v_admin, 'acquisto', p_titolo, p_testo, '/dashboard', p_chiave);
  end loop;
exception when others then null; -- un avviso non partito non ferma mai un pagamento
end $$;
revoke all on function public.avvisa_admin_acquisto(text, text, text) from public, anon, authenticated;

-- ---------- Solo per la funzione "pagamenti" (service_role) ----------
create or replace function public.registra_acquisto(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_persona uuid;
begin
  -- chi ha comprato da dentro l'app: il suo id viaggia nel link (client_reference_id)
  select id into v_persona from profiles where id::text = p->>'persona' and eliminato_il is null;
  insert into acquisti (sessione, tipo, piano, ore, importo, email, abbonamento, persona_id, prova)
  values (p->>'sessione', p->>'tipo', p->>'piano', (p->>'ore')::smallint, (p->>'importo')::integer,
    lower(p->>'email'), p->>'abbonamento', v_persona, coalesce((p->>'prova')::boolean, true))
  on conflict (sessione) do nothing;
  if not found then return; end if; -- Stripe può mandare due volte lo stesso avviso
  perform avvisa_admin_acquisto(
    case when coalesce((p->>'prova')::boolean, true) then 'Acquisto di prova' else 'Nuovo acquisto' end,
    case when p->>'tipo' = 'piano' then 'Piano ' || initcap(p->>'piano')
      else 'Consulenza, ' || (p->>'ore') || case when p->>'ore' = '1' then ' ora' else ' ore' end end
      || ' · ' || round((p->>'importo')::numeric / 100) || ' € · ' || coalesce(p->>'email', 'senza email'),
    'acquisto:' || (p->>'sessione'));
end $$;
revoke all on function public.registra_acquisto(jsonb) from public, anon, authenticated;
grant execute on function public.registra_acquisto(jsonb) to service_role;

-- L'abbonamento è finito (disdetto o mai rinnovato). La squadra resta: i limiti dei piani non sono ancora applicati
create or replace function public.fine_abbonamento(p_abbonamento text)
returns void language plpgsql security definer set search_path = public as $$
declare a record;
begin
  for a in update acquisti set attivo = false where abbonamento = p_abbonamento and attivo returning * loop
    perform avvisa_admin_acquisto('Abbonamento finito', 'Piano ' || initcap(a.piano) || ' · ' || coalesce(a.email, 'senza email'), 'fine:' || a.sessione);
  end loop;
end $$;
revoke all on function public.fine_abbonamento(text) from public, anon, authenticated;
grant execute on function public.fine_abbonamento(text) to service_role;

-- ---------- Tornando da Stripe ----------
-- Il numero del pagamento lo conosce solo chi ha pagato. null = l'avviso di Stripe non è ancora arrivato
create or replace function public.stato_acquisto(p_sessione text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('tipo', tipo, 'piano', piano, 'ore', ore, 'usato', usato_il is not null,
    'email', case when usato_il is null then email end)
  from acquisti where sessione = p_sessione
$$;
revoke all on function public.stato_acquisto(text) from public;
grant execute on function public.stato_acquisto(text) to anon, authenticated;

-- Il nome si controlla prima di creare l'account
create or replace function public.nome_squadra_occupato(p_nome text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from squadre where nome_confronto(nome) = nome_confronto(p_nome))
$$;
revoke all on function public.nome_squadra_occupato(text) from public;
grant execute on function public.nome_squadra_occupato(text) to anon, authenticated;

-- Crea la squadra e ne fa titolare la persona. Solo per le funzioni qui sotto
create or replace function public.crea_squadra_per(p_persona uuid, p_nome text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if length(trim(coalesce(p_nome, ''))) not between 2 and 60 then raise exception 'Scrivi il nome della squadra (da 2 a 60 lettere)'; end if;
  insert into squadre (nome, coach_id) values (trim(p_nome), p_persona) returning id into v_id;
  update profiles set squadra_id = v_id, role = case when role = 'admin' then 'admin' else 'coach' end where id = p_persona;
  delete from coach_squadra where coach_id = p_persona and stato = 'in_attesa';
  return v_id;
end $$;
revoke all on function public.crea_squadra_per(uuid, text) from public, anon, authenticated;

-- Attiva il piano pagato: crea la squadra, oppure mette il piano su quella che il coach ha già
create or replace function public.attiva_acquisto(p_sessione text, p_squadra text default null, p_societa text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare a acquisti; v_ruolo text; v_squadra uuid; v_societa uuid; v_nome text;
begin
  select role into v_ruolo from profiles where id = auth.uid() and eliminato_il is null for update;
  if v_ruolo is null or v_ruolo not in ('coach', 'coach_in_attesa') then raise exception 'I piani si attivano con un account da allenatore'; end if;
  select * into a from acquisti where sessione = p_sessione for update;
  if a.sessione is null then raise exception 'Non trovo ancora questo pagamento: riprova tra un minuto'; end if;
  if a.tipo <> 'piano' then raise exception 'Questo acquisto non è un piano'; end if;
  if a.usato_il is not null then
    if a.persona_id = auth.uid() then return a.squadra_id; end if;
    raise exception 'Questo acquisto è già stato usato da un altro account';
  end if;
  if a.persona_id is not null and a.persona_id <> auth.uid() then raise exception 'Questo acquisto è di un altro account'; end if;
  if not a.attivo then raise exception 'Questo abbonamento è finito'; end if;
  if a.prova and not exists (select 1 from segreti where chiave = 'acquisti_di_prova' and valore = 'si') then
    raise exception 'È un pagamento di prova: non attiva una squadra vera';
  end if;
  if exists (select 1 from coach_squadra where coach_id = auth.uid() and stato = 'approvato') then
    raise exception 'Alleni già in una squadra come secondo coach: esci da quella prima di attivare la tua';
  end if;

  select id, societa_id into v_squadra, v_societa from squadre where coach_id = auth.uid() order by created_at limit 1;
  if v_squadra is null then
    v_squadra := crea_squadra_per(auth.uid(), p_squadra);
  end if;
  if a.piano = 'intermedio' then
    if v_societa is null then
      v_nome := trim(coalesce(p_societa, ''));
      if length(v_nome) not between 2 and 60 then raise exception 'Scrivi il nome della società (da 2 a 60 lettere)'; end if;
      if exists (select 1 from societa where nome_confronto(nome) = nome_confronto(v_nome)) then
        raise exception 'Esiste già una società con questo nome: scegline un altro';
      end if;
      insert into societa (nome, capo_id) values (v_nome, auth.uid()) returning id into v_societa;
      update squadre set societa_id = v_societa where id = v_squadra;
    elsif not exists (select 1 from societa where id = v_societa and capo_id = auth.uid()) then
      raise exception 'La tua squadra è già in una società: il piano lo attiva il capo della società';
    end if;
  else
    v_societa := null;
  end if;
  update acquisti set persona_id = auth.uid(), squadra_id = v_squadra, societa_id = v_societa, usato_il = now() where sessione = a.sessione;
  return v_squadra;
end $$;
revoke all on function public.attiva_acquisto(text, text, text) from public, anon;
grant execute on function public.attiva_acquisto(text, text, text) to authenticated;

-- ---------- Ingresso gratis ----------
create or replace function public.inizia_gratis(p_nome text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_ruolo text;
begin
  select role into v_ruolo from profiles where id = auth.uid() and eliminato_il is null for update;
  if v_ruolo is distinct from 'coach_in_attesa' then raise exception 'Hai già una squadra, oppure il tuo account non è da allenatore'; end if;
  return crea_squadra_per(auth.uid(), p_nome);
end $$;
revoke all on function public.inizia_gratis(text) from public, anon;
grant execute on function public.inizia_gratis(text) to authenticated;

-- ---------- Il capo della società e le sue squadre ----------
-- La società di cui sono capo con un piano pagato e ancora attivo
create or replace function public.mia_societa_pagata()
returns table(id uuid, massimo integer) language sql stable security definer set search_path = public as $$
  select s.id, max(squadre_del_piano(a.piano)) from societa s join acquisti a on a.societa_id = s.id and a.attivo and a.usato_il is not null
  where s.capo_id = auth.uid() group by s.id limit 1
$$;
revoke all on function public.mia_societa_pagata() from public, anon, authenticated;

create or replace function public.mia_societa()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('nome', s.nome, 'massimo', m.massimo, 'squadre', (
    select jsonb_agg(jsonb_build_object('id', q.id, 'nome', q.nome,
      'coach', nullif(trim(coalesce(p.nome, '') || ' ' || coalesce(p.cognome, '')), ''),
      'codice', case when q.coach_id is null then c.codice end) order by q.created_at)
    from squadre q left join profiles p on p.id = q.coach_id
      left join codici_titolare c on c.squadra_id = q.id and c.creato_il > now() - interval '90 days'
    where q.societa_id = s.id))
  from mia_societa_pagata() m join societa s on s.id = m.id
$$;
revoke all on function public.mia_societa() from public, anon;
grant execute on function public.mia_societa() to authenticated;

-- Un codice titolare nuovo per una squadra della mia società rimasta senza coach
create or replace function public.capo_codice_titolare(p_squadra uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_lettere constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- come nella migrazione 62
  v_byte bytea := uuid_send(gen_random_uuid());
  v_codice text := ''; i int;
begin
  if not exists (select 1 from squadre q join mia_societa_pagata() m on m.id = q.societa_id where q.id = p_squadra and q.coach_id is null) then
    raise exception 'Questa squadra non è della tua società, oppure ha già un coach';
  end if;
  foreach i in array array[0, 1, 2, 3, 4, 5, 9, 10] loop
    v_codice := v_codice || substr(v_lettere, get_byte(v_byte, i) % 32 + 1, 1);
  end loop;
  insert into codici_titolare (squadra_id, codice) values (p_squadra, v_codice)
    on conflict (squadra_id) do update set codice = excluded.codice, creato_il = now();
  return v_codice;
end $$;
revoke all on function public.capo_codice_titolare(uuid) from public, anon;
grant execute on function public.capo_codice_titolare(uuid) to authenticated;

create or replace function public.capo_crea_squadra(p_nome text)
returns text language plpgsql security definer set search_path = public as $$
declare v_societa uuid; v_massimo integer; v_id uuid;
begin
  select id, massimo into v_societa, v_massimo from mia_societa_pagata();
  if v_societa is null then raise exception 'Solo il capo di una società con un piano attivo può aggiungere squadre'; end if;
  perform 1 from societa where id = v_societa for update; -- due richieste insieme non superano il limite
  if (select count(*) from squadre where societa_id = v_societa) >= v_massimo then
    raise exception 'Il tuo piano comprende % squadre: le hai già usate tutte', v_massimo;
  end if;
  if length(trim(coalesce(p_nome, ''))) not between 2 and 60 then raise exception 'Scrivi il nome della squadra (da 2 a 60 lettere)'; end if;
  insert into squadre (nome, societa_id) values (trim(p_nome), v_societa) returning id into v_id;
  return capo_codice_titolare(v_id);
end $$;
revoke all on function public.capo_crea_squadra(text) from public, anon;
grant execute on function public.capo_crea_squadra(text) to authenticated;

-- copia notturna: aggiunge la tabella all'elenco di fai_copia (come la migrazione 87)
do $$
declare d text;
begin
  if to_regprocedure('copie.fai_copia()') is null then return; end if;
  select pg_get_functiondef('copie.fai_copia()'::regprocedure) into d;
  if position('''acquisti''' in d) = 0 and position('''gare_commenti''' in d) > 0 then
    execute replace(d, '''gare_commenti''', '''gare_commenti'', ''acquisti''');
  end if;
end $$;
