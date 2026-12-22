-- ============================================
-- SwimLine4 — 85: avviso sul telefono quando esce l'allenamento — 22 dicembre 2026
-- Ogni 5 minuti si guarda quali allenamenti gli atleti possono vedere adesso e non sono ancora stati avvisati:
-- vale sia per quelli pubblicati subito sia per quelli programmati (visibile_dal, migrazione 72).
--  • un avviso solo per allenamento: correggerlo o ripubblicarlo non fa risuonare i telefoni;
--  • più allenamenti usciti insieme (es. copiati su due settimane) = un avviso solo;
--  • dalle 22 alle 7 (ora italiana) non parte niente: arriva alle 7;
--  • niente per i giorni passati, per la sola categoria senza lavori, per bozze e "solo coach";
--  • solo agli atleti della squadra (e all'admin che nuota), non ai genitori;
--  • si spegne dal Pannello (Notifiche › Allenamento nuovo) o togliendo agli atleti la vista dell'allenamento.
-- Va eseguita PRIMA di pubblicare la funzione "notifiche" aggiornata. Si può rieseguire.
-- ============================================

do $$ begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'allenamenti_squadra' and column_name = 'avvisato_il') then
    alter table public.allenamenti_squadra add column avvisato_il timestamptz;
    -- quelli che gli atleti vedono già contano come avvisati: accendendo la funzione non parte una raffica
    update public.allenamenti_squadra set avvisato_il = now()
      where pubblicato and visibilita = 'squadra' and (visibile_dal is null or visibile_dal <= now());
  end if;
end $$;

-- come la 34, più il tipo 'allenamento'
create or replace function public.notifica_attiva(p_tipo text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (valore ->> case
      when p_tipo = 'record' then 'record'
      when p_tipo like 'gara\_%' then 'gare'
      when p_tipo in ('richiesta_genitore', 'risposta_genitore') then 'genitori'
      when p_tipo = 'incoraggiamento' then 'incoraggiamenti'
      when p_tipo = 'assenza' then 'assenza'
      when p_tipo in ('domanda_squadra', 'squadra') then 'squadra'
      when p_tipo = 'tempi' then 'tempi'
      when p_tipo like 'fuori\_piano%' then 'fuori_piano'
      when p_tipo = 'segnalazione' then 'segnalazioni'
      when p_tipo = 'email' then 'email'
      when p_tipo = 'allenamento' then 'allenamento'
      else '__nessuna' end)::boolean
    from impostazioni_app where chiave = 'notifiche'), true)
$$;

-- 'martedì 22 dicembre'
create or replace function public.giorno_in_parole(p_data date)
returns text language sql immutable set search_path = public as $$
  select (array['lunedì','martedì','mercoledì','giovedì','venerdì','sabato','domenica'])[extract(isodow from p_data)::int]
    || ' ' || extract(day from p_data)::int || ' '
    || (array['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'])[extract(month from p_data)::int]
$$;

-- p_adesso serve solo alle prove. Restituisce quante squadre ha avvisato.
create or replace function public.avvisa_allenamenti(p_adesso timestamptz default now())
returns integer language plpgsql security definer set search_path = public as $$
declare
  s record; a record; n integer := 0;
  v_oggi date := (p_adesso at time zone 'Europe/Rome')::date;
  v_ora integer := extract(hour from p_adesso at time zone 'Europe/Rome');
  v_titolo text; v_testo text; v_metri numeric;
begin
  if v_ora < 7 or v_ora >= 22 then return 0; end if;
  for s in
    with usciti as (
      update allenamenti_squadra set avvisato_il = p_adesso
      where avvisato_il is null and pubblicato and visibilita = 'squadra' and data >= v_oggi
        and (visibile_dal is null or visibile_dal <= p_adesso)
        and jsonb_typeof(righe) = 'array' and jsonb_array_length(righe) > 0
      returning squadra_id, data, righe
    )
    select squadra_id, count(*) as quanti, min(data) as primo, max(data) as ultimo, (array_agg(righe order by data))[1] as righe
    from usciti group by squadra_id
  loop
    continue when not regola_squadra(s.squadra_id, 'a_allenamento');
    if s.quanti = 1 then
      v_titolo := case s.primo when v_oggi then 'È uscito l''allenamento di oggi'
                               when v_oggi + 1 then 'È uscito l''allenamento di domani'
                               else 'È uscito l''allenamento di ' || giorno_in_parole(s.primo) end;
      -- "ripetizioni" è già il totale di tutti i giri; un valore scritto male non deve fermare gli avvisi
      select coalesce(sum(case when r->>'distanza' ~ '^\d{1,5}$' and r->>'ripetizioni' ~ '^\d{1,4}$'
                          then (r->>'distanza')::numeric * (r->>'ripetizioni')::numeric end), 0)
        into v_metri from jsonb_array_elements(s.righe) r;
      v_testo := case when v_metri > 0 then replace(to_char(v_metri / 1000, 'FM990.0'), '.', ',') || ' km. ' else '' end || 'Tocca per vederlo.';
    else
      v_titolo := 'Sono usciti ' || s.quanti || ' allenamenti';
      v_testo := 'Da ' || giorno_in_parole(s.primo) || ' a ' || giorno_in_parole(s.ultimo) || '.';
    end if;
    for a in select id from profiles where squadra_id = s.squadra_id and role in ('atleta', 'admin') and eliminato_il is null loop
      perform crea_notifica(a.id, 'allenamento', v_titolo, v_testo, '/dashboard', null);
    end loop;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.avvisa_allenamenti(timestamptz) from public, anon, authenticated;
revoke all on function public.giorno_in_parole(date) from public, anon, authenticated;

select cron.schedule('swimline4-avviso-allenamento', '*/5 * * * *', 'select public.avvisa_allenamenti()');
