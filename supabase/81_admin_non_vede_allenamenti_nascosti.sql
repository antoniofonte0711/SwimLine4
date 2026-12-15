-- ============================================
-- SwimLine4 — 81: l'admin non vede gli allenamenti nascosti della SUA squadra — 15 dicembre 2026
-- Bozze, allenamenti "solo coach" e allenamenti programmati (non ancora arrivati) della squadra in cui
-- l'admin è iscritto non li vede nessuno tranne il primo coach e il secondo coach.
-- L'admin vede soltanto SE il coach ha inserito l'allenamento di un giorno (non cosa c'è dentro).
-- Vale quando guardi come coach: da atleta non li vedeva già. Può solo aggiungere un allenamento nuovo.
-- Le altre squadre non cambiano: l'admin continua a gestirle come prima.
-- Se l'admin è anche coach (primo o secondo) di quella squadra, vale la regola del coach: vede tutto.
-- Va eseguita DOPO la 80. Si può rieseguire.
-- ============================================

drop policy if exists "coach gestisce il piano della squadra" on public.allenamenti_squadra;
create policy "coach gestisce il piano della squadra" on public.allenamenti_squadra as PERMISSIVE for ALL to public
  using ((COALESCE(is_admin(), false) AND squadra_id IS DISTINCT FROM mia_squadra())
         OR (EXISTS (SELECT 1 FROM squadre s WHERE s.id = allenamenti_squadra.squadra_id AND s.coach_id = auth.uid())))
  with check ((COALESCE(is_admin(), false) AND squadra_id IS DISTINCT FROM mia_squadra())
         OR (EXISTS (SELECT 1 FROM squadre s WHERE s.id = allenamenti_squadra.squadra_id AND s.coach_id = auth.uid())));

-- L'admin può comunque scrivere un allenamento nuovo nella sua squadra (visuale coach), ma non leggere né
-- cambiare quelli che ci sono già: così non vede cosa ha messo il coach.
drop policy if exists "admin aggiunge un piano alla sua squadra" on public.allenamenti_squadra;
create policy "admin aggiunge un piano alla sua squadra" on public.allenamenti_squadra for insert to authenticated
  with check (coalesce(is_admin(), false));

-- Giorni in cui il coach ha inserito un allenamento (qualunque stato), senza il contenuto.
-- Solo per l'admin della squadra: i coach le righe le vedono già.
create or replace function public.allenamenti_inseriti(p_squadra uuid, p_da date, p_a date)
returns table (data date)
language sql stable security definer set search_path = public as $$
  select a.data from allenamenti_squadra a
  where coalesce(is_admin(), false) and a.squadra_id = p_squadra and a.data between p_da and p_a
$$;
revoke all on function public.allenamenti_inseriti(uuid, date, date) from public, anon;
grant execute on function public.allenamenti_inseriti(uuid, date, date) to authenticated;
