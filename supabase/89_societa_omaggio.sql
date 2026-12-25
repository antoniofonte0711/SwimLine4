-- ============================================
-- SwimLine4 — 89: piano Avanzato a 0 € l'anno per la società di Antonio (C.S.D.C) — 25 dicembre 2026
-- Ogni anno, dal 1° gennaio 2027, nasce in "acquisti" un pagamento di 0 € per il piano Avanzato
-- (tutto illimitato, anche le squadre). Nessun passaggio da Stripe. Si può rieseguire.
-- Per toglierlo: update societa set omaggio_dal = null.
-- ============================================

alter table public.acquisti drop constraint if exists acquisti_piano_check;
alter table public.acquisti add constraint acquisti_piano_check check (piano in ('base', 'intermedio', 'avanzato'));
alter table public.societa add column if not exists omaggio_dal date; -- l'app non può scriverla: societa non ha policy di scrittura

create or replace function public.squadre_del_piano(p_piano text)
returns integer language sql immutable set search_path = public as $$
  select case p_piano when 'avanzato' then 1000 when 'intermedio' then 3 else 1 end
$$;

-- Il pagamento di 0 € dell'anno in corso, se non c'è già
create or replace function public.rinnova_omaggi(p_oggi date default (now() at time zone 'Europe/Rome')::date)
returns integer language plpgsql security definer set search_path = public as $$
declare v_quanti integer;
begin
  insert into acquisti (sessione, tipo, piano, importo, abbonamento, persona_id, societa_id, prova, creato_il, usato_il)
  select 'cs_omaggio_' || replace(s.id::text, '-', '') || '_' || extract(year from p_oggi)::int,
    'piano', 'avanzato', 0, 'omaggio', s.capo_id, s.id, false, now(), now()
  from societa s where s.omaggio_dal <= p_oggi
  on conflict (sessione) do nothing;
  get diagnostics v_quanti = row_count;
  return v_quanti;
end $$;
revoke all on function public.rinnova_omaggi(date) from public, anon, authenticated;

update public.societa set omaggio_dal = date '2027-01-01' where nome = 'C.S.D.C' and omaggio_dal is null;

-- ogni notte: dal 1° gennaio crea la riga dell'anno (le altre volte non fa niente)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('swimline4-omaggi', '5 1 * * *', 'select public.rinnova_omaggi()');
  end if;
end $$;
