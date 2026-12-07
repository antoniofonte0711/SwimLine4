-- ============================================
-- SwimLine4 — 69: togliendo un atleta dalla squadra si può cancellare tutta la sua attività — 7 dicembre 2026
-- Il coach (primo o secondo, o l'admin) sceglie: tenere i dati (togli_da_squadra, come prima)
-- oppure cancellarli (questa funzione). La cancellazione è definitiva.
-- Si cancellano: tempi di allenamento, gare (anche future) e i commenti sotto, iscrizioni FIN, riscaldamenti,
-- presenze, allenamenti extra, punti e premi. Restano: account, profilo, documenti, genitori collegati e i file dei video
-- (restano in archivio, ma con i tempi cancellati nell'app non compaiono più).
-- Vale solo per chi in questo momento è nella squadra indicata; mai per un coach o un genitore.
-- I dati di un admin li cancella solo un admin.
-- Si può rieseguire.
-- ============================================

create or replace function public.togli_e_cancella_attivita(p_persona uuid, p_squadra uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_squadra uuid; v_ruolo text;
begin
  if p_squadra is null or not coalesce(public.sono_coach_squadra(p_squadra), false) then
    raise exception 'Non puoi gestire questa squadra';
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
