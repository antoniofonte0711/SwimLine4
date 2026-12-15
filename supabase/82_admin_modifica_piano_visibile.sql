-- ============================================
-- SwimLine4 — 82: l'admin della squadra può modificare/cancellare un allenamento GIÀ VISIBILE alla squadra — 15 dicembre 2026
-- La 81 non lasciava all'admin modificare nulla di ciò che c'è già nella sua squadra. Ma un allenamento già pubblicato
-- lo vede comunque (come atleta), quindi può correggerlo (es. togliere una categoria). Bozze, "solo coach" e
-- programmati restano nascosti e non toccabili. Si può rieseguire.
-- ============================================
drop policy if exists "admin modifica piano già visibile nella sua squadra" on public.allenamenti_squadra;
create policy "admin modifica piano già visibile nella sua squadra" on public.allenamenti_squadra for update to authenticated
  using (coalesce(is_admin(), false) and squadra_id = mia_squadra() and pubblicato and visibilita = 'squadra'
         and (visibile_dal is null or visibile_dal <= now()))
  with check (coalesce(is_admin(), false));

drop policy if exists "admin cancella piano già visibile nella sua squadra" on public.allenamenti_squadra;
create policy "admin cancella piano già visibile nella sua squadra" on public.allenamenti_squadra for delete to authenticated
  using (coalesce(is_admin(), false) and squadra_id = mia_squadra() and pubblicato and visibilita = 'squadra'
         and (visibile_dal is null or visibile_dal <= now()));
