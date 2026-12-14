-- 79: 1) il genitore può vedere il programma del coach, solo se la spunta g_allenamento è accesa;
--     2) le squadre NUOVE partono con le sole funzioni essenziali (quelle esistenti non cambiano). Si può rieseguire.

-- g_allenamento è al contrario degli altri: spento se manca. Lo accende il coach (o l'admin);
-- l'admin lo blocca mettendo false in "permessi".
create or replace function public.genitore_vede_allenamento(p_squadra uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from impostazioni_squadra where squadra_id = p_squadra
                 and coalesce((permessi ->> 'g_allenamento')::boolean, true)
                 and coalesce((permessi_coach ->> 'g_allenamento')::boolean, false))
     -- serve un figlio approvato in quella squadra: la sola iscrizione da genitore non basta
     and exists (select 1 from profiles f where f.squadra_id = p_squadra and sono_genitore_di(f.id))
$$;
revoke all on function public.genitore_vede_allenamento(uuid) from public, anon;
grant execute on function public.genitore_vede_allenamento(uuid) to authenticated;

-- stesse condizioni di prima (73): pubblicato, per la squadra, orario arrivato
alter policy "atleta vede il piano pubblicato" on public.allenamenti_squadra
  using ((pubblicato = true) and (visibilita = 'squadra'::text) and (squadra_id = mia_squadra())
         and ((visibile_dal is null) or (visibile_dal <= now()))
         and (not sono_genitore() or genitore_vede_allenamento(squadra_id)));

-- Squadra nuova: l'extra parte spento. c_ in "permessi" (li riaccende l'admin);
-- a_ e g_ in "permessi_coach" (li riaccende il coach, o l'admin)
create or replace function public.trg_squadra_essenziali()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into impostazioni_squadra (squadra_id, permessi, permessi_coach, aggiornato)
  select new.id,
    (select jsonb_object_agg(k, false) from unnest(array[
      'c_sposta','c_condividi','c_riepilogo','c_progressi','c_previsioni','c_record','c_punti','c_lavori',
      'c_calcolatrice','c_difficolta']) k),
    (select jsonb_object_agg(k, false) from unnest(array[
      'a_difficolta','a_condividi','a_vasca','a_fuori_piano','a_recap','a_gare_oggi','a_riscaldamento','a_gare',
      'a_progressi','a_record','a_riepilogo','a_squadra','a_compagni','a_punti','a_calcolatrice',
      'g_allenamento','g_orgoglio','g_cuori','g_avvisi','g_condividi','g_progressi','g_record','g_calendario',
      'g_squadra','g_calcolatrice']) k),
    now()
  on conflict (squadra_id) do nothing;
  return new;
end $$;
revoke all on function public.trg_squadra_essenziali() from public, anon, authenticated;

drop trigger if exists squadra_essenziali on public.squadre;
create trigger squadra_essenziali after insert on public.squadre
  for each row execute function public.trg_squadra_essenziali();
