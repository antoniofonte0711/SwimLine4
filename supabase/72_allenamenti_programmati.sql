-- ============================================
-- SwimLine4 — 72: allenamenti programmati — 10 dicembre 2026
-- Il coach scrive gli allenamenti quando vuole (anche un mese intero) e decide da quando
-- atleti e genitori li vedono: colonna visibile_dal (vuota = subito).
-- A nasconderli è la banca dati, non solo l'app. Primo coach, secondi coach e admin li vedono sempre:
-- le loro regole non cambiano.
-- Il coach può anche fissare un orario per tutta la squadra (es. il giorno stesso alle 14:30):
-- gli allenamenti nuovi partono con quello.
-- Va eseguita PRIMA di pubblicare l'app che usa la colonna. Si può rieseguire.
-- ============================================

alter table public.allenamenti_squadra add column if not exists visibile_dal timestamptz;

-- Atleti e genitori: solo i piani pubblicati per la squadra e il cui momento è arrivato
drop policy if exists "atleta vede il piano pubblicato" on public.allenamenti_squadra;
create policy "atleta vede il piano pubblicato" on public.allenamenti_squadra for select
  using (pubblicato = true and visibilita = 'squadra' and squadra_id = public.mia_squadra()
         and (visibile_dal is null or visibile_dal <= now()));

-- Il registro su Google Fogli (si legge con la sola chiave del foglio) non deve anticiparli
create or replace function public.registro_allenamenti(p_chiave text)
returns table (data date, gruppo text, titolo text, righe jsonb)
language sql stable security definer set search_path = public as $$
  select a.data, s.nome, a.titolo, a.righe
  from allenamenti_squadra a join squadre s on s.id = a.squadra_id
  where a.squadra_id in (select registro_gruppi(p_chiave)) and a.pubblicato and a.visibilita = 'squadra'
    and (a.visibile_dal is null or a.visibile_dal <= now())
  order by a.data, s.nome
$$;

-- Orario fisso della squadra: { "modo": "stesso" | "prima", "ora": "14:30" }; vuoto = nessuno
alter table public.impostazioni_squadra add column if not exists orario_visibile jsonb;

create or replace function public.imposta_orario_squadra(p_squadra uuid, p_orario jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(is_admin() or sono_coach_squadra(p_squadra), false) then
    raise exception 'Solo il coach della squadra può scegliere l''orario di pubblicazione';
  end if;
  if p_orario is not null and not coalesce(
    p_orario->>'modo' in ('stesso', 'prima') and p_orario->>'ora' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$', false) then
    raise exception 'Orario non valido';
  end if;
  insert into impostazioni_squadra (squadra_id, orario_visibile, aggiornato)
  values (p_squadra, p_orario, now())
  on conflict (squadra_id) do update set orario_visibile = excluded.orario_visibile, aggiornato = now();
end $$;
revoke all on function public.imposta_orario_squadra(uuid, jsonb) from public, anon;
grant execute on function public.imposta_orario_squadra(uuid, jsonb) to authenticated;
