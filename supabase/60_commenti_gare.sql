-- ============================================
-- SwimLine4 — 60: commento sotto ogni gara — 30 novembre 2026
-- Un commento per gara, scritto e letto solo dall'atleta di quella gara e dal suo coach (e dall'admin).
-- Tabella a parte: le gare le leggono anche compagni e genitori, il commento no.
-- Va eseguita PRIMA di pubblicare la versione dell'app che la usa. Si può rieseguire.
-- ============================================

create table if not exists public.gare_commenti (
  gara_id uuid primary key references public.gare(id) on delete cascade,
  testo text not null check (length(testo) between 1 and 1000),
  aggiornato_da uuid default auth.uid() references public.profiles(id) on delete set null,
  aggiornato_il timestamptz not null default now()
);
alter table public.gare_commenti enable row level security;

drop policy if exists "commento gara atleta e coach" on public.gare_commenti;
create policy "commento gara atleta e coach" on public.gare_commenti for all to authenticated
  using (exists (select 1 from gare g where g.id = gara_id and (g.atleta_id = (select auth.uid()) or sono_coach_di(g.atleta_id))))
  with check (exists (select 1 from gare g where g.id = gara_id and (g.atleta_id = (select auth.uid()) or sono_coach_di(g.atleta_id))));

-- chi ha scritto per ultimo e quando li decide la banca dati
create or replace function public.trg_gare_commenti()
returns trigger language plpgsql set search_path = public as $$
begin
  new.aggiornato_da := coalesce(auth.uid(), new.aggiornato_da);
  new.aggiornato_il := now();
  return new;
end $$;
drop trigger if exists gare_commenti_chi on public.gare_commenti;
create trigger gare_commenti_chi before insert or update on public.gare_commenti
  for each row execute function public.trg_gare_commenti();

-- copia notturna: aggiunge la tabella all'elenco di fai_copia (vedi migrazione 53)
do $$
declare d text;
begin
  if to_regprocedure('copie.fai_copia()') is null then return; end if;
  select pg_get_functiondef('copie.fai_copia()'::regprocedure) into d;
  if position('gare_commenti' in d) = 0 and position('''iscrizioni_fin''' in d) > 0 then
    execute replace(d, '''iscrizioni_fin''', '''iscrizioni_fin'', ''gare_commenti''');
  end if;
end $$;
