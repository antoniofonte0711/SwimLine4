-- ============================================
-- SwimLine4 — 66: ricontrollo anche la mattina della gara, e un guardiano nel database — 4 dicembre 2026
-- 1) chiama_ricontrollo_fin: come prima il giorno prima (dalle 7, ogni 4 ore), in più la mattina della gara
--    (dalle 6 alle 12, ogni 3 ore).
-- 2) guardiano_ricontrollo_fin: non dipende dalla funzione sul server. Se la sera prima (dalle 19) o la mattina
--    della gara (dalle 8) il ricontrollo non risulta fatto, avvisa coach e admin di guardare il sito FIN.
-- Si può rieseguire.
-- ============================================

create or replace function public.chiama_ricontrollo_fin()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_chiave text; v_ora timestamp := now() at time zone 'Europe/Rome';
  v_ore int := extract(hour from now() at time zone 'Europe/Rome');
begin
  if v_ore < 6 then return; end if;
  if not exists (
    select 1 from partecipazioni_fin p join eventi_fin e on e.gruppo = p.gruppo
    where p.partecipa and p.stato = 'caricata'
      and (
        (v_ore >= 7 and e.data = v_ora::date + 1
          and (p.ricontrollato_il is null or p.ricontrollato_il < now() - interval '3 hours 50 minutes'))
        or (v_ore < 12 and e.data = v_ora::date
          and (p.ricontrollato_il is null or p.ricontrollato_il < now() - interval '2 hours 50 minutes'))
      )
  ) then return; end if;
  select valore into v_url from segreti where chiave = 'url_funzioni';
  select valore into v_chiave from segreti where chiave = 'chiave_interna';
  if v_url is null or v_chiave is null then return; end if;
  perform net.http_post(url := v_url || '/calendario-fin', body := jsonb_build_object('interno', v_chiave),
    headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 150000);
end $$;
revoke all on function public.chiama_ricontrollo_fin() from public, anon, authenticated;

-- p_adesso serve solo per provarlo con un'ora diversa
create or replace function public.guardiano_ricontrollo_fin(p_adesso timestamptz default now())
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_ora timestamp := p_adesso at time zone 'Europe/Rome';
  v_oggi date := (p_adesso at time zone 'Europe/Rome')::date;
  v_ore int := extract(hour from p_adesso at time zone 'Europe/Rome');
  v_giorno date; v_limite timestamptz; v_gara record; v_dest uuid; v_chiave text;
begin
  if v_ore between 8 and 11 then      -- mattina della gara: deve esserci un giro di stamattina
    v_giorno := v_oggi;
    v_limite := (v_oggi + time '05:00') at time zone 'Europe/Rome';
  elsif v_ore >= 19 then              -- sera prima: deve esserci un giro nelle ultime 8 ore
    v_giorno := v_oggi + 1;
    v_limite := p_adesso - interval '8 hours';
  else
    return;
  end if;

  for v_gara in
    select p.squadra_id, p.gruppo, min(e.nome) as nome
    from partecipazioni_fin p join eventi_fin e on e.gruppo = p.gruppo and e.data = v_giorno
    where p.partecipa and p.stato = 'caricata'
      and coalesce(greatest(p.ricontrollato_il, p.controllato_il), p.deciso_il) < v_limite
    group by p.squadra_id, p.gruppo
  loop
    v_chiave := 'gare_fin_ricontrollo_fermo:' || v_gara.squadra_id || ':' || v_gara.gruppo || ':' || v_oggi;
    for v_dest in
      select coach_della_squadra(v_gara.squadra_id)
      union select id from profiles where role = 'admin' and eliminato_il is null
    loop
      if v_dest is not null and not exists (select 1 from notifiche where destinatario_id = v_dest and chiave = v_chiave) then
        perform crea_notifica(v_dest, 'gare_fin', 'Gare FIN: controlla gli orari',
          v_gara.nome || ': non sono riuscito a ricontrollare gli orari della gara di '
            || case when v_giorno = v_oggi then 'oggi' else 'domani' end || '. Guardali sul sito FIN.',
          '/gare', v_chiave);
      end if;
    end loop;
  end loop;
end $$;
revoke all on function public.guardiano_ricontrollo_fin(timestamptz) from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'swimline4-guardiano-ricontrollo';
select cron.schedule('swimline4-guardiano-ricontrollo', '43 * * * *', 'select public.guardiano_ricontrollo_fin()');
