-- ============================================
-- Migrazione 93: gestionale, gruppo "Segreteria" (scelto da Antonio il 25/12/2026)
-- Atleti, certificati medici, presenze del mese e cose da fare, per le squadre di chi guarda.
-- Il capo della società vede nome, presenze e SCADENZA del certificato: non il file, non i tempi, non "Com'è andata?".
-- Anno, categoria e tesserini restano ai coach. Si può rieseguire. Va eseguita dopo la 92.
-- ============================================

alter table public.atleta_riferimenti add column if not exists certificato_avvisato_il timestamptz;

-- tutto quello che serve alle pagine, squadra per squadra. p_dal: inizio della stagione, per contare le presenze
create or replace function public.gestione_segreteria(p_dal date)
returns jsonb language sql stable security definer set search_path = public as $$
  with mie as (
    select s.id, public.sono_capo_di(s.id) as capo, public.sono_coach_squadra(s.id) as coach,
      public.sono_coach_squadra(s.id) and (coalesce(public.is_admin(), false) or public.regola_squadra(s.id, 'c_squadra')) as schede,
      public.sono_coach_squadra(s.id) and public.puo_scrivere(s.id, 'c_presenze') as presenze
    from squadre s where s.id in (select mie_squadre_gestite())
  ), oggi as (select (now() at time zone 'Europe/Rome')::date as giorno)
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'vede', m.capo or m.schede,
    'schede', m.schede,
    'modifica', m.schede and public.puo_scrivere(m.id, null),
    'presenze', m.presenze,
    'atleti', case when m.capo or m.schede then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'nome', p.nome, 'cognome', p.cognome,
        'certificato', r.certificato_scadenza, 'avvisato_il', r.certificato_avvisato_il,
        'genitori', (select count(*) from genitori_figli g where g.atleta_id = p.id and g.stato = 'approvato' and g.genitore_id <> p.id),
        'presenti', x.presenti, 'assenti', x.assenti, 'giustificati', x.giustificati
      ) || case when m.schede then jsonb_build_object(
        'anno', extract(year from p.data_nascita)::int, 'sesso', p.sesso,
        'categoria', r.categoria, 'id_fin', r.id_fin, 'id_uisp', r.id_uisp) else '{}'::jsonb end
        order by p.cognome, p.nome)
      from profiles p left join atleta_riferimenti r on r.atleta_id = p.id
      cross join lateral (select count(*) filter (where q.stato = 'presente') as presenti, count(*) filter (where q.stato = 'assente') as assenti,
          count(*) filter (where q.stato = 'non_penale') as giustificati
        from presenze q where q.atleta_id = p.id and q.data >= p_dal) x
      where p.squadra_id = m.id and p.role in ('atleta', 'admin') and p.eliminato_il is null), '[]'::jsonb) else '[]'::jsonb end,
    -- ultimi 14 giorni, oggi escluso: giorni con un allenamento pubblicato (o già segnati a metà) in cui manca qualcuno.
    -- Senza allenamento il giorno non si segnala: potrebbe essere festa.
    'scoperti', coalesce((
      select jsonb_agg(jsonb_build_object('data', d.data, 'segnati', d.segnati, 'atleti', d.atleti) order by d.data desc)
      from (select x.quando::date as data,
          count(p.id) as atleti,
          count(p.id) filter (where exists (select 1 from presenze q where q.atleta_id = p.id and q.data = x.quando::date)) as segnati,
          exists (select 1 from allenamenti_squadra a where a.squadra_id = m.id and a.data = x.quando::date and a.pubblicato) as piano
        from oggi, generate_series(oggi.giorno - 14, oggi.giorno - 1, interval '1 day') x(quando)
        join profiles p on p.squadra_id = m.id and p.role in ('atleta', 'admin') and p.eliminato_il is null and p.created_at::date <= x.quando::date
        group by x.quando) d
      where d.segnati < d.atleti and (d.piano or d.segnati > 0)), '[]'::jsonb)
  )), '[]'::jsonb) from mie m
$$;
revoke all on function public.gestione_segreteria(date) from public, anon;
grant execute on function public.gestione_segreteria(date) to authenticated;

-- le presenze di una squadra tra due date (un mese alla volta)
create or replace function public.gestione_presenze(p_squadra uuid, p_da date, p_a date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.gestisco_squadra(p_squadra) then raise exception 'Non puoi gestire questa squadra'; end if;
  if p_da is null or p_a is null or p_a < p_da or p_a - p_da > 62 then raise exception 'Periodo non valido'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('atleta_id', q.atleta_id, 'data', q.data, 'stato', q.stato)), '[]'::jsonb)
    from presenze q join profiles p on p.id = q.atleta_id
    where p.squadra_id = p_squadra and p.role in ('atleta', 'admin') and p.eliminato_il is null and q.data between p_da and p_a);
end $$;
revoke all on function public.gestione_presenze(uuid, date, date) from public, anon;
grant execute on function public.gestione_presenze(uuid, date, date) to authenticated;

-- avviso all'atleta e ai suoi genitori: solo se il certificato manca, è scaduto o scade entro 30 giorni,
-- e non più di una volta ogni 3 giorni. Restituisce quanti atleti sono stati avvisati.
create or replace function public.gestione_avvisa_certificato(p_squadra uuid, p_atleti uuid[])
returns integer language plpgsql security definer set search_path = public as $$
declare a record; n integer := 0; v_oggi date := (now() at time zone 'Europe/Rome')::date; v_cosa text; v_titolo text; v_fine text;
begin
  if not (public.sono_capo_di(p_squadra) or (public.sono_coach_squadra(p_squadra) and (coalesce(public.is_admin(), false) or public.regola_squadra(p_squadra, 'c_squadra')))) then
    raise exception 'Non puoi gestire questa squadra';
  end if;
  for a in select p.id, coalesce(nullif(trim(p.nome), ''), 'tuo figlio') as nome, r.certificato_scadenza as scade
    from profiles p left join atleta_riferimenti r on r.atleta_id = p.id
    where p.id = any(p_atleti) and p.squadra_id = p_squadra and p.role in ('atleta', 'admin') and p.eliminato_il is null
      and (r.certificato_scadenza is null or r.certificato_scadenza <= v_oggi + 30)
      and (r.certificato_avvisato_il is null or r.certificato_avvisato_il < now() - interval '3 days')
  loop
    v_titolo := case when a.scade is null then 'Manca il certificato medico' when a.scade < v_oggi then 'Certificato medico scaduto' else 'Certificato medico in scadenza' end;
    v_cosa := case when a.scade is null then 'non risulta consegnato' when a.scade < v_oggi then 'è scaduto il ' || to_char(a.scade, 'DD/MM/YYYY')
      else 'scade il ' || to_char(a.scade, 'DD/MM/YYYY') end;
    v_fine := case when a.scade is null then '. Portalo al coach.' else '. Porta al coach quello nuovo.' end;
    perform notifica_famiglia(a.id, 'certificato', v_titolo,
      'Il tuo certificato medico ' || v_cosa || v_fine,
      'Il certificato medico di ' || a.nome || ' ' || v_cosa || v_fine,
      '/dashboard', 'certificato:' || a.id);
    insert into atleta_riferimenti (atleta_id, certificato_avvisato_il) values (a.id, now())
    on conflict (atleta_id) do update set certificato_avvisato_il = now();
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.gestione_avvisa_certificato(uuid, uuid[]) from public, anon;
grant execute on function public.gestione_avvisa_certificato(uuid, uuid[]) to authenticated;

-- compilando un mese intero i genitori non devono ricevere un avviso per ogni vecchia assenza: solo ultimi 7 giorni
create or replace function public.trg_notifica_assenza()
returns trigger language plpgsql security definer set search_path = public as $$
declare g record; v_nome text;
begin
  if new.stato = 'assente' and new.data >= (now() at time zone 'Europe/Rome')::date - 7
     and (tg_op = 'INSERT' or old.stato is distinct from 'assente') then
    begin
      select coalesce(nullif(trim(nome), ''), 'Tuo figlio') into v_nome from profiles where id = new.atleta_id;
      for g in select genitore_id from genitori_figli where atleta_id = new.atleta_id and stato = 'approvato' loop
        perform crea_notifica(g.genitore_id, 'assenza', 'Assenza segnata',
          'Assenza di ' || v_nome || ' all''allenamento del ' || to_char(new.data, 'DD/MM') || '.',
          '/dashboard', 'assenza:' || new.atleta_id || ':' || new.data);
      end loop;
    exception when others then null; -- mai bloccare il segnare le presenze
    end;
  end if;
  return new;
end $$;
