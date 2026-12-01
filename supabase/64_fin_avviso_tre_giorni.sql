-- ============================================
-- SwimLine4 — 64: gara FIN vicina e niente nell'app: si avvisa — 1 dicembre 2026
-- Se a 3 giorni da una gara a cui la squadra partecipa i programmi non sono entrati, coach e admin ricevono
-- (una volta sola) l'avviso di scrivere al supporto. Copre anche il caso in cui il comunicato FIN ha un titolo
-- diverso dal nome nel calendario: lì la funzione resta "in attesa" senza errori. Si può rieseguire.
-- ============================================

create or replace function public.chiama_calendario_fin()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_chiave text; v_oggi date := (now() at time zone 'Europe/Rome')::date; v_serve boolean; v_admin uuid;
  v_tardi record; v_dest uuid; v_chiave_avviso text;
begin
  -- guardiano: indipendente dalla funzione, così avvisa anche quando quella si spegne
  if exists (
    select 1 from partecipazioni_fin p
    where p.partecipa and p.stato is distinct from 'caricata' and p.stato is distinct from 'nessun_atleta'
      and coalesce(p.controllato_il, p.deciso_il) < now() - interval '6 hours'
      and (select min(e.data) from eventi_fin e where e.gruppo = p.gruppo) between v_oggi and v_oggi + 14)
  then
    for v_admin in select id from profiles where role = 'admin' and eliminato_il is null loop
      if not exists (select 1 from notifiche where destinatario_id = v_admin and chiave = 'gare_fin_fermo'
                       and created_at > now() - interval '24 hours') then
        perform crea_notifica(v_admin, 'gare_fin', 'Gare FIN: controllo fermo',
          'Da più di 6 ore non riesco a controllare i programmi FIN di una gara vicina. Vanno guardati a mano.', '/gare', 'gare_fin_fermo');
      end if;
    end loop;
  end if;

  -- a 3 giorni dalla gara non è entrato niente (FIN in ritardo, o comunicato con un titolo che non riconosco):
  -- avvisa coach e admin, una volta sola per gara
  for v_tardi in
    select p.squadra_id, p.gruppo, min(e.nome) as nome
    from partecipazioni_fin p join eventi_fin e on e.gruppo = p.gruppo
    where p.partecipa and (p.stato is null or p.stato = 'in_attesa_programma')
    group by p.squadra_id, p.gruppo
    having min(e.data) between v_oggi and v_oggi + 3
       and bool_or(e.regione is null or e.livello in ('regionale', 'nazionale')) -- i trofei si mettono a mano
  loop
    v_chiave_avviso := 'gare_fin_ritardo:' || v_tardi.squadra_id || ':' || v_tardi.gruppo;
    for v_dest in
      select coach_della_squadra(v_tardi.squadra_id)
      union select id from profiles where role = 'admin' and eliminato_il is null
    loop
      if not exists (select 1 from notifiche where destinatario_id = v_dest and chiave = v_chiave_avviso) then
        perform crea_notifica(v_dest, 'gare_fin', 'Gare FIN: scrivi al supporto',
          v_tardi.nome || ': la gara è vicina e i programmi non sono ancora nell''app. Se hai fretta controlla manualmente sul sito FIN, ma scrivi al supporto (pulsante in Gare).',
          '/gare', v_chiave_avviso);
      end if;
    end loop;
  end loop;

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
