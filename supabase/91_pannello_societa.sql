-- ============================================
-- Migrazione 91: Pannello, la società si crea in un passaggio (Antonio, 25/12/2026)
-- Nome, squadre, capo e piano insieme; tornano il codice per entrare e i codici titolare.
-- Va eseguita dopo la 89 e la 90. Si può rieseguire.
-- ============================================

-- "Avanzato gratis" acceso o spento per una società
create or replace function public.admin_societa_omaggio(p_societa uuid, p_attivo boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Solo l''amministratore'; end if;
  if p_attivo then
    update societa set omaggio_dal = coalesce(omaggio_dal, (now() at time zone 'Europe/Rome')::date) where id = p_societa;
    perform rinnova_omaggi();
  else
    update societa set omaggio_dal = null where id = p_societa;
    update acquisti set attivo = false where societa_id = p_societa and abbonamento = 'omaggio';
  end if;
end $$;
revoke all on function public.admin_societa_omaggio(uuid, boolean) from public, anon;
grant execute on function public.admin_societa_omaggio(uuid, boolean) to authenticated;

-- se riacceso nello stesso anno, la riga spenta torna attiva
create or replace function public.rinnova_omaggi(p_oggi date default (now() at time zone 'Europe/Rome')::date)
returns integer language plpgsql security definer set search_path = public as $$
declare v_quanti integer;
begin
  insert into acquisti (sessione, tipo, piano, importo, abbonamento, persona_id, societa_id, prova, creato_il, usato_il)
  select 'cs_omaggio_' || replace(s.id::text, '-', '') || '_' || extract(year from p_oggi)::int,
    'piano', 'avanzato', 0, 'omaggio', s.capo_id, s.id, false, now(), now()
  from societa s where s.omaggio_dal <= p_oggi
  on conflict (sessione) do update set attivo = true where not acquisti.attivo;
  get diagnostics v_quanti = row_count;
  return v_quanti;
end $$;
revoke all on function public.rinnova_omaggi(date) from public, anon, authenticated;

create or replace function public.admin_crea_societa(p_nome text, p_squadre text[], p_capo uuid default null, p_omaggio boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_societa uuid; v_squadra uuid; v_nome text; v_lista jsonb := '[]'::jsonb;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Solo l''amministratore'; end if;
  v_societa := admin_salva_societa(null, p_nome, p_capo);
  foreach v_nome in array coalesce(p_squadre, '{}') loop
    continue when trim(coalesce(v_nome, '')) = '';
    v_squadra := admin_crea_squadra(trim(v_nome), null);
    perform admin_gruppo_societa(v_squadra, v_societa);
    v_lista := v_lista || jsonb_build_object('nome', trim(v_nome), 'codice_titolare', admin_codice_titolare(v_squadra));
  end loop;
  if p_omaggio then perform admin_societa_omaggio(v_societa, true); end if;
  return jsonb_build_object('id', v_societa, 'squadre', v_lista,
    'codice', (select codice from admin_codici_societa() c where c.societa_id = v_societa));
end $$;
revoke all on function public.admin_crea_societa(text, text[], uuid, boolean) from public, anon;
grant execute on function public.admin_crea_societa(text, text[], uuid, boolean) to authenticated;

-- il piano di ogni società, per il Pannello
create or replace function public.admin_piani_societa()
returns table (societa_id uuid, omaggio_dal date, piano text) language sql stable security definer set search_path = public as $$
  select s.id, s.omaggio_dal, (select a.piano from acquisti a
    where a.societa_id = s.id and a.attivo and a.usato_il is not null
    order by squadre_del_piano(a.piano) desc limit 1)
  from societa s where coalesce(public.is_admin(), false)
$$;
revoke all on function public.admin_piani_societa() from public, anon;
grant execute on function public.admin_piani_societa() to authenticated;
