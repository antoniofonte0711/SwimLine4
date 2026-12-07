-- ============================================
-- SwimLine4 — 70: i dati di un atleta li cancella solo il primo coach (o l'admin) — 7 dicembre 2026
-- Il secondo coach può ancora toglierlo dalla squadra (togli_da_squadra), ma i dati restano.
-- Per il resto è come la 69. Si può rieseguire.
-- ============================================

create or replace function public.togli_e_cancella_attivita(p_persona uuid, p_squadra uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_squadra uuid; v_ruolo text;
begin
  if p_squadra is null or not (coalesce(public.is_admin(), false)
      or exists (select 1 from squadre where id = p_squadra and coach_id = auth.uid())) then
    raise exception 'I dati di un atleta li può cancellare solo il primo coach della squadra';
  end if;
  select squadra_id, role into v_squadra, v_ruolo from profiles where id = p_persona for update;
  if v_squadra is distinct from p_squadra then
    raise exception 'Questa persona non è nella squadra: non ho cancellato niente';
  end if;
  if v_ruolo is null or v_ruolo not in ('atleta', 'admin') then
    raise exception 'Si cancellano solo i dati di un atleta';
  end if;
  if v_ruolo = 'admin' and not coalesce(public.is_admin(), false) then
    raise exception 'I dati di un amministratore li cancella solo un amministratore';
  end if;

  -- le iscrizioni FIN prima delle gare, altrimenti un controllo successivo potrebbe ricreare la gara
  delete from iscrizioni_fin where atleta_id = p_persona;
  delete from gare where atleta_id = p_persona;
  delete from allenamenti where atleta_id = p_persona;
  delete from allenamenti_extra where atleta_id = p_persona;
  delete from presenze where atleta_id = p_persona;
  delete from riscaldamenti where atleta_id = p_persona;
  delete from premi_proposte where atleta_id = p_persona;
  delete from premi_atleta where atleta_id = p_persona;
  delete from punti_movimenti where atleta_id = p_persona; -- per ultimi: le cancellazioni sopra li toccano

  update profiles set squadra_id = null where id = p_persona;
end $$;
revoke all on function public.togli_e_cancella_attivita(uuid, uuid) from public, anon;
grant execute on function public.togli_e_cancella_attivita(uuid, uuid) to authenticated;
