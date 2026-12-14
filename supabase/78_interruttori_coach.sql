-- 78: il coach decide cosa vedono atleti e genitori della sua squadra.
-- Le sue scelte stanno in una colonna a parte (permessi_coach): può solo spegnere,
-- non riaccendere ciò che l'admin ha spento in "permessi". Si può rieseguire.
alter table public.impostazioni_squadra add column if not exists permessi_coach jsonb not null default '{}'::jsonb;

create or replace function public.coach_imposta_interruttore(p_squadra uuid, p_chiave text, p_valore boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (is_admin() or sono_coach_squadra(p_squadra)) then
    raise exception 'Solo il coach della squadra può cambiare questa impostazione';
  end if;
  -- solo interruttori di atleti (a_) e genitori (g_): mai quelli del coach o i blocchi speciali
  if p_chiave is null or p_valore is null or p_chiave !~ '^[ag]_[a-z_]{1,40}$' then
    raise exception 'Impostazione non permessa';
  end if;
  insert into impostazioni_squadra (squadra_id, permessi_coach, aggiornato)
  values (p_squadra, jsonb_build_object(p_chiave, p_valore), now())
  on conflict (squadra_id) do update
    set permessi_coach = impostazioni_squadra.permessi_coach || jsonb_build_object(p_chiave, p_valore), aggiornato = now();
end $$;
revoke all on function public.coach_imposta_interruttore(uuid, text, boolean) from public, anon;
grant execute on function public.coach_imposta_interruttore(uuid, text, boolean) to authenticated;

-- le regole lette dal database (es. g_avvisi per le notifiche) rispettano anche la scelta del coach
create or replace function public.regola_squadra(p_squadra uuid, p_chiave text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (permessi ->> p_chiave)::boolean from impostazioni_squadra where squadra_id = p_squadra),
                  not (p_chiave like 's\_%'))
     and coalesce((select (permessi_coach ->> p_chiave)::boolean from impostazioni_squadra where squadra_id = p_squadra), true)
$$;
