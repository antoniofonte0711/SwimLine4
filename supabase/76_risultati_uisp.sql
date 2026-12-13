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
