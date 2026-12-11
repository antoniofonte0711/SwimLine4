-- Il genitore non legge piu' nulla degli allenamenti (11/12): restano gare, presenze, riscaldamenti di gara.
-- Applicata sul database vero l'11/12/2026.
create or replace function public.sono_genitore()
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'genitore')
$$;

drop policy if exists "genitore vede gli allenamenti dei figli" on public.allenamenti;
drop policy if exists "genitore vede i punti dei figli" on public.punti_movimenti;

alter policy "extra lettura" on public.allenamenti_extra
  using ((atleta_id = (select auth.uid())) or sono_coach_squadra(squadra_id));

alter policy "atleta vede il piano pubblicato" on public.allenamenti_squadra
  using ((pubblicato = true) and (visibilita = 'squadra'::text) and (squadra_id = mia_squadra())
         and ((visibile_dal is null) or (visibile_dal <= now())) and not sono_genitore());
