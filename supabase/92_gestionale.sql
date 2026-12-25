-- ============================================
-- Migrazione 92: gestionale da computer per capi società e coach (Antonio, 25/12/2026)
-- Il coach gestisce le squadre che allena, il capo tutte quelle della sua società.
-- Al capo si danno solo le azioni sulle persone (nome e ruolo), non i tempi né gli altri dati degli atleti.
-- Si può rieseguire.
-- ============================================

create or replace function public.sono_capo_di(p_squadra uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from squadre s join societa so on so.id = s.societa_id where s.id = p_squadra and so.capo_id = auth.uid())
$$;
revoke all on function public.sono_capo_di(uuid) from public, anon, authenticated;

create or replace function public.gestisco_squadra(p_squadra uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.sono_coach_squadra(p_squadra), false) or public.sono_capo_di(p_squadra)
$$;
revoke all on function public.gestisco_squadra(uuid) from public, anon, authenticated;

-- le squadre mie: coach, secondo coach o capo della società (l'admin ha già il Pannello)
create or replace function public.mie_squadre_gestite()
returns setof uuid language sql stable security definer set search_path = public as $$
  select s.id from squadre s left join societa so on so.id = s.societa_id
  where s.coach_id = auth.uid() or so.capo_id = auth.uid()
     or exists (select 1 from coach_squadra c where c.squadra_id = s.id and c.coach_id = auth.uid() and c.stato = 'approvato')
$$;
revoke all on function public.mie_squadre_gestite() from public, anon, authenticated;

create or replace function public.gestisco_squadre()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from mie_squadre_gestite())
$$;
revoke all on function public.gestisco_squadre() from public, anon;
grant execute on function public.gestisco_squadre() to authenticated;

create or replace function public.gestione_dati()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'nome', s.nome, 'societa_id', s.societa_id, 'societa', so.nome,
    'capo', public.sono_capo_di(s.id), 'primo', coalesce(s.coach_id = auth.uid(), false),
    'persone_si', public.sono_capo_di(s.id) or public.regola_squadra(s.id, 'c_persone'),
    'codice', (select substr(k.codice, 1, 4) || '-' || substr(k.codice, 5) from codici_ingresso k
               where k.squadra_id = s.id or k.societa_id = s.societa_id limit 1),
    'codice_titolare', case when s.coach_id is null and public.sono_capo_di(s.id) then
      (select t.codice from codici_titolare t where t.squadra_id = s.id and t.creato_il > now() - interval '90 days') end,
    'coach', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', trim(coalesce(p.nome, '') || ' ' || coalesce(p.cognome, '')), 'stato', x.stato) order by x.ordine, p.cognome)
      from (select s.coach_id as chi, 'primo' as stato, 0 as ordine
            union all select c.coach_id, c.stato, 1 from coach_squadra c where c.squadra_id = s.id) x
      join profiles p on p.id = x.chi and p.eliminato_il is null
      where x.stato <> 'in_attesa' or s.coach_id = auth.uid() or public.sono_capo_di(s.id)), '[]'::jsonb),
    'persone', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nome', trim(coalesce(p.nome, '') || ' ' || coalesce(p.cognome, '')), 'ruolo', p.role) order by p.cognome, p.nome)
      from profiles p where p.squadra_id = s.id and p.eliminato_il is null and p.role in ('atleta', 'genitore', 'admin')), '[]'::jsonb),
    'richieste', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'nome', trim(coalesce(p.nome, '') || ' ' || coalesce(p.cognome, '')), 'ruolo', p.role) order by r.created_at)
      from richieste_squadra r join profiles p on p.id = r.persona_id and p.eliminato_il is null
      where r.squadra_id = s.id and r.tipo = 'domanda' and r.stato = 'in_attesa'), '[]'::jsonb)
  ) order by so.nome nulls last, s.nome), '[]'::jsonb)
  from squadre s left join societa so on so.id = s.societa_id
  where s.id in (select mie_squadre_gestite())
$$;
revoke all on function public.gestione_dati() from public, anon;
grant execute on function public.gestione_dati() to authenticated;

-- spostare un atleta o un genitore tra due squadre mie della stessa società
create or replace function public.gestione_sposta(p_persona uuid, p_squadra uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_p record; v_nome text;
begin
  select squadra_id, role into v_p from profiles where id = p_persona and eliminato_il is null;
  if v_p.squadra_id is null or v_p.role = 'coach' then raise exception 'Questa persona non si può spostare'; end if;
  if not (gestisco_squadra(v_p.squadra_id) and gestisco_squadra(p_squadra)) then raise exception 'Non puoi gestire questa squadra'; end if;
  if not coalesce(public.is_admin(), false) and not exists (
    select 1 from squadre a join squadre b on b.id = p_squadra
    where a.id = v_p.squadra_id and a.societa_id is not distinct from b.societa_id
      and (a.societa_id is not null or a.coach_id = b.coach_id)) then
    raise exception 'Si sposta solo tra squadre della stessa società';
  end if;
  update profiles set squadra_id = p_squadra where id = p_persona;
  select nome into v_nome from squadre where id = p_squadra;
  perform crea_notifica(p_persona, 'squadra', 'Sei nella squadra ' || coalesce(v_nome, ''),
    'Sei stato spostato in ' || coalesce(v_nome, 'un''altra squadra') || '.', '/dashboard', 'spostato:' || p_squadra || ':' || p_persona);
end $$;
revoke all on function public.gestione_sposta(uuid, uuid) from public, anon;
grant execute on function public.gestione_sposta(uuid, uuid) to authenticated;

-- approvare, rifiutare e togliere: come prima, ma può farlo anche il capo della società
create or replace function public.rispondi_domanda(p_richiesta uuid, p_accetta boolean)
returns text language plpgsql security definer set search_path = public as $$
declare v_squadra uuid; v_persona uuid; v_nome text; v_nome_squadra text; v_quando timestamptz; v_prima uuid; v_coach uuid;
begin
  select squadra_id, persona_id, created_at into v_squadra, v_persona, v_quando from richieste_squadra
  where id = p_richiesta and tipo = 'domanda' and stato = 'in_attesa' for update;
  if v_squadra is null then raise exception 'Domanda non trovata o già gestita'; end if;
  if not public.gestisco_squadra(v_squadra) then raise exception 'Non puoi gestire questa squadra'; end if;
  select squadra_id, trim(coalesce(nome, '') || ' ' || coalesce(cognome, '')) into v_prima, v_nome from profiles where id = v_persona;
  if p_accetta and v_prima is not null and v_prima <> v_squadra and v_quando < now() - interval '7 days' then
    raise exception 'Questa domanda è vecchia e la persona è in un''altra squadra: chiedile di rifarla';
  end if;
  update richieste_squadra set stato = case when p_accetta then 'accettata' else 'rifiutata' end, risposta_il = now()
  where id = p_richiesta;
  select nome into v_nome_squadra from squadre where id = v_squadra;
  if p_accetta then
    update profiles set squadra_id = v_squadra where id = v_persona;
    if v_prima is not null and v_prima <> v_squadra then
      for v_coach in select * from coach_della_squadra(v_prima) loop
        perform crea_notifica(v_coach, 'domanda_squadra', 'Cambio di squadra',
          v_nome || ' ha chiesto di passare a ' || coalesce(v_nome_squadra, 'un''altra squadra') || ': la richiesta è stata accettata.', '/squadra', 'cambio:' || v_persona);
      end loop;
    end if;
  end if;
  perform crea_notifica(v_persona, 'squadra',
    case when p_accetta then 'Sei nella squadra ' || coalesce(v_nome_squadra, '') else 'Richiesta non accettata' end,
    case when p_accetta then 'Il coach ha accettato la tua richiesta: da ora valgono le impostazioni di ' || coalesce(v_nome_squadra, 'squadra') || '.'
         else 'Il coach di ' || coalesce(v_nome_squadra, 'questa squadra') || ' non ha accettato la richiesta. Se è uno sbaglio, parlane con lui.' end,
    '/dashboard', 'risposta_domanda:' || p_richiesta);
  return v_nome;
end $$;

create or replace function public.togli_da_squadra(p_persona uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare v_squadra uuid; v_ruolo text;
begin
  select squadra_id, role into v_squadra, v_ruolo from profiles where id = p_persona;
  if v_squadra is null then return; end if;
  if not public.gestisco_squadra(v_squadra) then
    raise exception 'Non puoi gestire questa squadra';
  end if;
  if v_ruolo = 'coach' then
    raise exception 'Il coach non si toglie da qui';
  end if;
  update profiles set squadra_id = null where id = p_persona;
end $$;

create or replace function public.rispondi_coach_squadra(p_squadra uuid, p_coach uuid, p_accetta boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_nome text;
begin
  if not (exists (select 1 from squadre where id = p_squadra and coach_id = auth.uid()) or coalesce(public.is_admin(), false) or public.sono_capo_di(p_squadra)) then
    raise exception 'Solo il primo coach della squadra può approvare gli altri coach';
  end if;
  if not exists (select 1 from coach_squadra where squadra_id = p_squadra and coach_id = p_coach and stato = 'in_attesa') then
    raise exception 'Nessuna richiesta in attesa da questo coach';
  end if;
  select nome into v_nome from squadre where id = p_squadra;
  if not p_accetta then
    delete from coach_squadra where squadra_id = p_squadra and coach_id = p_coach;
    perform crea_notifica(p_coach, 'coach_squadra', 'Richiesta non accettata',
      'Il primo coach di ' || coalesce(v_nome, 'questa squadra') || ' non ha accettato la richiesta.', '/dashboard', 'coach_no:' || p_squadra);
    return;
  end if;
  if exists (select 1 from squadre s where s.coach_id = p_coach and s.id <> p_squadra
             and exists (select 1 from profiles p where p.squadra_id = s.id and p.id <> p_coach and p.eliminato_il is null)) then
    raise exception 'Questo coach ha già una squadra con atleti: serve l''amministratore';
  end if;
  update coach_squadra set stato = 'approvato', approvato_il = now() where squadra_id = p_squadra and coach_id = p_coach;
  -- le altre sue richieste in attesa non servono più
  delete from coach_squadra where coach_id = p_coach and squadra_id <> p_squadra and stato = 'in_attesa';
  update profiles set squadra_id = p_squadra, role = case when role = 'admin' then 'admin' else 'coach' end where id = p_coach;
  begin
    delete from squadre s where s.coach_id = p_coach and s.id <> p_squadra
      and not exists (select 1 from profiles p where p.squadra_id = s.id)
      and not exists (select 1 from allenamenti_squadra a where a.squadra_id = s.id);
  exception when others then null;
  end;
  update squadre set coach_id = null where coach_id = p_coach and id <> p_squadra;
  perform crea_notifica(p_coach, 'coach_squadra', 'Sei coach di ' || coalesce(v_nome, 'una squadra'),
    'Il primo coach ti ha approvato: ora vedi gli atleti e puoi scrivere gli allenamenti.', '/dashboard', 'coach_ok:' || p_squadra);
end $$;
