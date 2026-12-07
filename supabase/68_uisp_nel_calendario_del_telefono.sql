-- SwimLine4 - Le gare UISP e le FIN "Partecipiamo" anche nel calendario del telefono. Da eseguire DOPO il 67.
-- Cambia solo l'elenco "gare" di calendario_squadra: aggiunge quelle di gare_squadra e del calendario FIN della stessa squadra.

create or replace function public.calendario_squadra(p_chiave text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_squadra uuid; v_nome text; v_oggi date := (now() at time zone 'Europe/Rome')::date;
begin
  select c.squadra_id, s.nome into v_squadra, v_nome
    from calendari_personali c
    join squadre s on s.id = c.squadra_id
    join profiles p on p.id = c.utente_id and p.eliminato_il is null
    where c.chiave = p_chiave and length(p_chiave) >= 32
      and (s.coach_id = c.utente_id or p.role = 'admin'
           or exists (select 1 from coach_squadra v where v.squadra_id = s.id and v.coach_id = c.utente_id and v.stato = 'approvato'));
  if v_squadra is null then return null; end if;
  return jsonb_build_object(
    'squadra', v_nome,
    'allenamenti', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'data', a.data, 'titolo', a.titolo, 'categorie', a.categorie,
        'righe', a.righe, 'pubblicato', a.pubblicato) order by a.data)
      from allenamenti_squadra a where a.squadra_id = v_squadra and a.data between v_oggi - 60 and v_oggi + 365), '[]'::jsonb),
    'gare', coalesce((
      select jsonb_agg(jsonb_build_object('data', x.data_gara, 'nome', x.nome_gara, 'luogo', x.luogo) order by x.data_gara)
      from (
        select g.data_gara, g.nome_gara, max(g.luogo) as luogo
        from gare g join profiles p on p.id = g.atleta_id
        where p.squadra_id = v_squadra and p.role in ('atleta', 'admin') and p.eliminato_il is null
          and g.data_gara between v_oggi - 60 and v_oggi + 365
        group by g.data_gara, g.nome_gara
        union
        -- gare non FIN della squadra (UISP, migrazione 67)
        select u.data, u.nome, u.luogo from gare_squadra u
        where u.squadra_id = v_squadra and u.data between v_oggi - 60 and v_oggi + 365
        union
        -- gare FIN con "Partecipiamo" nei giorni in cui non ci sono ancora gli atleti iscritti
        select e.data, regexp_replace(e.nome, '([\^°])([[:alpha:]])', '\1 \2', 'g'),
          case when count(distinct concat_ws(', ', e.impianto, e.citta)) = 1 then nullif(max(concat_ws(', ', e.impianto, e.citta)), '')
               else 'Sede da confermare: ' || string_agg(distinct coalesce(e.citta, e.impianto), ' / ') end
        from partecipazioni_fin f
          join squadre s on s.id = f.squadra_id
          join eventi_fin e on e.gruppo = f.gruppo and (e.regione is null or e.regione = s.regione)
        where f.squadra_id = v_squadra and f.partecipa and e.data between v_oggi - 60 and v_oggi + 365
          and not exists (select 1 from gare g join profiles p on p.id = g.atleta_id
            where p.squadra_id = v_squadra and p.role in ('atleta', 'admin') and p.eliminato_il is null and g.data_gara = e.data)
        group by e.data, e.nome) x), '[]'::jsonb));
end $$;
