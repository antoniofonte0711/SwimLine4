-- ============================================
-- SwimLine4 — 80: periodi del calendario (Scarico, Carico, Preparazione gara) — 15 dicembre 2026
-- Il coach segna dal calendario dei mesi settimane o mesi interi come S (scarico), C (carico), PG (preparazione gara).
-- periodi = [ { "da": "2026-12-14", "a": "2026-12-20", "tipo": "C" }, ... ]  (vuoto = nessun periodo)
-- Va eseguita PRIMA di pubblicare l'app che usa la colonna. Si può rieseguire.
-- ============================================

alter table public.impostazioni_squadra add column if not exists periodi jsonb;

create or replace function public.imposta_periodi_squadra(p_squadra uuid, p_periodi jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare p jsonb;
begin
  if not coalesce(is_admin() or sono_coach_squadra(p_squadra), false) then
    raise exception 'Solo il coach della squadra può segnare i periodi';
  end if;
  if p_periodi is null or jsonb_typeof(p_periodi) <> 'array' or jsonb_array_length(p_periodi) > 400 then
    raise exception 'Periodi non validi';
  end if;
  for p in select * from jsonb_array_elements(p_periodi) loop
    if jsonb_typeof(p) <> 'object'
       or coalesce(p->>'tipo', '') not in ('S', 'C', 'PG')
       or coalesce(p->>'da', '') !~ '^\d{4}-\d{2}-\d{2}$'
       or coalesce(p->>'a', '') !~ '^\d{4}-\d{2}-\d{2}$'
       or (p->>'da') > (p->>'a') then
      raise exception 'Periodi non validi';
    end if;
  end loop;
  insert into impostazioni_squadra (squadra_id, periodi, aggiornato)
  values (p_squadra, p_periodi, now())
  on conflict (squadra_id) do update set periodi = excluded.periodi, aggiornato = now();
end $$;
revoke all on function public.imposta_periodi_squadra(uuid, jsonb) from public, anon;
grant execute on function public.imposta_periodi_squadra(uuid, jsonb) to authenticated;
