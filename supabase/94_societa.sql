-- ============================================
-- Migrazione 94: gestionale, gruppo "Società" (25/12/2026)
-- Registro delle quote (solo il capo; nessun incasso online) e messaggi a squadre, atleti e genitori.
-- Si può rieseguire. Va eseguita dopo la 93.
-- ============================================

create table if not exists public.quote (
  id uuid primary key default gen_random_uuid(),
  societa_id uuid not null references public.societa(id) on delete cascade,
  atleta_id uuid not null references public.profiles(id) on delete cascade,
  causale text not null check (length(causale) between 1 and 80),
  importo numeric(8,2) not null check (importo > 0),
  scadenza date not null,
  pagata_il date,
  sollecitata_il timestamptz,
  creata_il timestamptz not null default now()
);
create index if not exists quote_societa on public.quote (societa_id, scadenza);
create index if not exists quote_atleta on public.quote (atleta_id);
create unique index if not exists quote_doppione on public.quote (societa_id, atleta_id, lower(causale), scadenza);
alter table public.quote enable row level security;
revoke all on public.quote from anon, authenticated;
grant select on public.quote to authenticated;
-- si scrive solo con le funzioni qui sotto; l'atleta e i suoi genitori possono leggere le proprie (copia dei dati)
drop policy if exists "atleta e genitori vedono le proprie quote" on public.quote;
create policy "atleta e genitori vedono le proprie quote" on public.quote for select to authenticated
  using (atleta_id = (select auth.uid()) or public.sono_genitore_di(atleta_id));

create or replace function public.sono_capo_societa(p_societa uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from societa where id = p_societa and capo_id = auth.uid())
$$;
revoke all on function public.sono_capo_societa(uuid) from public, anon, authenticated;

create or replace function public.gestione_quote(p_societa uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.sono_capo_societa(p_societa) then raise exception 'Solo il capo della società vede le quote'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'atleta_id', q.atleta_id, 'nome', p.nome, 'cognome', p.cognome,
      'squadra_id', s.id, 'causale', q.causale, 'importo', q.importo, 'scadenza', q.scadenza,
      'pagata_il', q.pagata_il, 'sollecitata_il', q.sollecitata_il)
    order by q.scadenza desc, p.cognome, p.nome), '[]'::jsonb)
    from quote q join profiles p on p.id = q.atleta_id and p.eliminato_il is null
    left join squadre s on s.id = p.squadra_id and s.societa_id = q.societa_id
    where q.societa_id = p_societa);
end $$;

-- la stessa quota a più atleti; chi l'ha già (stessa causale e scadenza) si salta
create or replace function public.quote_crea(p_societa uuid, p_atleti uuid[], p_causale text, p_importo numeric, p_scadenza date)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.sono_capo_societa(p_societa) then raise exception 'Solo il capo della società gestisce le quote'; end if;
  if coalesce(trim(p_causale), '') = '' or length(trim(p_causale)) > 80 then raise exception 'Scrivi per cosa è la quota (massimo 80 lettere)'; end if;
  if p_importo is null or p_importo <= 0 or p_importo > 100000 then raise exception 'Importo non valido'; end if;
  if p_scadenza is null then raise exception 'Scegli la scadenza'; end if;
  insert into quote (societa_id, atleta_id, causale, importo, scadenza)
  select p_societa, p.id, trim(p_causale), p_importo, p_scadenza
  from profiles p join squadre s on s.id = p.squadra_id
  where p.id = any(p_atleti) and s.societa_id = p_societa and p.role in ('atleta', 'admin') and p.eliminato_il is null
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- p_pagata vuota = torna da pagare
create or replace function public.quote_segna(p_ids uuid[], p_pagata date)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update quote set pagata_il = p_pagata where id = any(p_ids) and public.sono_capo_societa(societa_id);
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.quote_importo(p_id uuid, p_importo numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_importo is null or p_importo <= 0 or p_importo > 100000 then raise exception 'Importo non valido'; end if;
  update quote set importo = p_importo where id = p_id and public.sono_capo_societa(societa_id);
  if not found then raise exception 'Quota non trovata'; end if;
end $$;

create or replace function public.quote_elimina(p_ids uuid[])
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from quote where id = any(p_ids) and public.sono_capo_societa(societa_id);
  get diagnostics n = row_count;
  return n;
end $$;

-- promemoria nella campanella ad atleta e genitori: solo quote non pagate, al massimo uno ogni 3 giorni
create or replace function public.quote_sollecita(p_ids uuid[])
returns integer language plpgsql security definer set search_path = public as $$
declare q record; n integer := 0; v_cosa text;
begin
  for q in select x.* from quote x join profiles p on p.id = x.atleta_id and p.eliminato_il is null
    where x.id = any(p_ids) and x.pagata_il is null and public.sono_capo_societa(x.societa_id)
      and (x.sollecitata_il is null or x.sollecitata_il < now() - interval '3 days')
    for update of x
  loop
    v_cosa := q.causale || ': ' || replace(to_char(q.importo, 'FM999990.00'), '.', ',') || ' € con scadenza ' || to_char(q.scadenza, 'DD/MM/YYYY')
      || '. Se hai già pagato, avvisa la società.';
    perform notifica_famiglia(q.atleta_id, 'quota', 'Quota da pagare', v_cosa, v_cosa, '/notifiche', 'quota:' || q.id);
    update quote set sollecitata_il = now() where id = q.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- messaggi ----------
create table if not exists public.comunicazioni (
  id uuid primary key default gen_random_uuid(),
  squadre uuid[] not null,
  a text not null check (a in ('tutti', 'atleti', 'genitori')),
  titolo text not null,
  testo text not null,
  autore_id uuid references public.profiles(id) on delete set null,
  persone integer not null default 0,
  creata_il timestamptz not null default now()
);
create index if not exists comunicazioni_autore on public.comunicazioni (autore_id, creata_il desc);
alter table public.comunicazioni enable row level security;
revoke all on public.comunicazioni from anon, authenticated;

-- ad atleti, genitori o tutti e due, di una o più squadre mie (coach: la sua; capo: quelle della società).
-- Arriva nella campanella e sul telefono, come gli altri avvisi.
create or replace function public.gestione_comunica(p_squadre uuid[], p_a text, p_titolo text, p_testo text)
returns integer language plpgsql security definer set search_path = public as $$
declare v_id uuid := gen_random_uuid(); d uuid; n integer := 0;
begin
  if coalesce(array_length(p_squadre, 1), 0) = 0 then raise exception 'Scegli a chi mandarlo'; end if;
  if exists (select 1 from unnest(p_squadre) s(id) where not coalesce(public.gestisco_squadra(s.id), false)) then
    raise exception 'Non puoi scrivere a questa squadra';
  end if;
  if p_a is null or p_a not in ('tutti', 'atleti', 'genitori') then raise exception 'Scegli a chi mandarlo'; end if;
  if coalesce(trim(p_titolo), '') = '' or length(trim(p_titolo)) > 80 then raise exception 'Scrivi il titolo (massimo 80 lettere)'; end if;
  if coalesce(trim(p_testo), '') = '' or length(trim(p_testo)) > 900 then raise exception 'Scrivi il messaggio (massimo 900 lettere)'; end if;
  if (select count(*) from comunicazioni where autore_id = auth.uid() and creata_il > now() - interval '1 day') >= 20 then
    raise exception 'Hai già mandato 20 messaggi nelle ultime 24 ore: riprova domani';
  end if;
  for d in
    with atleti as (select id from profiles where squadra_id = any(p_squadre) and role in ('atleta', 'admin') and eliminato_il is null),
    genitori as (select g.genitore_id as id from genitori_figli g join atleti a on a.id = g.atleta_id where g.stato = 'approvato'
      union select id from profiles where squadra_id = any(p_squadre) and role = 'genitore' and eliminato_il is null)
    select x.id from (select id from atleti where p_a <> 'genitori' union select id from genitori where p_a <> 'atleti') x
    join profiles p on p.id = x.id and p.eliminato_il is null where x.id <> auth.uid()
  loop
    perform crea_notifica(d, 'avviso', trim(p_titolo), trim(p_testo), '/notifiche', 'com:' || v_id);
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'In queste squadre non c''è ancora nessuno a cui scrivere'; end if;
  insert into comunicazioni (id, squadre, a, titolo, testo, autore_id, persone) values (v_id, p_squadre, p_a, trim(p_titolo), trim(p_testo), auth.uid(), n);
  return n;
end $$;

-- i messaggi mandati a squadre che gestisco (i miei e quelli di chi le gestisce con me)
create or replace function public.gestione_comunicazioni()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'squadre', c.squadre, 'a', c.a, 'titolo', c.titolo, 'testo', c.testo,
      'autore', nullif(trim(coalesce(p.nome, '') || ' ' || coalesce(p.cognome, '')), ''), 'persone', c.persone, 'creata_il', c.creata_il)
    order by c.creata_il desc), '[]'::jsonb)
  from (select * from comunicazioni k where k.autore_id = auth.uid() or k.squadre && array(select public.mie_squadre_gestite())
    order by k.creata_il desc limit 100) c
  left join profiles p on p.id = c.autore_id
$$;

do $$ declare f text; begin
  foreach f in array array['gestione_quote(uuid)', 'quote_crea(uuid, uuid[], text, numeric, date)', 'quote_segna(uuid[], date)',
    'quote_importo(uuid, numeric)', 'quote_elimina(uuid[])', 'quote_sollecita(uuid[])', 'gestione_comunica(uuid[], text, text, text)', 'gestione_comunicazioni()']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
