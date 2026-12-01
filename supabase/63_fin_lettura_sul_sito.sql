-- ============================================
-- SwimLine4 — 63: i programmi FIN li legge il server del sito, e se qualcosa si rompe lo si sa — 1 dicembre 2026
-- Il 30/11 e l'1/12 la funzione "calendario-fin" si spegneva per troppo calcolo leggendo i PDF,
-- e l'app continuava a dire "in attesa del programma".
-- 1) partecipazioni_fin.stato: si aggiunge "errore".
-- 2) verifica_chiave_interna: il server del sito controlla che a chiedergli un documento sia il sistema.
-- 3) chiama_calendario_fin: se una gara vicina non viene controllata da 6 ore, avvisa l'admin (una volta al giorno).
-- Va eseguita PRIMA di pubblicare sito e funzione. Si può rieseguire.
-- ============================================

alter table public.partecipazioni_fin drop constraint if exists partecipazioni_fin_stato_check;
alter table public.partecipazioni_fin add constraint partecipazioni_fin_stato_check
  check (stato in ('in_attesa_programma', 'caricata', 'nessun_atleta', 'errore'));

-- risponde solo sì o no; la chiave è lunga e casuale (non si indovina a tentativi)
create or replace function public.verifica_chiave_interna(p_chiave text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from segreti where chiave = 'chiave_interna' and valore = p_chiave and length(p_chiave) >= 16)
$$;
revoke all on function public.verifica_chiave_interna(text) from public;
grant execute on function public.verifica_chiave_interna(text) to anon, authenticated;

create or replace function public.chiama_calendario_fin()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_chiave text; v_oggi date := (now() at time zone 'Europe/Rome')::date; v_serve boolean; v_admin uuid;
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
