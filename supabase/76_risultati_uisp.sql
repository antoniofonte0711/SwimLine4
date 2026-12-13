-- ============================================
-- SwimLine4 — 76: i tempi delle gare UISP arrivano da soli — 13 dicembre 2026
-- La funzione "risultati-uisp" li legge da gestionalenuoto.uisp.it nei giorni segnati in gare_squadra.
-- - squadre.societa_uisp: il nome della società come lo scrive il sito UISP (senza anno di nascita, serve
--   per non prendere il tempo di un omonimo). Vuoto = per quella squadra non si cerca niente.
-- - ogni 30 minuti, il giorno della gara e i due dopo
-- - guardiano: il giorno dopo, se non è stato trovato nessun risultato, avvisa l'admin
-- Prima pubblicare la funzione "risultati-uisp" con verify_jwt = false. Si può rieseguire.
-- ============================================

alter table public.squadre add column if not exists societa_uisp text check (length(societa_uisp) <= 100);
update public.squadre set societa_uisp = 'Centro sportivo di Corsico' where nome like 'C.S.D.C%' and societa_uisp is null;

-- la società la decide solo chi amministra la banca dati: dall'app non si cambia
create or replace function public.trg_societa_uisp()
returns trigger language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then
    new.societa_uisp := case when tg_op = 'UPDATE' then old.societa_uisp end;
  end if;
  return new;
end $$;
revoke all on function public.trg_societa_uisp() from public, anon, authenticated;
drop trigger if exists societa_uisp on public.squadre;
create trigger societa_uisp before insert or update on public.squadre for each row execute function public.trg_societa_uisp();

-- tempi di chi è della società ma non ha un account (i piccoli): solo nome, gara e tempo, li vedono i coach.
-- Sono dati di minorenni presi da una pagina pubblica: li scrive solo la funzione, niente si inventa dall'app.
create table if not exists public.tempi_uisp (
  id uuid default gen_random_uuid() primary key,
  squadra_id uuid not null references public.squadre(id) on delete cascade,
  data date not null,
  manifestazione text not null check (length(manifestazione) <= 200),
  atleta text not null check (length(atleta) <= 100),
  distanza integer not null,
  stile text not null check (length(stile) <= 30),
  tempo text not null check (length(tempo) <= 12),
  categoria text check (length(categoria) <= 60),
  posizione integer,
  classificati integer,
  created_at timestamptz not null default now(),
  unique (squadra_id, data, atleta, distanza, stile)
);
alter table public.tempi_uisp enable row level security;
revoke all on public.tempi_uisp from anon, authenticated;
grant select on public.tempi_uisp to authenticated;
drop policy if exists "tempi uisp coach" on public.tempi_uisp;
create policy "tempi uisp coach" on public.tempi_uisp for select to authenticated
  using (sono_coach_squadra(squadra_id));

-- copia notturna: aggiunge la tabella all'elenco di fai_copia (come la migrazione 67)
do $$
declare d text;
begin
  if to_regprocedure('copie.fai_copia()') is null then return; end if;
  select pg_get_functiondef('copie.fai_copia()'::regprocedure) into d;
  if position('''tempi_uisp''' in d) = 0 and position('''gare_squadra''' in d) > 0 then
    execute replace(d, '''gare_squadra''', '''gare_squadra'', ''tempi_uisp''');
  end if;
end $$;

create or replace function public.chiama_risultati_uisp()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_chiave text; v_ora timestamp := now() at time zone 'Europe/Rome'; v_oggi date := v_ora::date; v_admin uuid;
begin
  if extract(hour from v_ora) < 8 then return; end if;

  -- guardiano: indipendente dalla funzione, così avvisa anche se quella si rompe
  if extract(hour from v_ora) >= 10 and exists (
    select 1 from gare_squadra g join squadre s on s.id = g.squadra_id
    where g.ente = 'UISP' and g.data = v_oggi - 1 and s.societa_uisp is not null
      and not exists (select 1 from controlli_fin c where c.chiave = 'uisp:' || g.data and c.esito like '%"trovate":true%'))
  then
    for v_admin in select id from profiles where role = 'admin' and eliminato_il is null loop
      if not exists (select 1 from notifiche where destinatario_id = v_admin and chiave = 'uisp_vuoto:' || (v_oggi - 1)) then
        perform crea_notifica(v_admin, 'gare_fin', 'Gare UISP: nessun tempo trovato',
          'Per la gara UISP di ieri non ho trovato risultati della società sul sito. Vanno guardati a mano.', '/gare', 'uisp_vuoto:' || (v_oggi - 1));
      end if;
    end loop;
  end if;

  if not exists (select 1 from gare_squadra g join squadre s on s.id = g.squadra_id
    where g.ente = 'UISP' and g.data between v_oggi - 2 and v_oggi and s.societa_uisp is not null) then return; end if;
  select valore into v_url from segreti where chiave = 'url_funzioni';
  select valore into v_chiave from segreti where chiave = 'chiave_interna';
  if v_url is null or v_chiave is null then return; end if;
  perform net.http_post(url := v_url || '/risultati-uisp', body := jsonb_build_object('interno', v_chiave),
    headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 120000);
end $$;
revoke all on function public.chiama_risultati_uisp() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'swimline4-risultati-uisp';
select cron.schedule('swimline4-risultati-uisp', '12,42 * * * *', 'select public.chiama_risultati_uisp()');
