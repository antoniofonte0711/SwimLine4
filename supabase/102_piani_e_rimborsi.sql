-- ============================================
-- Migrazione 102: pagamento creato dal server, rimborsi e differenze vere tra i piani (28/12/2026)
-- - "acquisti" ricorda il cliente di Stripe, le condizioni accettate, il rimborso e la disdetta
-- - un acquisto rimborsato per intero smette di funzionare subito; chi ha comprato può recedere entro 14 giorni
-- - ogni piano accende le sue funzioni e ha il suo numero di atleti
-- Le squadre che esistono già NON perdono niente: un piano può solo aggiungere, e se finisce si torna a com'era prima.
-- Le squadre create dall'admin dal Pannello restano come oggi, finché non hanno un piano.
-- Si può rieseguire. Va eseguita dopo la 101 e PRIMA delle funzioni "compra" e "pagamenti" e dell'app.
-- ============================================

-- ---------- 1) Acquisti ----------
alter table public.acquisti add column if not exists cliente text;              -- cus_... di Stripe: serve a riconoscere il rimborso
alter table public.acquisti add column if not exists condizioni text;           -- versione delle condizioni accettate con la spunta
alter table public.acquisti add column if not exists rimborso_chiesto_il timestamptz;
alter table public.acquisti add column if not exists rimborsato_il timestamptz;
alter table public.acquisti add column if not exists rinnovo_spento_il timestamptz;
create index if not exists acquisti_cliente on public.acquisti (cliente);

-- "verifica" = il pagamento da 0,50 € con cui l'admin prova che i soldi veri arrivano. Non attiva niente
alter table public.acquisti drop constraint if exists acquisti_tipo_check;
alter table public.acquisti add constraint acquisti_tipo_check check (tipo in ('piano', 'consulenza', 'verifica'));
alter table public.acquisti drop constraint if exists acquisti_check;
alter table public.acquisti add constraint acquisti_check check (
  (tipo = 'piano' and piano is not null and ore is null) or (tipo = 'consulenza' and ore is not null and piano is null)
  or (tipo = 'verifica' and ore is null and piano is null));

create or replace function public.nome_acquisto(a public.acquisti)
returns text language sql immutable set search_path = public as $$
  select case a.tipo when 'piano' then 'Piano ' || initcap(a.piano) when 'verifica' then 'Pagamento di verifica'
    else 'Consulenza, ' || a.ore || case when a.ore = 1 then ' ora' else ' ore' end end
    || ' · ' || replace(trim(to_char(a.importo / 100.0, 'FM999990.00')), '.', ',') || ' € · ' || coalesce(a.email, 'senza email')
$$;
revoke all on function public.nome_acquisto(public.acquisti) from public, anon, authenticated;

create or replace function public.registra_acquisto(p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_persona uuid; a acquisti;
begin
  -- chi ha comprato da dentro l'app: il suo id viaggia nel pagamento (client_reference_id)
  select id into v_persona from profiles where id::text = p->>'persona' and eliminato_il is null;
  insert into acquisti (sessione, tipo, piano, ore, importo, email, abbonamento, persona_id, prova, cliente, condizioni)
  values (p->>'sessione', p->>'tipo', p->>'piano', (p->>'ore')::smallint, (p->>'importo')::integer,
    lower(p->>'email'), p->>'abbonamento', v_persona, coalesce((p->>'prova')::boolean, true), p->>'cliente', p->>'condizioni')
  on conflict (sessione) do nothing returning * into a;
  if a.sessione is null then return; end if; -- Stripe può mandare due volte lo stesso avviso
  perform avvisa_admin_acquisto(case when a.prova then 'Acquisto di prova' else 'Nuovo acquisto' end, nome_acquisto(a), 'acquisto:' || a.sessione);
end $$;
revoke all on function public.registra_acquisto(jsonb) from public, anon, authenticated;
grant execute on function public.registra_acquisto(jsonb) to service_role;

-- Rimborso intero: l'acquisto si spegne. Restituisce gli abbonamenti da chiudere in Stripe, altrimenti l'anno dopo
-- si pagherebbe ancora. Se l'avviso arriva due volte li restituisce di nuovo: così un tentativo fallito si ripete.
-- Un cliente sconosciuto (Fonte incassa sullo stesso conto Stripe) non fa niente.
create or replace function public.rimborsa_acquisto(p_cliente text, p_prova boolean)
returns setof text language plpgsql security definer set search_path = public as $$
declare a acquisti;
begin
  if coalesce(p_cliente, '') = '' then return; end if;
  for a in update acquisti set attivo = false, rimborsato_il = now()
    where cliente = p_cliente and prova = coalesce(p_prova, true) and rimborsato_il is null returning * loop
    perform avvisa_admin_acquisto('Rimborso fatto', nome_acquisto(a), 'rimborsato:' || a.sessione);
    if a.persona_id is not null and a.tipo = 'piano' then
      perform crea_notifica(a.persona_id, 'acquisto', 'Rimborso fatto', 'Il piano ' || initcap(a.piano) || ' è chiuso e non si rinnova. I soldi tornano sul metodo con cui hai pagato.',
        '/profilo', 'rimborsato:' || a.sessione);
    end if;
  end loop;
  return query select x.abbonamento from acquisti x
    where x.cliente = p_cliente and x.prova = coalesce(p_prova, true) and x.rimborsato_il is not null and x.abbonamento like 'sub\_%';
end $$;
revoke all on function public.rimborsa_acquisto(text, boolean) from public, anon, authenticated;
grant execute on function public.rimborsa_acquisto(text, boolean) to service_role;

-- "Recedi e chiedi il rimborso": entro 14 giorni, senza spiegazioni. I soldi li restituisce l'admin da Stripe
create or replace function public.chiedi_rimborso(p_sessione text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare a acquisti;
begin
  select * into a from acquisti where sessione = p_sessione and persona_id = auth.uid() and tipo = 'piano' for update;
  if a.sessione is null then raise exception 'Acquisto non trovato'; end if;
  if a.rimborsato_il is not null then raise exception 'Questo acquisto è già stato rimborsato'; end if;
  if a.rimborso_chiesto_il is not null then return a.rimborso_chiesto_il; end if;
  if a.creato_il < now() - interval '14 days' then raise exception 'Sono passati più di 14 giorni: puoi disdire il rinnovo'; end if;
  update acquisti set rimborso_chiesto_il = now() where sessione = a.sessione;
  perform avvisa_admin_acquisto('Rimborso da fare', nome_acquisto(a) || '. Apri Stripe e rimborsa tutto l''importo.', 'rimborso:' || a.sessione);
  perform crea_notifica(a.persona_id, 'acquisto', 'Richiesta di rimborso ricevuta',
    'Piano ' || initcap(a.piano) || ', ' || to_char(now() at time zone 'Europe/Rome', 'DD/MM/YYYY "alle" HH24:MI') || '. I soldi tornano sul metodo con cui hai pagato.',
    '/profilo', 'rimborso_chiesto:' || a.sessione);
  return now();
end $$;
revoke all on function public.chiedi_rimborso(text) from public, anon;
grant execute on function public.chiedi_rimborso(text) to authenticated;

-- Freno della funzione "compra": al massimo 10 pagamenti aperti l'ora dallo stesso indirizzo
create or replace function public.posso_comprare(p_chi text)
returns boolean language sql security definer set search_path = public as $$
  select not troppo_spesso('compra:' || md5(coalesce(p_chi, '')), 10, interval '1 hour')
$$;
revoke all on function public.posso_comprare(text) from public, anon, authenticated;
grant execute on function public.posso_comprare(text) to service_role;

create or replace function public.stato_acquisto(p_sessione text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('tipo', tipo, 'piano', piano, 'ore', ore, 'usato', usato_il is not null,
    'email', case when usato_il is null then email end, 'rimborsato', rimborsato_il is not null, 'attivo', attivo)
  from acquisti where sessione = p_sessione
$$;
revoke all on function public.stato_acquisto(text) from public;
grant execute on function public.stato_acquisto(text) to anon, authenticated;

-- ---------- 2) Cosa accende ogni piano ----------
create or replace function public.livello_piano(p_piano text)
returns integer language sql immutable set search_path = public as $$
  select case p_piano when 'avanzato' then 3 when 'intermedio' then 2 when 'base' then 1 else 0 end
$$;

-- Le chiavi sono gli interruttori del Pannello (src/lib/regole.js); il numero è il primo piano che le comprende.
-- L'analisi video è in prova: resta all'admin, squadra per squadra
create or replace function public.funzioni_dei_piani()
returns table (chiave text, livello integer) language sql immutable set search_path = public as $$
  values ('c_progressi', 1), ('a_progressi', 1), ('g_progressi', 1), ('a_fuori_piano', 1),
    ('c_previsioni', 2), ('c_riepilogo', 2), ('a_riepilogo', 2), ('c_record', 2), ('a_record', 2), ('g_record', 2),
    ('c_lavori', 3)
$$;

create or replace function public.atleti_del_piano(p_piano text)
returns integer language sql immutable set search_path = public as $$
  select case livello_piano(p_piano) when 3 then null when 0 then 15 else 25 end
$$;

-- Le squadre seguite dal piano. Una squadra che qui non c'è funziona come prima della 102
create table if not exists public.piani_squadra (
  squadra_id uuid primary key references public.squadre(id) on delete cascade,
  piano text not null default 'free' check (piano in ('free', 'base', 'intermedio', 'avanzato')),
  prima jsonb not null default '{}'::jsonb, -- cosa era acceso senza piano: quando il piano finisce si torna qui
  nuova boolean not null default false,      -- nata con i piani: vale anche il numero massimo di atleti
  aggiornato timestamptz not null default now()
);
alter table public.piani_squadra enable row level security;
revoke all on public.piani_squadra from public, anon, authenticated;

-- Il piano che vale adesso per una squadra: quello della società (scelto dall'admin o pagato), altrimenti il suo
create or replace function public.piano_squadra(p_squadra uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(
    (select coalesce(s.piano_manuale, piano_pagato(s.id)) from squadre q join societa s on s.id = q.societa_id where q.id = p_squadra),
    (select a.piano from acquisti a where a.squadra_id = p_squadra and a.tipo = 'piano' and a.attivo and a.usato_il is not null
      order by livello_piano(a.piano) desc limit 1),
    'free')
$$;
revoke all on function public.piano_squadra(uuid) from public, anon, authenticated;

create or replace function public.applica_piano(p_squadra uuid, p_nuova boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare v piani_squadra; v_piano text := piano_squadra(p_squadra); v_permessi jsonb; v_coach jsonb;
begin
  if not exists (select 1 from squadre where id = p_squadra) then return; end if;
  select * into v from piani_squadra where squadra_id = p_squadra for update;
  if v.squadra_id is null then
    if v_piano = 'free' and not p_nuova then return; end if; -- senza piano non si tocca niente
    insert into impostazioni_squadra (squadra_id) values (p_squadra) on conflict do nothing;
    insert into piani_squadra (squadra_id, nuova, prima)
    select p_squadra, p_nuova, jsonb_object_agg(f.chiave, not p_nuova and coalesce((i.permessi ->> f.chiave)::boolean, true))
    from funzioni_dei_piani() f cross join impostazioni_squadra i where i.squadra_id = p_squadra
    returning * into v;
  end if;

  select i.permessi || (select jsonb_object_agg(f.chiave, f.livello <= livello_piano(v_piano) or coalesce((v.prima ->> f.chiave)::boolean, false)) from funzioni_dei_piani() f),
    -- ciò che il piano aggiunge si vede subito, anche se la squadra era partita con l'extra spento (79): poi il coach può spegnerlo
    i.permessi_coach - array(select f.chiave from funzioni_dei_piani() f where f.livello <= livello_piano(v_piano) and f.livello > livello_piano(v.piano))
  into v_permessi, v_coach from impostazioni_squadra i where i.squadra_id = p_squadra;
  update impostazioni_squadra set permessi = v_permessi, permessi_coach = v_coach, aggiornato = now() where squadra_id = p_squadra;
  update piani_squadra set piano = v_piano, aggiornato = now() where squadra_id = p_squadra;
end $$;
revoke all on function public.applica_piano(uuid, boolean) from public, anon, authenticated;

-- Attivazione, fine, rimborso
create or replace function public.trg_piano_da_acquisto()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- l'Avanzato gratis (89) nasce da una scelta dell'admin: non cambia da solo le squadre
  if new.tipo = 'piano' and new.usato_il is not null and new.abbonamento is distinct from 'omaggio' then
    perform applica_piano(q.id) from squadre q
      -- anche le altre squadre della società: il piano di una vale per tutte (piano_pagato, 95)
      where q.id = new.squadra_id or q.societa_id in (new.societa_id, (select s.societa_id from squadre s where s.id = new.squadra_id));
  end if;
  return null;
end $$;
revoke all on function public.trg_piano_da_acquisto() from public, anon, authenticated;
drop trigger if exists piano_da_acquisto on public.acquisti;
create trigger piano_da_acquisto after insert or update of attivo, usato_il, squadra_id, societa_id on public.acquisti
  for each row execute function public.trg_piano_da_acquisto();

-- Il piano scelto a mano dall'admin
create or replace function public.trg_piano_da_societa()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform applica_piano(q.id) from squadre q where q.societa_id = new.id;
  return null;
end $$;
revoke all on function public.trg_piano_da_societa() from public, anon, authenticated;
drop trigger if exists piano_da_societa on public.societa;
create trigger piano_da_societa after update of piano_manuale on public.societa
  for each row when (new.piano_manuale is distinct from old.piano_manuale) execute function public.trg_piano_da_societa();

-- Le squadre che un coach o un capo si crea da solo. Il nome del trigger viene dopo "squadra_essenziali" (79): prima quello, poi questo
create or replace function public.trg_squadra_piano()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(is_admin(), false) and auth.uid() is not null then perform applica_piano(new.id, true); end if;
  return null;
end $$;
revoke all on function public.trg_squadra_piano() from public, anon, authenticated;
drop trigger if exists squadra_piano on public.squadre;
create trigger squadra_piano after insert on public.squadre
  for each row execute function public.trg_squadra_piano();

-- Numero di atleti: si controlla solo quando ne entra uno. Chi c'è già resta, anche se il piano scende
create or replace function public.trg_posto_atleta()
returns trigger language plpgsql security definer set search_path = public as $$
declare v piani_squadra; v_massimo integer;
begin
  select * into v from piani_squadra where squadra_id = new.squadra_id and nuova for update; -- due ingressi insieme non superano il limite
  v_massimo := atleti_del_piano(v.piano);
  if v.squadra_id is null or v_massimo is null or coalesce(is_admin(), false) then return new; end if;
  if (select count(*) from profiles where squadra_id = new.squadra_id and role = 'atleta' and eliminato_il is null and id <> new.id) >= v_massimo then
    raise exception 'Il piano % di questa squadra arriva a % atleti: per aggiungerne altri serve un piano più grande', initcap(v.piano), v_massimo;
  end if;
  return new;
end $$;
revoke all on function public.trg_posto_atleta() from public, anon, authenticated;
drop trigger if exists posto_atleta on public.profiles;
create trigger posto_atleta before update of squadra_id on public.profiles
  for each row when (new.squadra_id is not null and new.squadra_id is distinct from old.squadra_id and new.role = 'atleta')
  execute function public.trg_posto_atleta();

-- ---------- 3) Copia notturna ----------
do $$
declare d text;
begin
  if to_regprocedure('copie.fai_copia()') is null then return; end if;
  select pg_get_functiondef('copie.fai_copia()'::regprocedure) into d;
  if position('''piani_squadra''' in d) = 0 and position('''gare_commenti''' in d) > 0 then
    execute replace(d, '''gare_commenti''', '''gare_commenti'', ''piani_squadra''');
  end if;
end $$;
