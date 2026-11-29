-- ============================================
-- SwimLine4 — 57: categoria del giorno e calendario personale del coach — 29 novembre 2026
-- 1) allenamenti_squadra.categorie: le sigle scelte dal coach per quel giorno (di solito una, es. ["C1"]).
-- 2) Calendario personale (Apple o Google): il coach collega una volta sola un indirizzo segreto
--    (/api/calendario?k=CHIAVE) e il telefono rilegge da solo categorie, allenamenti e gare della squadra.
--    La chiave sta solo qui e nel calendario del coach: chi non la conosce non legge nulla. Si può cambiare.
-- Va eseguita PRIMA di pubblicare la versione dell'app che la usa. Si può rieseguire.
-- ============================================

alter table public.allenamenti_squadra add column if not exists categorie jsonb
  check (categorie is null or (jsonb_typeof(categorie) = 'array' and length(categorie::text) <= 500));

create table if not exists public.calendari_personali (
  utente_id uuid not null references public.profiles(id) on delete cascade,
  squadra_id uuid not null references public.squadre(id) on delete cascade,
  chiave text not null unique check (length(chiave) >= 32),
  creato_il timestamptz not null default now(),
  primary key (utente_id, squadra_id)
);
alter table public.calendari_personali enable row level security; -- nessuna regola: dall'app non si legge

-- La chiave del mio calendario per una squadra che gestisco (la crea la prima volta; p_nuova = la cambia)
create or replace function public.mio_calendario(p_squadra uuid, p_nuova boolean default false)
returns text language plpgsql security definer set search_path = public as $$
declare v_chiave text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null or not public.sono_coach_squadra(p_squadra) then raise exception 'Solo il coach della squadra'; end if;
  insert into calendari_personali (utente_id, squadra_id, chiave) values (auth.uid(), p_squadra, v_chiave)
    on conflict (utente_id, squadra_id) do update
      set chiave = case when p_nuova then excluded.chiave else calendari_personali.chiave end;
  select chiave into v_chiave from calendari_personali where utente_id = auth.uid() and squadra_id = p_squadra;
  return v_chiave;
end $$;
revoke all on function public.mio_calendario(uuid, boolean) from public, anon;
grant execute on function public.mio_calendario(uuid, boolean) to authenticated;

-- Quello che il calendario del telefono legge. Vale solo finché chi ha la chiave gestisce ancora la squadra.
-- Delle gare escono nome, giorno e luogo: nessun nome di atleta.
create or replace function public.calendario_squadra(p_chiave text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_squadra uuid; v_nome text; v_oggi date := (now() at time zone 'Europe/Rome')::date;
begin
  select c.squadra_id, s.nome into v_squadra, v_nome
    from calendari_personali c
    join squadre s on s.id = c.squadra_id
    join profiles p on p.id = c.utente_id and p.eliminato_il is null
    where c.chiave = p_chiave and length(p_chiave) >= 32 and (s.coach_id = c.utente_id or p.role = 'admin');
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
revoke all on function public.calendario_squadra(text) from public;
grant execute on function public.calendario_squadra(text) to anon, authenticated;
