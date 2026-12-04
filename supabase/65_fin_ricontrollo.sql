-- ============================================
-- SwimLine4 — 65: il giorno prima di ogni giornata di gara si ricontrollano i programmi FIN — 4 dicembre 2026
-- 1) partecipazioni_fin.ricontrollato_il: quando è stato riletto il programma l'ultima volta.
-- 2) chiama_ricontrollo_fin: il giorno prima, dalle 7 alle 23, chiama la funzione "calendario-fin" (che rilegge
--    ogni 4 ore e, se qualcosa è cambiato, aggiorna le gare e avvisa il coach).
-- Va eseguita PRIMA di pubblicare la funzione. Si può rieseguire.
-- ============================================

alter table public.partecipazioni_fin add column if not exists ricontrollato_il timestamptz;
alter table public.partecipazioni_fin add column if not exists ricontrollo_avviso text; -- l'ultimo avviso, per non ripeterlo

create or replace function public.chiama_ricontrollo_fin()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_chiave text; v_ora timestamp := now() at time zone 'Europe/Rome';
begin
  if extract(hour from v_ora) not between 7 and 23 then return; end if;
  if not exists (
    select 1 from partecipazioni_fin p
    where p.partecipa and p.stato = 'caricata'
      and (p.ricontrollato_il is null or p.ricontrollato_il < now() - interval '4 hours')
      and exists (select 1 from eventi_fin e where e.gruppo = p.gruppo and e.data = v_ora::date + 1)
  ) then return; end if;
  select valore into v_url from segreti where chiave = 'url_funzioni';
  select valore into v_chiave from segreti where chiave = 'chiave_interna';
  if v_url is null or v_chiave is null then return; end if;
  perform net.http_post(url := v_url || '/calendario-fin', body := jsonb_build_object('interno', v_chiave),
    headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 150000);
end $$;
revoke all on function public.chiama_ricontrollo_fin() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'swimline4-ricontrollo-fin';
select cron.schedule('swimline4-ricontrollo-fin', '23 * * * *', 'select public.chiama_ricontrollo_fin()');
