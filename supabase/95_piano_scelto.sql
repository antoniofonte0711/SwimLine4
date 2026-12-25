-- ============================================
-- Migrazione 95: il piano di una società segue il pagamento, oppure lo sceglie l'admin (25/12/2026)
-- societa.piano_manuale vuoto = automatico (quello comprato). Scritto = vale quello, qualunque sia il pagamento.
-- Si può rieseguire. Va eseguita dopo la 94 e prima dell'app.
-- ============================================

alter table public.societa add column if not exists piano_manuale text; -- l'app non può scriverla: societa non ha policy di scrittura
alter table public.societa drop constraint if exists societa_piano_manuale_check;
alter table public.societa add constraint societa_piano_manuale_check check (piano_manuale in ('free', 'base', 'intermedio', 'avanzato'));

-- chi ha già l'Avanzato gratis resta così
update public.societa set piano_manuale = 'avanzato' where omaggio_dal is not null and piano_manuale is null;

-- il piano più alto tra quelli comprati e ancora attivi, dalla società o da una sua squadra
create or replace function public.piano_pagato(p_societa uuid)
returns text language sql stable security definer set search_path = public as $$
  select a.piano from acquisti a
  where a.tipo = 'piano' and a.attivo and a.usato_il is not null and a.abbonamento is distinct from 'omaggio'
    and (a.societa_id = p_societa or a.squadra_id in (select id from squadre where societa_id = p_societa))
  order by case a.piano when 'avanzato' then 3 when 'intermedio' then 2 else 1 end desc limit 1
$$;
revoke all on function public.piano_pagato(uuid) from public, anon, authenticated;

create or replace function public.mia_societa_pagata()
returns table(id uuid, massimo integer) language sql stable security definer set search_path = public as $$
  select s.id, squadre_del_piano(coalesce(s.piano_manuale, piano_pagato(s.id))) from societa s
  where s.capo_id = auth.uid() and coalesce(s.piano_manuale, piano_pagato(s.id)) is not null
  order by 2 desc limit 1
$$;
revoke all on function public.mia_societa_pagata() from public, anon, authenticated;

-- la scelta dal Pannello. p_piano vuoto = torna automatico
create or replace function public.admin_societa_piano(p_societa uuid, p_piano text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Solo l''amministratore'; end if;
  update societa set piano_manuale = p_piano where id = p_societa;
  if not found then raise exception 'Società non trovata'; end if;
  -- cambiato piano: finisce anche la riga annuale di 0 € dell'Avanzato gratis
  if p_piano is distinct from 'avanzato' then
    update societa set omaggio_dal = null where id = p_societa;
    update acquisti set attivo = false where societa_id = p_societa and abbonamento = 'omaggio';
  end if;
end $$;
revoke all on function public.admin_societa_piano(uuid, text) from public, anon;
grant execute on function public.admin_societa_piano(uuid, text) to authenticated;

-- "Avanzato gratis" alla creazione di una società (migrazione 91): ora è anche il piano scelto
create or replace function public.admin_societa_omaggio(p_societa uuid, p_attivo boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.is_admin(), false) then raise exception 'Solo l''amministratore'; end if;
  if p_attivo then
    update societa set piano_manuale = 'avanzato', omaggio_dal = coalesce(omaggio_dal, (now() at time zone 'Europe/Rome')::date) where id = p_societa;
    perform rinnova_omaggi();
  else
    perform admin_societa_piano(p_societa, null);
  end if;
end $$;
revoke all on function public.admin_societa_omaggio(uuid, boolean) from public, anon;
grant execute on function public.admin_societa_omaggio(uuid, boolean) to authenticated;

drop function if exists public.admin_piani_societa();
create function public.admin_piani_societa()
returns table (societa_id uuid, omaggio_dal date, manuale text, pagato text) language sql stable security definer set search_path = public as $$
  select s.id, s.omaggio_dal, s.piano_manuale, piano_pagato(s.id) from societa s where coalesce(public.is_admin(), false)
$$;
revoke all on function public.admin_piani_societa() from public, anon;
grant execute on function public.admin_piani_societa() to authenticated;
