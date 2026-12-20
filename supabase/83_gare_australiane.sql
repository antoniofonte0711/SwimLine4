-- ============================================
-- SwimLine4 — 83: gara interna "australiana" (sorteggio, batterie, tempi, finali) — 20 dicembre 2026
-- Tabella a parte: i tempi presi a mano qui NON entrano in gare, record e notifiche. Non tocca nulla di ciò che c'è già.
-- stato = atleti (anche solo il nome, per chi non è iscritto all'app), batterie, tempi (vedi src/lib/australiana.js).
-- versione: ogni salvataggio vale solo se nessun altro ha salvato nel frattempo. Si può rieseguire.
-- ============================================
create table if not exists public.gare_australiane (
  id uuid primary key default gen_random_uuid(),
  squadra_id uuid not null references public.squadre(id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 80),
  data date not null,
  distanza integer not null check (distanza between 25 and 1500),
  stile text not null check (char_length(stile) <= 30),
  stato jsonb not null default '{}'::jsonb check (octet_length(stato::text) < 200000),
  versione integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists gare_australiane_squadra on public.gare_australiane (squadra_id, data desc);
alter table public.gare_australiane enable row level security;
revoke all on public.gare_australiane from anon, public;
grant select, insert, update, delete on public.gare_australiane to authenticated;

-- la guarda tutta la squadra (non i genitori); la gestiscono coach, secondo coach e admin
drop policy if exists "la squadra vede l'australiana" on public.gare_australiane;
create policy "la squadra vede l'australiana" on public.gare_australiane for select to authenticated
  using (squadra_id = mia_squadra() and not sono_genitore());

drop policy if exists "coach e admin gestiscono l'australiana" on public.gare_australiane;
create policy "coach e admin gestiscono l'australiana" on public.gare_australiane for all to authenticated
  using (coalesce(is_admin(), false) or sono_vice_coach(squadra_id)
         or exists (select 1 from squadre s where s.id = gare_australiane.squadra_id and s.coach_id = auth.uid()))
  with check (coalesce(is_admin(), false) or sono_vice_coach(squadra_id)
         or exists (select 1 from squadre s where s.id = gare_australiane.squadra_id and s.coach_id = auth.uid()));
