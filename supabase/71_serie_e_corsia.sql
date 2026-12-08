-- ============================================
-- SwimLine4 — 71: serie e corsia delle gare — 8 dicembre 2026
-- La funzione "risultati" (ogni 30 minuti) le legge dalla lista di partenza di nuoto.ficr.it.
-- - gare.partenza: { serie, serie_totali, corsia } (a Lodi la corsia è già scalata di uno)
-- - la scrive solo il sistema; se cambiano giorno, distanza o stile si cancella
-- Si può rieseguire. Va eseguita PRIMA di ripubblicare la funzione "risultati".
-- ============================================

alter table public.gare add column if not exists partenza jsonb;

create or replace function public.trg_gare_piazzamento()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and (new.data_gara, new.distanza, new.stile) is distinct from (old.data_gara, old.distanza, old.stile) then
    new.partenza := null;
  end if;
  if auth.uid() is null then return new; end if; -- il sistema (funzione "risultati", ripristini)
  if tg_op = 'INSERT' then
    new.piazzamento := null;
    new.partenza := null;
    return new;
  end if;
  if (new.data_gara, new.distanza, new.stile) is not distinct from (old.data_gara, old.distanza, old.stile) then
    new.partenza := old.partenza;
  end if;
  if (new.tempo, new.data_gara, new.distanza, new.stile) is distinct from (old.tempo, old.data_gara, old.distanza, old.stile) then
    new.piazzamento := null;
  else
    new.piazzamento := old.piazzamento;
  end if;
  return new;
end $$;
revoke all on function public.trg_gare_piazzamento() from public, anon, authenticated;
