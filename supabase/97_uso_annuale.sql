-- ============================================
-- Migrazione 97: grafico annuale dell'uso dell'app (25/12/2026)
-- I dati di ogni persona si tengono 90 giorni (migrazione 34): qui restano solo i totali di ogni mese,
-- senza nomi. Si può rieseguire. Va eseguita dopo la 96 e prima dell'app.
-- ============================================

create table if not exists public.uso_mensile (
  mese date primary key,
  persone integer not null,
  minuti integer not null,
  aperture integer not null
);
alter table public.uso_mensile enable row level security;
revoke all on public.uso_mensile from anon, authenticated;

-- ricalcola il mese in corso e quello prima (dentro i 90 giorni, quindi completi). Con greatest un mese non può calare
create or replace function public.salva_uso_mensile()
returns void language sql security definer set search_path = public as $$
  insert into uso_mensile (mese, persone, minuti, aperture)
  select date_trunc('month', giorno)::date, count(distinct utente_id)::integer, sum(minuti)::integer, sum(aperture)::integer
  from attivita_giornaliera
  where giorno >= (date_trunc('month', (now() at time zone 'Europe/Rome')::date) - interval '1 month')::date
  group by 1
  on conflict (mese) do update set persone = greatest(uso_mensile.persone, excluded.persone),
    minuti = greatest(uso_mensile.minuti, excluded.minuti), aperture = greatest(uso_mensile.aperture, excluded.aperture)
$$;
revoke all on function public.salva_uso_mensile() from public, anon, authenticated;

-- i mesi più vecchi che sono ancora nei 90 giorni, una volta sola
insert into public.uso_mensile (mese, persone, minuti, aperture)
  select date_trunc('month', giorno)::date, count(distinct utente_id)::integer, sum(minuti)::integer, sum(aperture)::integer
  from public.attivita_giornaliera group by 1
on conflict (mese) do nothing;

-- ultimi 12 mesi, anche quelli vuoti
create or replace function public.admin_uso_annuale()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Solo l''amministratore'; end if;
  perform salva_uso_mensile();
  return (select jsonb_agg(jsonb_build_object('mese', to_char(m, 'YYYY-MM'), 'persone', coalesce(u.persone, 0),
      'minuti', coalesce(u.minuti, 0), 'aperture', coalesce(u.aperture, 0)) order by m)
    from generate_series(date_trunc('month', (now() at time zone 'Europe/Rome')::date) - interval '11 months',
      date_trunc('month', (now() at time zone 'Europe/Rome')::date), interval '1 month') m
    left join uso_mensile u on u.mese = m::date);
end $$;
revoke all on function public.admin_uso_annuale() from public, anon;
grant execute on function public.admin_uso_annuale() to authenticated;

-- ogni notte, anche se nessuno apre il Pannello
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('swimline4-uso', '30 1 * * *', 'select public.salva_uso_mensile()');
  end if;
end $$;
