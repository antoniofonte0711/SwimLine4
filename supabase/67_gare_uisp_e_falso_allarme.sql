-- ============================================
-- SwimLine4 — 67: gare non FIN (UISP) nel calendario della squadra, e niente falso "controllo fermo" — 7 dicembre 2026
-- 1) gare_squadra: le giornate di gara che non arrivano dalla FIN (per ora UISP). Una riga = una squadra in un giorno.
--    La vede solo quella squadra; per ora si scrive dal database (come gestirle si decide con la prima gara UISP).
--    Non passa da eventi_fin: lì le vedrebbero tutte le squadre della regione e partirebbe la ricerca dei programmi FIN.
-- 2) chiama_calendario_fin (migrazione 64): una gara segnata con mesi di anticipo, entrando nei 14 giorni,
--    faceva partire subito "Gare FIN: controllo fermo".
-- Va eseguita PRIMA di pubblicare la versione dell'app che la usa. Si può rieseguire.
-- ============================================

create table if not exists public.gare_squadra (
  id uuid default gen_random_uuid() primary key,
  squadra_id uuid not null references public.squadre(id) on delete cascade,
  data date not null,
  ente text not null default 'UISP' check (length(ente) between 1 and 12),
  nome text not null check (length(nome) between 1 and 200),
  luogo text check (length(luogo) <= 200),
  nota text check (length(nota) <= 300),
  created_at timestamptz not null default now(),
  unique (squadra_id, data, nome)
);
alter table public.gare_squadra enable row level security;
drop policy if exists "gare squadra lettura" on public.gare_squadra;
create policy "gare squadra lettura" on public.gare_squadra for select to authenticated
  using (sono_coach_squadra(squadra_id) or sono_in_squadra(squadra_id));

-- copia notturna: aggiunge la tabella all'elenco di fai_copia (come la migrazione 60)
do $$
declare d text;
begin
  if to_regprocedure('copie.fai_copia()') is null then return; end if;
  select pg_get_functiondef('copie.fai_copia()'::regprocedure) into d;
  if position('''gare_squadra''' in d) = 0 and position('''iscrizioni_fin''' in d) > 0 then
    execute replace(d, '''iscrizioni_fin''', '''iscrizioni_fin'', ''gare_squadra''');
  end if;
end $$;

-- 2) guardiano dei programmi FIN
create or replace function public.chiama_calendario_fin()
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_chiave text; v_oggi date := (now() at time zone 'Europe/Rome')::date; v_serve boolean; v_admin uuid;
  v_tardi record; v_dest uuid; v_chiave_avviso text;
begin
  -- guardiano: indipendente dalla funzione, così avvisa anche quando quella si spegne
  if exists (
    select 1 from partecipazioni_fin p
    where p.partecipa and p.stato is distinct from 'caricata' and p.stato is distinct from 'nessun_atleta'
      -- il silenzio si conta da quando la gara è entrata nei 14 giorni: prima la funzione non la controlla
      and greatest(p.controllato_il, p.deciso_il,
            ((select min(e.data) from eventi_fin e where e.gruppo = p.gruppo) - 14)::timestamp at time zone 'Europe/Rome')
          < now() - interval '6 hours'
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
