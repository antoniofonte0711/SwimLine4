-- VERIFICA 10 — Allenamenti programmati (migrazione 72): prima del momento scelto li vedono solo coach e admin.
-- Si esegue con execute_sql dopo la 72: tutto annullato alla fine (l'errore finale è il risultato).
-- Crea al volo un allenamento programmato tra 30 giorni e uno già scattato, nella prima squadra che ha
-- un coach e un atleta. Risultato atteso: atleta futuro=0 passato=1 modifica=0 orario=no | coach futuro=1 passato=1 orario=sì
do $$
declare
  sq uuid; coach uuid; atleta uuid; r text := ''; x int; y int;
begin
  select s.id, s.coach_id, p.id into sq, coach, atleta
    from squadre s join profiles p on p.squadra_id = s.id and p.role = 'atleta' and p.eliminato_il is null
    where s.coach_id is not null limit 1;
  if sq is null then raise exception 'VERIFICA 10: manca una squadra con coach e atleta'; end if;
  delete from allenamenti_squadra where squadra_id = sq and data in (current_date + 300, current_date + 301);
  insert into allenamenti_squadra (squadra_id, data, righe, pubblicato, visibilita, visibile_dal) values
    (sq, current_date + 300, '[]', true, 'squadra', now() + interval '30 days'),
    (sq, current_date + 301, '[]', true, 'squadra', now() - interval '1 minute');

  execute 'set local role authenticated';

  perform set_config('request.jwt.claims', json_build_object('sub', atleta, 'role', 'authenticated')::text, true);
  select count(*) into x from allenamenti_squadra where squadra_id = sq and data = current_date + 300;
  select count(*) into y from allenamenti_squadra where squadra_id = sq and data = current_date + 301;
  r := 'atleta futuro=' || x || ' passato=' || y;
  update allenamenti_squadra set visibile_dal = null where squadra_id = sq and data = current_date + 300;
  get diagnostics x = row_count; r := r || ' modifica=' || x;
  begin perform public.imposta_orario_squadra(sq, '{"modo":"stesso","ora":"14:30"}'); r := r || ' orario=PERMESSO';
  exception when others then r := r || ' orario=no'; end;

  perform set_config('request.jwt.claims', json_build_object('sub', coach, 'role', 'authenticated')::text, true);
  select count(*) into x from allenamenti_squadra where squadra_id = sq and data = current_date + 300;
  select count(*) into y from allenamenti_squadra where squadra_id = sq and data = current_date + 301;
  r := r || ' | coach futuro=' || x || ' passato=' || y;
  perform public.imposta_orario_squadra(sq, '{"modo":"stesso","ora":"14:30"}'); r := r || ' orario=sì';

  raise exception E'VERIFICA 10 (annullata)\n%', r;
end $$;
