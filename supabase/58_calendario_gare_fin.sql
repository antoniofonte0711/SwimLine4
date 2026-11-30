-- ============================================
-- SwimLine4 — 58: le gare FIN arrivano da sole — 30 novembre 2026
-- 1) squadre.regione: la regione della squadra (per vedere le gare della sua regione). Le squadre di oggi sono lombarde.
-- 2) eventi_fin: il calendario FIN (una riga = una gara in una piscina in un giorno), scritto solo dal sistema
--    (funzione "calendario-fin"). regione null = gara nazionale, la vedono tutte le squadre d'Italia.
-- 3) partecipazioni_fin: il coach risponde "partecipiamo" o "no" a una manifestazione (gruppo di righe).
--    Il sistema scrive lo stato: in attesa del programma, caricata, nessun atleta negli iscritti.
-- 4) manifestazioni_fin.gruppo: la gara FIN creata dal sistema sa di quale manifestazione del calendario è.
-- 5) ogni ora il database chiama la funzione "calendario-fin", ma solo se serve (calendario da rileggere,
--    o una gara a cui si partecipa che inizia entro 14 giorni e non è ancora caricata).
-- 6) risultati (migrazione 56): ogni 30 minuti solo il giorno della gara e quello dopo; nei 5 giorni seguenti
--    tre volte al giorno (8, 14, 20). Prima: ogni 30 minuti per 7 giorni.
-- Prima pubblicare la funzione "calendario-fin" con verify_jwt = false. Si può rieseguire.
-- ============================================

-- 1) regione della squadra
alter table public.squadre add column if not exists regione text check (regione is null or regione in (
  'Abruzzo', 'Basilicata', 'Calabria', 'Campania', 'Emilia-Romagna', 'Friuli-Venezia Giulia', 'Lazio', 'Liguria',
  'Lombardia', 'Marche', 'Molise', 'Piemonte', 'Puglia', 'Sardegna', 'Sicilia', 'Toscana', 'Trentino-Alto Adige',
  'Umbria', 'Valle d''Aosta', 'Veneto'));
update public.squadre set regione = 'Lombardia' where regione is null;

-- Il coach (o l'admin) sceglie la regione della squadra
create or replace function public.imposta_regione_squadra(p_squadra uuid, p_regione text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.sono_coach_squadra(p_squadra) then raise exception 'Solo il coach della squadra'; end if;
  update squadre set regione = nullif(trim(p_regione), '') where id = p_squadra;
end $$;
revoke all on function public.imposta_regione_squadra(uuid, text) from public, anon;
grant execute on function public.imposta_regione_squadra(uuid, text) to authenticated;

-- 2) calendario FIN
create table if not exists public.eventi_fin (
  id uuid default gen_random_uuid() primary key,
  fonte text not null unique check (length(fonte) <= 80),          -- "lombardia:126859" (id del Planning FIN)
  regione text,                                                      -- null = nazionale
  gruppo text not null check (length(gruppo) <= 200),                -- stessa manifestazione: "2coppalosangeles|2026-12-05"
  nome text not null check (length(nome) <= 200),
  data date not null,
  turno1 text check (turno1 ~ '^\d{2}:\d{2}$'),
  turno2 text check (turno2 ~ '^\d{2}:\d{2}$'),
  impianto text check (length(impianto) <= 200),
  citta text check (length(citta) <= 80),
  provincia text check (length(provincia) <= 4),
  vasca smallint check (vasca in (25, 50)),
  organizzatore text check (length(organizzatore) <= 200),
  livello text check (livello in ('societa', 'regionale', 'nazionale')),
  documento_url text check (length(documento_url) <= 500),
  dettaglio_letto boolean not null default false,
  aggiornato_il timestamptz not null default now()
);
create index if not exists eventi_fin_data on public.eventi_fin (data);
create index if not exists eventi_fin_gruppo on public.eventi_fin (gruppo);
alter table public.eventi_fin enable row level security;
drop policy if exists "eventi fin lettura" on public.eventi_fin;
create policy "eventi fin lettura" on public.eventi_fin for select to authenticated using (true);
-- nessuna scrittura dall'app: scrive solo il sistema (service_role)

create or replace function public.trg_eventi_fin_aggiornato()
returns trigger language plpgsql set search_path = public as $$
begin new.aggiornato_il := now(); return new; end $$;
drop trigger if exists eventi_fin_aggiornato on public.eventi_fin;
create trigger eventi_fin_aggiornato before update on public.eventi_fin for each row execute function public.trg_eventi_fin_aggiornato();

-- 3) risposte del coach
create table if not exists public.partecipazioni_fin (
  squadra_id uuid not null references public.squadre(id) on delete cascade,
  gruppo text not null check (length(gruppo) <= 200),
  partecipa boolean not null,
  deciso_da uuid references public.profiles(id) on delete set null,
  deciso_il timestamptz not null default now(),
  stato text check (stato in ('in_attesa_programma', 'caricata', 'nessun_atleta')),
  nota text check (length(nota) <= 500),
  programmi_visti text check (length(programmi_visti) <= 4000),
  controllato_il timestamptz,
  primary key (squadra_id, gruppo)
);
alter table public.partecipazioni_fin enable row level security;
drop policy if exists "partecipazioni fin lettura" on public.partecipazioni_fin;
create policy "partecipazioni fin lettura" on public.partecipazioni_fin for select to authenticated
  using (sono_coach_squadra(squadra_id) or sono_in_squadra(squadra_id));
-- si scrive solo con rispondi_gara_fin (lo stato lo scrive il sistema)

create or replace function public.rispondi_gara_fin(p_squadra uuid, p_gruppo text, p_partecipa boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.sono_coach_squadra(p_squadra) then raise exception 'Solo il coach della squadra'; end if;
  if not exists (select 1 from eventi_fin where gruppo = p_gruppo) then raise exception 'Gara non trovata nel calendario'; end if;
  if p_partecipa is null then
    delete from partecipazioni_fin where squadra_id = p_squadra and gruppo = p_gruppo and stato is distinct from 'caricata';
    return;
  end if;
  insert into partecipazioni_fin (squadra_id, gruppo, partecipa, deciso_da)
  values (p_squadra, p_gruppo, p_partecipa, auth.uid())
  on conflict (squadra_id, gruppo) do update
    set partecipa = excluded.partecipa, deciso_da = excluded.deciso_da, deciso_il = now(),
        -- da "no" a "sì" si ricomincia a cercare il programma (se non era già caricata)
        stato = case when partecipazioni_fin.stato = 'caricata' then 'caricata' else null end,
        programmi_visti = case when partecipazioni_fin.stato = 'caricata' then partecipazioni_fin.programmi_visti else null end;
end $$;
revoke all on function public.rispondi_gara_fin(uuid, text, boolean) from public, anon;
grant execute on function public.rispondi_gara_fin(uuid, text, boolean) to authenticated;

-- 4) gara FIN creata dal calendario
alter table public.manifestazioni_fin add column if not exists gruppo text check (length(gruppo) <= 200);

-- A chi va l'avviso "gare caricate" (il coach della squadra; la migrazione del secondo coach la allarga)
create or replace function public.coach_della_squadra(p_squadra uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select coach_id from squadre where id = p_squadra and coach_id is not null
$$;
revoke all on function public.coach_della_squadra(uuid) from public, anon, authenticated;

-- Quando il sistema ha controllato l'ultima volta (lo mostra l'app al coach)
create table if not exists public.controlli_fin (
  chiave text primary key check (length(chiave) <= 40),
  ultimo timestamptz not null default now(),
  esito text check (length(esito) <= 2000)
);
alter table public.controlli_fin enable row level security;
drop policy if exists "controlli fin lettura" on public.controlli_fin;
create policy "controlli fin lettura" on public.controlli_fin for select to authenticated using (true);

-- 5) ogni ora, solo se serve
create or replace function public.chiama_calendario_fin()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_chiave text; v_oggi date := (now() at time zone 'Europe/Rome')::date; v_serve boolean;
begin
  v_serve := not exists (select 1 from controlli_fin where chiave = 'planning' and ultimo > now() - interval '20 hours'
                           and esito not like '%"mancanoDettagli":true%')
    or exists (
      select 1 from partecipazioni_fin p
      where p.partecipa and p.stato is distinct from 'caricata'
        and (p.stato is distinct from 'nessun_atleta' or p.controllato_il is null or p.controllato_il < now() - interval '6 hours')
        and (select min(e.data) from eventi_fin e where e.gruppo = p.gruppo) between v_oggi and v_oggi + 14);
  if not v_serve then return; end if;
  select valore into v_url from segreti where chiave = 'url_funzioni';
  select valore into v_chiave from segreti where chiave = 'chiave_interna';
  if v_url is null or v_chiave is null then return; end if;
  perform net.http_post(url := v_url || '/calendario-fin', body := jsonb_build_object('interno', v_chiave),
    headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 120000);
end $$;
revoke all on function public.chiama_calendario_fin() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'swimline4-calendario-fin';
select cron.schedule('swimline4-calendario-fin', '7 * * * *', 'select public.chiama_calendario_fin()');

-- 6) risultati: spesso solo nei giorni di gara
create or replace function public.chiama_risultati()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_chiave text; v_ora timestamp := now() at time zone 'Europe/Rome'; v_oggi date := v_ora::date;
begin
  if not exists (
    select 1 from gare where piazzamento is null and (
      data_gara between v_oggi - 1 and v_oggi                                             -- giorno di gara e dopo: ogni 30 minuti
      or (data_gara between v_oggi - 7 and v_oggi - 2                                     -- poi tre volte al giorno
          and extract(hour from v_ora) in (8, 14, 20) and extract(minute from v_ora) < 30))
  ) then return; end if;
  select valore into v_url from segreti where chiave = 'url_funzioni';
  select valore into v_chiave from segreti where chiave = 'chiave_interna';
  if v_url is null or v_chiave is null then return; end if;
  perform net.http_post(url := v_url || '/risultati', body := jsonb_build_object('interno', v_chiave),
    headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 60000);
end $$;
revoke all on function public.chiama_risultati() from public, anon, authenticated;
