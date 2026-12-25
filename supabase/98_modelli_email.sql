-- ============================================
-- Migrazione 98: modelli email del Pannello (25/12/2026)
-- Solo l'amministratore. Qui si scrivono e si tengono: l'invio arriverà con un servizio email.
-- Si può rieseguire. Va eseguita dopo la 97 e prima dell'app.
-- ============================================

create table if not exists public.modelli_email (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 1 and 80),
  oggetto text not null default '' check (length(oggetto) <= 150),
  testo text not null default '' check (length(testo) <= 5000),
  bottone text not null default '' check (length(bottone) <= 40),
  aggiornato_il timestamptz not null default now()
);
alter table public.modelli_email enable row level security;
revoke all on public.modelli_email from anon;
grant select, insert, update, delete on public.modelli_email to authenticated;
drop policy if exists "modelli email admin" on public.modelli_email;
create policy "modelli email admin" on public.modelli_email for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- i primi cinque, solo se non ce n'è nessuno
insert into public.modelli_email (nome, oggetto, testo, bottone)
select * from (values
  ('Benvenuto', 'Benvenuto in SwimLine4, {{nome}}', E'Ciao {{nome}},\n\nil tuo account è pronto. Da qui vedi allenamenti, presenze e gare di {{societa}}.\n\nCi vediamo in vasca!', 'Apri SwimLine4'),
  ('Codice per entrare', 'Il codice di {{societa}}', E'Ciao {{nome}},\n\nper entrare in {{societa}} apri SwimLine4, registrati e scrivi questo codice:\n\n{{codice}}\n\nPoi scegli il tuo gruppo.', 'Registrati'),
  ('Certificato in scadenza', 'Il certificato medico scade il {{scadenza}}', E'Ciao {{nome}},\n\nil certificato medico scade il {{scadenza}}. Porta quello nuovo al coach prima di quella data, così continui ad allenarti.', ''),
  ('Pagamento ricevuto', 'Piano {{piano}} attivo per {{societa}}', E'Ciao {{nome}},\n\nabbiamo ricevuto il pagamento: il piano {{piano}} di {{societa}} è attivo.\n\nGrazie di essere con noi.', 'Apri SwimLine4'),
  ('Problema risolto', 'Abbiamo risolto il tuo problema', E'Ciao {{nome}},\n\nil problema che ci hai segnalato è risolto. Se lo vedi ancora, scrivicelo dal Profilo: lo guardiamo subito.', 'Controlla')
) as v
where not exists (select 1 from public.modelli_email);

-- ---------- invio di un modello: per ora arriva come notifica nell'app ----------
create table if not exists public.invii_modello (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  oggetto text not null,
  societa_id uuid references public.societa(id) on delete cascade,
  a text not null,
  persone integer not null,
  creato_il timestamptz not null default now()
);
alter table public.invii_modello enable row level security;
revoke all on public.invii_modello from anon, authenticated;

create or replace function public.admin_invia_modello(p_modello uuid, p_societa uuid, p_a text)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare m modelli_email; v_id uuid := gen_random_uuid(); r record; v_ogg text; v_testo text; n integer := 0;
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Non autorizzato'; end if;
  select * into m from modelli_email where id = p_modello;
  if m.id is null then raise exception 'Modello non trovato'; end if;
  if p_a is null or p_a not in ('tutti', 'atleti', 'genitori', 'coach', 'capi') then raise exception 'Scegli a chi mandarlo'; end if;
  if trim(m.oggetto) = '' or trim(m.testo) = '' then raise exception 'Scrivi oggetto e messaggio'; end if;
  if length(m.testo) > 2000 then raise exception 'Per mandarlo il messaggio deve stare in 2000 lettere'; end if;

  for r in
    with gente as (
      select p.id, p.nome, p.role, p.squadra_id from profiles p where p.eliminato_il is null
    ), legami as (
      -- atleti, coach e genitori con la loro squadra
      select g.id, g.nome, case when g.role = 'admin' then 'atleti' when g.role = 'atleta' then 'atleti' when g.role = 'genitore' then 'genitori' else 'coach' end as ruolo, g.squadra_id from gente g
      union all
      select g.id, g.nome, 'genitori', f.squadra_id from genitori_figli x join gente g on g.id = x.genitore_id join gente f on f.id = x.atleta_id where x.stato = 'approvato'
      union all
      select g.id, g.nome, 'coach', s.id from squadre s join gente g on g.id = s.coach_id
    ), tutti as (
      select l.id, l.nome, l.ruolo, s.societa_id, s.nome as gruppo from legami l left join squadre s on s.id = l.squadra_id
      union all
      select g.id, g.nome, 'capi', so.id, null from societa so join gente g on g.id = so.capo_id
    )
    select distinct on (t.id) t.id, t.nome, t.gruppo, so.nome as societa,
      substr(c.codice, 1, 4) || '-' || substr(c.codice, 5) as codice,
      to_char(rif.certificato_scadenza, 'DD/MM/YYYY') as scadenza,
      initcap(coalesce(so.piano_manuale, public.piano_pagato(so.id), 'free')) as piano
    from tutti t
    left join societa so on so.id = t.societa_id
    left join codici_ingresso c on c.societa_id = t.societa_id
    left join atleta_riferimenti rif on rif.atleta_id = t.id
    where (p_societa is null or t.societa_id = p_societa)
      and (p_a = 'tutti' or t.ruolo = p_a)
      and t.id <> auth.uid()
    order by t.id, so.nome nulls last, t.gruppo nulls last
  loop
    v_ogg := m.oggetto; v_testo := m.testo;
    -- chi non ha il dato che il modello chiede viene saltato
    continue when (m.oggetto || m.testo) like '%{{scadenza}}%' and r.scadenza is null;
    continue when (m.oggetto || m.testo) like '%{{codice}}%' and r.codice is null;
    continue when (m.oggetto || m.testo) like '%{{societa}}%' and r.societa is null;
    continue when (m.oggetto || m.testo) like '%{{gruppo}}%' and r.gruppo is null;
    v_ogg := replace(replace(replace(replace(replace(replace(v_ogg, '{{nome}}', coalesce(r.nome, '')), '{{societa}}', coalesce(r.societa, '')), '{{gruppo}}', coalesce(r.gruppo, '')), '{{codice}}', coalesce(r.codice, '')), '{{scadenza}}', coalesce(r.scadenza, '')), '{{piano}}', r.piano);
    v_testo := replace(replace(replace(replace(replace(replace(v_testo, '{{nome}}', coalesce(r.nome, '')), '{{societa}}', coalesce(r.societa, '')), '{{gruppo}}', coalesce(r.gruppo, '')), '{{codice}}', coalesce(r.codice, '')), '{{scadenza}}', coalesce(r.scadenza, '')), '{{piano}}', r.piano);
    perform crea_notifica(r.id, 'avviso', v_ogg, v_testo, '/notifiche', 'invio:' || v_id);
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Non c''è nessuno a cui mandarlo'; end if;
  insert into invii_modello (id, nome, oggetto, societa_id, a, persone) values (v_id, m.nome, m.oggetto, p_societa, p_a, n);
  return n;
end $$;

create or replace function public.admin_invii(p_societa uuid default null)
returns table (id uuid, nome text, oggetto text, societa_id uuid, a text, persone integer, lette bigint, creato_il timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select i.id, i.nome, i.oggetto, i.societa_id, i.a, i.persone,
    (select count(*) from notifiche n where n.chiave = 'invio:' || i.id and n.letta), i.creato_il
  from invii_modello i
  where coalesce(public.is_admin(), false) and (p_societa is null or i.societa_id = p_societa)
  order by i.creato_il desc limit 30
$$;
revoke all on function public.admin_invia_modello(uuid, uuid, text), public.admin_invii(uuid) from public, anon;
grant execute on function public.admin_invia_modello(uuid, uuid, text), public.admin_invii(uuid) to authenticated;
