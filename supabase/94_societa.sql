-- ============================================
-- Migrazione 94: gestionale, gruppo "Società" (25/12/2026)
-- Messaggi a squadre, atleti e genitori. Niente contabilità: SwimLine riguarda gli allenamenti (Antonio, 25/12/2026).
-- Si può rieseguire. Va eseguita dopo la 93.
-- ============================================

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
  foreach f in array array['gestione_comunica(uuid[], text, text, text)', 'gestione_comunicazioni()']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
