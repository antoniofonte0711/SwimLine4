-- ============================================
-- SwimLine4 — 86: "Com'è andata?" dopo l'allenamento (fatica, sonno, dolori) — 22 dicembre 2026
-- Sono dati sulla SALUTE (art. 9 GDPR): senza un consenso esplicito la banca dati non accetta niente.
-- - sotto i 14 anni il consenso lo dà solo un genitore collegato e approvato; dai 14 anni l'atleta da solo
-- - ritirare il consenso cancella anche le risposte; lo stesso se l'atleta cambia squadra (cambiano i coach che leggono)
-- - leggono solo l'atleta, i coach della sua squadra e l'admin: mai compagni e genitori
-- - spento ovunque: lo accende l'admin squadra per squadra (permesso a_benessere); il coach può solo spegnerlo
-- - una risposta si tiene 12 mesi
-- L'app funziona anche prima di questa migrazione (il riquadro non compare). Si può rieseguire.
-- ============================================

create table if not exists public.benessere_consensi (
  atleta_id uuid primary key references public.profiles(id) on delete cascade,
  dato_da uuid references public.profiles(id) on delete set null,
  da_genitore boolean not null,
  dato_il timestamptz not null default now()
);
create table if not exists public.benessere (
  atleta_id uuid not null references public.profiles(id) on delete cascade,
  data date not null,
  fatica smallint check (fatica between 1 and 5),   -- 1 facile, 5 al limite
  sonno smallint check (sonno between 1 and 3),     -- 1 male, 2 così così, 3 bene
  dolori smallint check (dolori between 0 and 2),   -- 0 nessuno, 1 un po', 2 forte
  aggiornato_il timestamptz not null default now(),
  primary key (atleta_id, data)
);
alter table public.benessere_consensi enable row level security;
alter table public.benessere enable row level security;
revoke all on public.benessere_consensi, public.benessere from public, anon, authenticated;
grant select on public.benessere_consensi to authenticated;
grant select, insert, update on public.benessere to authenticated;

create or replace function public.oggi_roma()
returns date language sql stable set search_path = public as $$ select (now() at time zone 'Europe/Rome')::date $$;

-- meno di 14 anni compiuti; null se manca la data di nascita (in quel caso nessuno può dare il consenso)
create or replace function public.sotto_14(p_atleta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select data_nascita > (oggi_roma() - interval '14 years')::date from profiles where id = p_atleta
$$;
revoke all on function public.sotto_14(uuid) from public, anon, authenticated;

-- acceso per la squadra: serve il sì dell'admin, il coach può spegnere, a stagione chiusa non si scrive
create or replace function public.benessere_acceso(p_atleta uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles p join impostazioni_squadra i on i.squadra_id = p.squadra_id
    where p.id = p_atleta and p.role in ('atleta', 'admin') and p.eliminato_il is null
      and coalesce((i.permessi ->> 'a_benessere')::boolean, false)
      and coalesce((i.permessi_coach ->> 'a_benessere')::boolean, true)
      and not coalesce((i.permessi ->> 's_sola')::boolean, false))
$$;
revoke all on function public.benessere_acceso(uuid) from public, anon, authenticated;

-- posso scrivere le MIE risposte: acceso + consenso dato
create or replace function public.posso_dire_com_e_andata()
returns boolean language sql stable security definer set search_path = public as $$
  select benessere_acceso(auth.uid()) and exists (select 1 from benessere_consensi where atleta_id = auth.uid())
$$;
revoke all on function public.posso_dire_com_e_andata() from public, anon;
grant execute on function public.posso_dire_com_e_andata() to authenticated;

drop policy if exists "consenso benessere lettura" on public.benessere_consensi;
create policy "consenso benessere lettura" on public.benessere_consensi for select to authenticated
  using (atleta_id = (select auth.uid()) or sono_genitore_di(atleta_id));

drop policy if exists "benessere lettura" on public.benessere;
create policy "benessere lettura" on public.benessere for select to authenticated
  using ((atleta_id = (select auth.uid()) or sono_coach_di(atleta_id)) and not account_eliminato(atleta_id));
-- si risponde per oggi e per i due giorni prima
drop policy if exists "benessere scrive l'atleta" on public.benessere;
create policy "benessere scrive l'atleta" on public.benessere for insert to authenticated
  with check (atleta_id = (select auth.uid()) and data between oggi_roma() - 2 and oggi_roma() and (select posso_dire_com_e_andata()));
drop policy if exists "benessere corregge l'atleta" on public.benessere;
create policy "benessere corregge l'atleta" on public.benessere for update to authenticated
  using (atleta_id = (select auth.uid()))
  with check (atleta_id = (select auth.uid()) and data between oggi_roma() - 2 and oggi_roma() and (select posso_dire_com_e_andata()));

create or replace function public.trg_benessere()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.aggiornato_il := now();
  delete from benessere where atleta_id = new.atleta_id and data < oggi_roma() - 365;
  return new;
end $$;
revoke all on function public.trg_benessere() from public, anon, authenticated;
drop trigger if exists benessere_scritto on public.benessere;
create trigger benessere_scritto before insert or update on public.benessere
  for each row execute function public.trg_benessere();

create or replace function public.cancella_benessere(p_atleta uuid)
returns void language sql security definer set search_path = public as $$
  delete from benessere where atleta_id = p_atleta;
  delete from benessere_consensi where atleta_id = p_atleta;
$$;
revoke all on function public.cancella_benessere(uuid) from public, anon, authenticated;

-- Per l'atleta (senza parametro) o per il genitore (con il figlio): cosa mostrare
create or replace function public.stato_benessere(p_atleta uuid default auth.uid())
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if p_atleta is null or not (p_atleta = auth.uid() or sono_genitore_di(p_atleta)) then return null; end if;
  return jsonb_build_object(
    'acceso', benessere_acceso(p_atleta),
    'sotto14', sotto_14(p_atleta),
    'consenso', (select dato_il from benessere_consensi where atleta_id = p_atleta),
    'genitori', (select count(*) from genitori_figli g where g.atleta_id = p_atleta and g.genitore_id <> p_atleta and g.stato = 'approvato'));
end $$;
revoke all on function public.stato_benessere(uuid) from public, anon;
grant execute on function public.stato_benessere(uuid) to authenticated;

create or replace function public.consenso_benessere(p_atleta uuid, p_si boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_sotto boolean := sotto_14(p_atleta);
  v_io boolean := p_atleta = auth.uid();
  -- l'admin può essere "genitore di se stesso" (migrazione 54): qui non vale
  v_genitore boolean := p_atleta <> auth.uid() and sono_genitore_di(p_atleta);
begin
  if auth.uid() is null or p_si is null or not (coalesce(v_io, false) or coalesce(v_genitore, false)) then
    raise exception 'Non puoi decidere per questa persona';
  end if;
  if not p_si then
    -- fermarsi è sempre permesso all'atleta, a qualsiasi età; al genitore finché il figlio ha meno di 14 anni
    if not v_io and v_sotto is not true then raise exception 'Dai 14 anni decide l''atleta'; end if;
    perform cancella_benessere(p_atleta);
    return;
  end if;
  if not benessere_acceso(p_atleta) then raise exception '"Com''è andata?" non è accesa per questa squadra'; end if;
  if v_sotto is null then raise exception 'Manca la data di nascita: chiedi all''amministratore di aggiungerla'; end if;
  if v_sotto and not v_genitore then raise exception 'Sotto i 14 anni il consenso lo dà un genitore'; end if;
  if not v_sotto and not v_io then raise exception 'Dai 14 anni decide l''atleta'; end if;
  insert into benessere_consensi (atleta_id, dato_da, da_genitore) values (p_atleta, auth.uid(), v_genitore)
  on conflict (atleta_id) do nothing;
end $$;
revoke all on function public.consenso_benessere(uuid, boolean) from public, anon;
grant execute on function public.consenso_benessere(uuid, boolean) to authenticated;

-- cambia (o lascia) la squadra: i coach che leggono non sono più quelli a cui si era detto sì
create or replace function public.trg_benessere_cambio_squadra()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.squadra_id is distinct from old.squadra_id then perform cancella_benessere(new.id); end if;
  return new;
end $$;
revoke all on function public.trg_benessere_cambio_squadra() from public, anon, authenticated;
drop trigger if exists benessere_cambio_squadra on public.profiles;
create trigger benessere_cambio_squadra after update of squadra_id on public.profiles
  for each row execute function public.trg_benessere_cambio_squadra();

-- il genitore che aveva detto sì viene scollegato (es. il coach scopre che non è un genitore): il suo sì non vale più
create or replace function public.trg_benessere_genitore_scollegato()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.stato = 'approvato' then return new; end if;
  if sotto_14(old.atleta_id) and exists (select 1 from benessere_consensi
      where atleta_id = old.atleta_id and da_genitore and (dato_da = old.genitore_id or dato_da is null)) then
    perform cancella_benessere(old.atleta_id);
  end if;
  return coalesce(new, old);
end $$;
revoke all on function public.trg_benessere_genitore_scollegato() from public, anon, authenticated;
drop trigger if exists benessere_genitore_scollegato on public.genitori_figli;
create trigger benessere_genitore_scollegato after delete or update of stato on public.genitori_figli
  for each row execute function public.trg_benessere_genitore_scollegato();

-- copia notturna: aggiunge le due tabelle all'elenco di fai_copia (vedi migrazioni 53 e 75)
do $$
declare d text;
begin
  if to_regprocedure('copie.fai_copia()') is null then return; end if;
  select pg_get_functiondef('copie.fai_copia()'::regprocedure) into d;
  if position('''benessere''' in d) = 0 and position('''gare_commenti''' in d) > 0 then
    execute replace(d, '''gare_commenti''', '''gare_commenti'', ''benessere_consensi'', ''benessere''');
  end if;
end $$;
