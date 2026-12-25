-- ============================================
-- Migrazione 99: convocazioni alle gare, atleti importati, modulo d'iscrizione online (25/12/2026)
-- Le tabelle non si toccano direttamente: tutto passa dalle funzioni. Si può rieseguire.
-- Va eseguita dopo la 98 e prima dell'app.
-- ============================================

-- ---------- convocazioni ----------
create table if not exists public.convocazioni (
  id uuid primary key default gen_random_uuid(),
  squadra_id uuid not null references public.squadre(id) on delete cascade,
  nome text not null,
  data date not null,
  luogo text not null default '',
  nota text not null default '',
  creata_il timestamptz not null default now()
);
create table if not exists public.convocati (
  convocazione_id uuid not null references public.convocazioni(id) on delete cascade,
  atleta_id uuid not null references public.profiles(id) on delete cascade,
  risposta boolean,
  risposta_il timestamptz,
  primary key (convocazione_id, atleta_id)
);
alter table public.convocazioni enable row level security;
alter table public.convocati enable row level security;
revoke all on public.convocazioni, public.convocati from anon, authenticated;

create or replace function public.convoca(p_squadra uuid, p_nome text, p_data date, p_luogo text, p_nota text, p_atleti uuid[])
returns integer language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; a uuid; g uuid; n integer := 0; v_quando text;
begin
  if not coalesce(public.gestisco_squadra(p_squadra), false) then raise exception 'Non puoi convocare questa squadra'; end if;
  if length(trim(coalesce(p_nome, ''))) not between 2 and 80 then raise exception 'Scrivi il nome della gara'; end if;
  if p_data is null or p_data < current_date then raise exception 'La data della gara è già passata'; end if;
  if length(coalesce(p_luogo, '')) > 100 or length(coalesce(p_nota, '')) > 300 then raise exception 'Testo troppo lungo'; end if;
  if (select count(*) from convocazioni where squadra_id = p_squadra and creata_il > now() - interval '1 day') >= 20 then
    raise exception 'Hai già fatto 20 convocazioni oggi: riprova domani';
  end if;
  insert into convocazioni (squadra_id, nome, data, luogo, nota)
    values (p_squadra, trim(p_nome), p_data, trim(coalesce(p_luogo, '')), trim(coalesce(p_nota, ''))) returning id into v_id;
  v_quando := to_char(p_data, 'DD/MM');
  for a in select p.id from profiles p where p.id = any(p_atleti) and p.squadra_id = p_squadra and p.eliminato_il is null and p.role in ('atleta', 'admin') loop
    insert into convocati (convocazione_id, atleta_id) values (v_id, a);
    perform crea_notifica(a, 'gare', 'Sei convocato: ' || trim(p_nome), 'Gara del ' || v_quando || '. Rispondi Sì o No nella pagina Oggi.', '/dashboard', 'conv:' || v_id);
    for g in select genitore_id from genitori_figli where atleta_id = a and stato = 'approvato' loop
      perform crea_notifica(g, 'gare', 'Convocazione: ' || trim(p_nome), 'Gara del ' || v_quando || '. Rispondi Sì o No nella pagina Oggi.', '/dashboard', 'conv:' || v_id || ':' || a);
    end loop;
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Scegli almeno un atleta'; end if;
  return n;
end $$;

create or replace function public.convocazioni_squadra(p_squadra uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'data', c.data, 'luogo', c.luogo, 'nota', c.nota,
    'atleti', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', trim(coalesce(p.nome, '') || ' ' || coalesce(p.cognome, '')), 'risposta', x.risposta) order by p.cognome, p.nome)
      from convocati x join profiles p on p.id = x.atleta_id and p.eliminato_il is null where x.convocazione_id = c.id), '[]'::jsonb)
  ) order by c.data, c.creata_il), '[]'::jsonb)
  from convocazioni c where c.squadra_id = p_squadra and c.data >= current_date - 30 and coalesce(public.gestisco_squadra(p_squadra), false)
$$;

create or replace function public.togli_convocazione(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not coalesce(public.gestisco_squadra((select squadra_id from convocazioni where id = p_id)), false) then raise exception 'Non autorizzato'; end if;
  delete from convocazioni where id = p_id;
end $$;

-- le mie, e quelle dei figli che mi hanno approvato
create or replace function public.mie_convocazioni()
returns table (id uuid, nome text, data date, luogo text, nota text, atleta_id uuid, atleta text, risposta boolean)
language sql stable security definer set search_path to 'public' as $$
  select c.id, c.nome, c.data, c.luogo, c.nota, p.id, p.nome, x.risposta
  from convocati x join convocazioni c on c.id = x.convocazione_id join profiles p on p.id = x.atleta_id and p.eliminato_il is null
  where c.data >= current_date and p.squadra_id = c.squadra_id
    and (x.atleta_id = auth.uid() or exists (select 1 from genitori_figli g where g.genitore_id = auth.uid() and g.atleta_id = x.atleta_id and g.stato = 'approvato'))
  order by c.data
$$;

create or replace function public.rispondi_convocazione(p_id uuid, p_atleta uuid, p_si boolean)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from mie_convocazioni() m where m.id = p_id and m.atleta_id = p_atleta) or p_si is null then
    raise exception 'Convocazione non trovata';
  end if;
  update convocati set risposta = p_si, risposta_il = now() where convocazione_id = p_id and atleta_id = p_atleta;
end $$;

-- ---------- atleti attesi (importati da Excel o accettati dal modulo) ----------
create table if not exists public.atleti_attesi (
  id uuid primary key default gen_random_uuid(),
  squadra_id uuid not null references public.squadre(id) on delete cascade,
  nome text not null,
  cognome text not null default '',
  email text not null,
  creato_il timestamptz not null default now(),
  profilo_id uuid references public.profiles(id) on delete cascade,
  entrato_il timestamptz
);
create unique index if not exists atleti_attesi_email on public.atleti_attesi (squadra_id, email);
alter table public.atleti_attesi enable row level security;
revoke all on public.atleti_attesi from anon, authenticated;

create or replace function public.attesi_importa(p_squadra uuid, p_righe jsonb)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare r record; n integer := 0; k integer;
begin
  if not coalesce(public.gestisco_squadra(p_squadra), false) then raise exception 'Non puoi gestire questa squadra'; end if;
  if jsonb_typeof(p_righe) is distinct from 'array' or jsonb_array_length(p_righe) > 200 then raise exception 'Al massimo 200 persone alla volta'; end if;
  if (select count(*) from atleti_attesi where squadra_id = p_squadra) + jsonb_array_length(p_righe) > 500 then raise exception 'Lista piena: togli prima qualcuno'; end if;
  for r in select * from jsonb_to_recordset(p_righe) as x(nome text, cognome text, email text) loop
    continue when length(trim(coalesce(r.nome, ''))) not between 1 and 60 or length(coalesce(r.cognome, '')) > 60
      or lower(trim(coalesce(r.email, ''))) !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(r.email) > 120;
    insert into atleti_attesi (squadra_id, nome, cognome, email)
      values (p_squadra, trim(r.nome), trim(coalesce(r.cognome, '')), lower(trim(r.email)))
      on conflict (squadra_id, email) do nothing;
    get diagnostics k = row_count;
    n := n + k;
  end loop;
  return n;
end $$;

create or replace function public.attesi_lista(p_squadra uuid)
returns table (id uuid, nome text, cognome text, email text, entrato_il timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select a.id, a.nome, a.cognome, a.email, a.entrato_il from atleti_attesi a
  where a.squadra_id = p_squadra and coalesce(public.gestisco_squadra(p_squadra), false)
  order by a.entrato_il nulls first, a.cognome, a.nome
$$;

create or replace function public.attesi_togli(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not coalesce(public.gestisco_squadra((select squadra_id from atleti_attesi where id = p_id)), false) then raise exception 'Non autorizzato'; end if;
  delete from atleti_attesi where id = p_id;
end $$;

-- chi ha l'email confermata e senza squadra vede che è in lista, e decide lui se entrare
create or replace function public.mi_aspettano()
returns table (id uuid, squadra text, societa text)
language sql stable security definer set search_path to 'public' as $$
  select a.id, s.nome, so.nome
  from auth.users u
  join profiles p on p.id = u.id and p.eliminato_il is null and p.squadra_id is null and p.role in ('atleta', 'admin')
  join atleti_attesi a on a.email = lower(u.email) and a.entrato_il is null
  join squadre s on s.id = a.squadra_id left join societa so on so.id = s.societa_id
  where u.id = auth.uid() and u.email_confirmed_at is not null
  order by a.creato_il desc limit 3
$$;

create or replace function public.entra_da_lista(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_squadra uuid;
begin
  if not exists (select 1 from mi_aspettano() m where m.id = p_id) then raise exception 'Invito non trovato'; end if;
  select squadra_id into v_squadra from atleti_attesi where id = p_id;
  if regola_squadra(v_squadra, 's_iscrizioni') then raise exception 'Questa squadra al momento non accetta nuove iscrizioni'; end if;
  update profiles set squadra_id = v_squadra where id = auth.uid();
  update atleti_attesi set profilo_id = auth.uid(), entrato_il = now() where id = p_id;
end $$;

-- ---------- modulo d'iscrizione online ----------
create table if not exists public.moduli_iscrizione (
  societa_id uuid primary key references public.societa(id) on delete cascade,
  chiave text not null unique,
  attivo boolean not null default true
);
create table if not exists public.iscrizioni (
  id uuid primary key default gen_random_uuid(),
  societa_id uuid not null references public.societa(id) on delete cascade,
  nome text not null,
  cognome text not null,
  data_nascita date not null,
  email text not null,
  telefono text not null default '',
  genitore text not null default '',
  note text not null default '',
  creata_il timestamptz not null default now()
);
alter table public.moduli_iscrizione enable row level security;
alter table public.iscrizioni enable row level security;
revoke all on public.moduli_iscrizione, public.iscrizioni from anon, authenticated;

create or replace function public.gestisco_societa(p_societa uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce(public.is_admin(), false) or exists (select 1 from societa where id = p_societa and capo_id = auth.uid())
$$;

create or replace function public.modulo_stato(p_societa uuid)
returns table (chiave text, attivo boolean) language sql stable security definer set search_path to 'public' as $$
  select m.chiave, m.attivo from moduli_iscrizione m where m.societa_id = p_societa and coalesce(public.gestisco_societa(p_societa), false)
$$;

-- accende e spegne; con p_nuovo il link di prima non vale più
create or replace function public.modulo_imposta(p_societa uuid, p_attivo boolean, p_nuovo boolean default false)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not coalesce(public.gestisco_societa(p_societa), false) then raise exception 'Non autorizzato'; end if;
  insert into moduli_iscrizione (societa_id, chiave, attivo) values (p_societa, replace(gen_random_uuid()::text, '-', ''), p_attivo)
    on conflict (societa_id) do update set attivo = excluded.attivo,
      chiave = case when p_nuovo then excluded.chiave else moduli_iscrizione.chiave end;
end $$;

create or replace function public.modulo_info(p_chiave text)
returns text language sql stable security definer set search_path to 'public' as $$
  select s.nome from moduli_iscrizione m join societa s on s.id = m.societa_id where m.chiave = p_chiave and m.attivo
$$;

create or replace function public.modulo_invia(p_chiave text, p_dati jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_societa uuid; r record; v_capo uuid;
begin
  select societa_id into v_societa from moduli_iscrizione where chiave = p_chiave and attivo;
  if v_societa is null then raise exception 'Questo modulo non è più attivo'; end if;
  select * into r from jsonb_to_record(p_dati) as x(nome text, cognome text, data_nascita date, email text, telefono text, genitore text, note text, consenso boolean);
  if r.consenso is not true then raise exception 'Serve il consenso al trattamento dei dati'; end if;
  if length(trim(coalesce(r.nome, ''))) not between 2 and 60 or length(trim(coalesce(r.cognome, ''))) not between 2 and 60 then raise exception 'Scrivi nome e cognome'; end if;
  if r.data_nascita is null or r.data_nascita > current_date - 1095 or r.data_nascita < current_date - 36500 then raise exception 'Controlla la data di nascita'; end if;
  if lower(trim(coalesce(r.email, ''))) !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or length(r.email) > 120 then raise exception 'Controlla l''email'; end if;
  if length(coalesce(r.telefono, '')) > 30 or length(coalesce(r.genitore, '')) > 100 or length(coalesce(r.note, '')) > 500 then raise exception 'Testo troppo lungo'; end if;
  if r.data_nascita > current_date - interval '18 years' and length(trim(coalesce(r.genitore, ''))) < 3 then raise exception 'Per i minorenni scrivi il nome del genitore'; end if;
  perform 1 from societa where id = v_societa for update;
  if (select count(*) from iscrizioni where societa_id = v_societa and creata_il > now() - interval '1 day') >= 40
    or (select count(*) from iscrizioni where societa_id = v_societa) >= 300 then
    raise exception 'Troppe richieste in questo momento: riprova domani';
  end if;
  -- la stessa persona non si ripete
  if exists (select 1 from iscrizioni where societa_id = v_societa and email = lower(trim(r.email)) and lower(nome) = lower(trim(r.nome))) then return; end if;
  insert into iscrizioni (societa_id, nome, cognome, data_nascita, email, telefono, genitore, note)
    values (v_societa, trim(r.nome), trim(r.cognome), r.data_nascita, lower(trim(r.email)), trim(coalesce(r.telefono, '')), trim(coalesce(r.genitore, '')), trim(coalesce(r.note, '')));
  select capo_id into v_capo from societa where id = v_societa;
  perform crea_notifica(v_capo, 'squadra', 'Nuova richiesta di iscrizione', trim(r.nome) || ' ' || trim(r.cognome) || ' ha compilato il modulo.', '/gestione?societa=' || v_societa || '&scheda=iscrizioni', 'iscr:' || v_societa);
end $$;

create or replace function public.iscrizioni_lista(p_societa uuid)
returns setof public.iscrizioni language sql stable security definer set search_path to 'public' as $$
  select * from iscrizioni where societa_id = p_societa and coalesce(public.gestisco_societa(p_societa), false) order by creata_il desc
$$;

-- accettata: passa nella lista degli attesi del gruppo scelto. In ogni caso i dati del modulo si cancellano
create or replace function public.iscrizione_chiudi(p_id uuid, p_squadra uuid default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare r iscrizioni;
begin
  select * into r from iscrizioni where id = p_id;
  if r.id is null or not coalesce(public.gestisco_societa(r.societa_id), false) then raise exception 'Non autorizzato'; end if;
  if p_squadra is not null then
    if not exists (select 1 from squadre where id = p_squadra and societa_id = r.societa_id) then raise exception 'Gruppo non valido'; end if;
    insert into atleti_attesi (squadra_id, nome, cognome, email) values (p_squadra, r.nome, r.cognome, r.email)
      on conflict (squadra_id, email) do nothing;
  end if;
  delete from iscrizioni where id = p_id;
end $$;

do $$
declare f text;
begin
  foreach f in array array['convoca(uuid,text,date,text,text,uuid[])', 'convocazioni_squadra(uuid)', 'togli_convocazione(uuid)', 'mie_convocazioni()',
    'rispondi_convocazione(uuid,uuid,boolean)', 'attesi_importa(uuid,jsonb)', 'attesi_lista(uuid)', 'attesi_togli(uuid)', 'mi_aspettano()', 'entra_da_lista(uuid)',
    'gestisco_societa(uuid)', 'modulo_stato(uuid)', 'modulo_imposta(uuid,boolean,boolean)', 'iscrizioni_lista(uuid)', 'iscrizione_chiudi(uuid,uuid)',
    'modulo_info(text)', 'modulo_invia(text,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
-- il modulo si compila senza account
grant execute on function public.modulo_info(text), public.modulo_invia(text, jsonb) to anon;
