-- ============================================
-- SwimLine4 — 77: "potresti entrare ai Regionali" — 13 dicembre 2026
-- Regolamento FIN Lombardia 2026/27: ai Regionali di categoria entrano i primi N tempi iscritti (N cambia per
-- gara, categoria ed eta'). N non si sa in anticipo come tempo: si STIMA dai risultati dei Regionali invernali
-- 2026 (nuoto.ficr.it, manifestazioni 67/10574, 10580, 10581). Qui ci sono solo tempi, nessun nome.
--   dentro = terzultimo tempo nuotato (gli ultimi due spesso sono gare andate male); quasi = entro l'1% in piu'
-- Contano solo i tempi ufficiali FIN (piazzamento scritto dal sistema, non UISP), vasca 25,
-- dal 01/10/2026 al 14/02/2027. Solo squadre lombarde. Avvisi fino al 18/02/2027 (chiusura iscrizioni).
-- Avviso: "dentro" ad atleta e allenatori, "quasi" solo agli allenatori. Una volta sola per gara.
-- Si puo' rieseguire. La stagione prossima: nuove righe in soglie_regionali e nuove date nella funzione.
-- ============================================

create table if not exists public.soglie_regionali (
  stagione integer not null,            -- anno in cui si disputano (2027)
  sesso text not null check (sesso in ('M', 'F')),
  distanza integer not null,
  stile text not null,
  gruppo text not null,                 -- Ragazzi/Juniores: l'eta' ('14'); altrimenti la categoria
  posti integer not null,
  partenti_2026 integer not null,
  dentro numeric(7,2) not null,         -- secondi
  quasi numeric(7,2) not null,
  primary key (stagione, sesso, distanza, stile, gruppo)
);
alter table public.soglie_regionali enable row level security;
revoke all on public.soglie_regionali from anon, authenticated;

insert into public.soglie_regionali (stagione, sesso, distanza, stile, gruppo, posti, partenti_2026, dentro, quasi) values
  (2027,'F',50,'Dorso','Cadetti',16,19,30.68,30.99),
  (2027,'F',50,'Dorso','15',24,24,32.55,32.88),
  (2027,'F',50,'Dorso','16',24,22,32.65,32.98),
  (2027,'F',50,'Dorso','13',24,24,35.17,35.52),
  (2027,'F',50,'Dorso','14',24,22,33.43,33.76),
  (2027,'F',50,'Dorso','Seniores',16,19,31.40,31.71),
  (2027,'F',50,'Farfalla','Cadetti',16,23,29.74,30.04),
  (2027,'F',50,'Farfalla','15',24,23,31.14,31.45),
  (2027,'F',50,'Farfalla','16',24,25,30.54,30.85),
  (2027,'F',50,'Farfalla','13',24,24,32.29,32.61),
  (2027,'F',50,'Farfalla','14',24,24,31.69,32.01),
  (2027,'F',50,'Farfalla','Seniores',16,23,29.48,29.77),
  (2027,'F',50,'Rana','Cadetti',16,16,34.94,35.29),
  (2027,'F',50,'Rana','15',24,24,36.75,37.12),
  (2027,'F',50,'Rana','16',24,23,35.95,36.31),
  (2027,'F',50,'Rana','13',24,24,38.61,39.00),
  (2027,'F',50,'Rana','14',24,25,37.12,37.49),
  (2027,'F',50,'Rana','Seniores',16,18,34.89,35.24),
  (2027,'F',50,'Stile libero','Cadetti',16,16,27.30,27.57),
  (2027,'F',50,'Stile libero','15',24,23,28.72,29.01),
  (2027,'F',50,'Stile libero','16',24,23,28.47,28.75),
  (2027,'F',50,'Stile libero','13',24,23,29.77,30.07),
  (2027,'F',50,'Stile libero','14',24,24,29.35,29.64),
  (2027,'F',50,'Stile libero','Seniores',16,20,27.60,27.88),
  (2027,'F',100,'Dorso','Cadetti',16,18,67.12,67.79),
  (2027,'F',100,'Dorso','15',24,23,71.00,71.71),
  (2027,'F',100,'Dorso','16',24,22,69.69,70.39),
  (2027,'F',100,'Dorso','13',24,23,73.38,74.11),
  (2027,'F',100,'Dorso','14',24,23,71.08,71.79),
  (2027,'F',100,'Dorso','Seniores',16,22,67.20,67.87),
  (2027,'F',100,'Farfalla','Cadetti',16,17,64.39,65.03),
  (2027,'F',100,'Farfalla','15',24,23,69.12,69.81),
  (2027,'F',100,'Farfalla','16',24,25,68.95,69.64),
  (2027,'F',100,'Farfalla','13',24,24,70.79,71.50),
  (2027,'F',100,'Farfalla','14',24,24,71.05,71.76),
  (2027,'F',100,'Farfalla','Seniores',16,23,65.56,66.22),
  (2027,'F',100,'Misti','Cadetti',8,8,65.25,65.90),
  (2027,'F',100,'Misti','Juniores',8,7,67.59,68.27),
  (2027,'F',100,'Misti','Ragazzi',8,8,71.41,72.12),
  (2027,'F',100,'Misti','Seniores',8,7,64.99,65.64),
  (2027,'F',100,'Rana','Cadetti',16,15,75.23,75.98),
  (2027,'F',100,'Rana','15',24,23,79.56,80.36),
  (2027,'F',100,'Rana','16',24,23,77.71,78.49),
  (2027,'F',100,'Rana','13',24,23,81.45,82.26),
  (2027,'F',100,'Rana','14',24,23,79.35,80.14),
  (2027,'F',100,'Rana','Seniores',16,23,75.90,76.66),
  (2027,'F',100,'Stile libero','Cadetti',16,17,58.15,58.73),
  (2027,'F',100,'Stile libero','15',24,24,62.74,63.37),
  (2027,'F',100,'Stile libero','16',24,22,61.58,62.20),
  (2027,'F',100,'Stile libero','13',24,24,65.24,65.89),
  (2027,'F',100,'Stile libero','14',24,22,63.58,64.22),
  (2027,'F',100,'Stile libero','Seniores',16,21,59.70,60.30),
  (2027,'F',200,'Dorso','Cadetti',16,15,141.55,142.97),
  (2027,'F',200,'Dorso','15',24,22,151.14,152.65),
  (2027,'F',200,'Dorso','16',24,22,152.11,153.63),
  (2027,'F',200,'Dorso','13',24,24,157.85,159.43),
  (2027,'F',200,'Dorso','14',24,22,153.22,154.75),
  (2027,'F',200,'Dorso','Seniores',16,18,146.79,148.26),
  (2027,'F',200,'Farfalla','Cadetti',16,17,144.08,145.52),
  (2027,'F',200,'Farfalla','15',24,23,158.56,160.15),
  (2027,'F',200,'Farfalla','16',24,23,156.26,157.82),
  (2027,'F',200,'Farfalla','13',24,24,162.33,163.95),
  (2027,'F',200,'Farfalla','14',24,24,164.37,166.01),
  (2027,'F',200,'Farfalla','Seniores',16,18,152.94,154.47),
  (2027,'F',200,'Misti','Cadetti',16,17,148.01,149.49),
  (2027,'F',200,'Misti','15',24,23,156.43,157.99),
  (2027,'F',200,'Misti','16',24,23,154.54,156.09),
  (2027,'F',200,'Misti','13',24,23,158.59,160.18),
  (2027,'F',200,'Misti','14',24,24,157.33,158.90),
  (2027,'F',200,'Misti','Seniores',16,21,153.37,154.90),
  (2027,'F',200,'Rana','Cadetti',16,17,164.86,166.51),
  (2027,'F',200,'Rana','15',24,24,172.87,174.60),
  (2027,'F',200,'Rana','16',24,22,172.76,174.49),
  (2027,'F',200,'Rana','13',24,24,177.62,179.40),
  (2027,'F',200,'Rana','14',24,22,174.84,176.59),
  (2027,'F',200,'Rana','Seniores',16,20,168.07,169.75),
  (2027,'F',200,'Stile libero','Cadetti',16,20,127.28,128.55),
  (2027,'F',200,'Stile libero','15',24,24,135.93,137.29),
  (2027,'F',200,'Stile libero','16',24,23,134.05,135.39),
  (2027,'F',200,'Stile libero','13',24,24,139.59,140.99),
  (2027,'F',200,'Stile libero','14',24,24,135.33,136.68),
  (2027,'F',200,'Stile libero','Seniores',16,29,128.84,130.13),
  (2027,'F',400,'Misti','Cadetti',12,12,311.16,314.27),
  (2027,'F',400,'Misti','15',12,12,315.10,318.25),
  (2027,'F',400,'Misti','16',12,11,309.93,313.03),
  (2027,'F',400,'Misti','13',16,14,324.65,327.90),
  (2027,'F',400,'Misti','14',16,15,328.07,331.35),
  (2027,'F',400,'Misti','Seniores',12,15,321.17,324.38),
  (2027,'F',400,'Stile libero','Cadetti',12,13,266.62,269.29),
  (2027,'F',400,'Stile libero','15',12,12,281.16,283.97),
  (2027,'F',400,'Stile libero','16',12,12,276.18,278.94),
  (2027,'F',400,'Stile libero','13',16,16,289.05,291.94),
  (2027,'F',400,'Stile libero','14',16,16,280.74,283.55),
  (2027,'F',400,'Stile libero','Seniores',12,16,277.50,280.28),
  (2027,'F',800,'Stile libero','Cadetti',8,8,554.46,560.00),
  (2027,'F',800,'Stile libero','15',10,10,565.39,571.04),
  (2027,'F',800,'Stile libero','16',10,10,563.87,569.51),
  (2027,'F',800,'Stile libero','13',12,12,600.42,606.42),
  (2027,'F',800,'Stile libero','14',12,12,563.86,569.50),
  (2027,'F',800,'Stile libero','Seniores',8,9,558.37,563.95),
  (2027,'F',1500,'Stile libero','Cadetti',8,8,1043.20,1053.63),
  (2027,'F',1500,'Stile libero','15',8,8,1097.41,1108.38),
  (2027,'F',1500,'Stile libero','16',8,8,1088.52,1099.41),
  (2027,'F',1500,'Stile libero','13',8,7,1147.20,1158.67),
  (2027,'F',1500,'Stile libero','14',8,7,1077.30,1088.07),
  (2027,'F',1500,'Stile libero','Seniores',8,7,1088.97,1099.86),
  (2027,'M',50,'Dorso','Cadetti',16,16,27.47,27.74),
  (2027,'M',50,'Dorso','17',24,23,29.65,29.95),
  (2027,'M',50,'Dorso','18',24,24,29.05,29.34),
  (2027,'M',50,'Dorso','14',24,19,31.53,31.85),
  (2027,'M',50,'Dorso','15',24,24,30.74,31.05),
  (2027,'M',50,'Dorso','16',24,24,30.17,30.47),
  (2027,'M',50,'Dorso','Seniores',16,15,27.56,27.84),
  (2027,'M',50,'Farfalla','Cadetti',16,16,25.58,25.84),
  (2027,'M',50,'Farfalla','17',24,24,27.18,27.45),
  (2027,'M',50,'Farfalla','18',24,25,27.05,27.32),
  (2027,'M',50,'Farfalla','14',24,23,30.45,30.75),
  (2027,'M',50,'Farfalla','15',24,24,28.63,28.92),
  (2027,'M',50,'Farfalla','16',24,24,28.27,28.55),
  (2027,'M',50,'Farfalla','Seniores',16,20,25.25,25.50),
  (2027,'M',50,'Rana','Cadetti',16,20,30.13,30.43),
  (2027,'M',50,'Rana','17',24,24,32.13,32.45),
  (2027,'M',50,'Rana','18',24,22,32.16,32.48),
  (2027,'M',50,'Rana','14',24,24,34.33,34.67),
  (2027,'M',50,'Rana','15',24,24,33.46,33.79),
  (2027,'M',50,'Rana','16',24,23,32.75,33.08),
  (2027,'M',50,'Rana','Seniores',16,13,29.59,29.89),
  (2027,'M',50,'Stile libero','Cadetti',16,16,23.58,23.82),
  (2027,'M',50,'Stile libero','17',24,24,25.07,25.32),
  (2027,'M',50,'Stile libero','18',24,25,24.71,24.96),
  (2027,'M',50,'Stile libero','14',24,24,27.33,27.60),
  (2027,'M',50,'Stile libero','15',24,24,26.35,26.61),
  (2027,'M',50,'Stile libero','16',24,24,25.58,25.84),
  (2027,'M',50,'Stile libero','Seniores',16,18,23.45,23.68),
  (2027,'M',100,'Dorso','Cadetti',16,16,59.60,60.20),
  (2027,'M',100,'Dorso','17',24,24,63.18,63.81),
  (2027,'M',100,'Dorso','18',24,25,62.17,62.79),
  (2027,'M',100,'Dorso','14',24,24,69.73,70.43),
  (2027,'M',100,'Dorso','15',24,24,63.56,64.20),
  (2027,'M',100,'Dorso','16',24,24,63.68,64.32),
  (2027,'M',100,'Dorso','Seniores',16,20,61.43,62.04),
  (2027,'M',100,'Farfalla','Cadetti',16,15,57.65,58.23),
  (2027,'M',100,'Farfalla','17',24,24,61.25,61.86),
  (2027,'M',100,'Farfalla','18',24,24,59.97,60.57),
  (2027,'M',100,'Farfalla','14',24,22,66.98,67.65),
  (2027,'M',100,'Farfalla','15',24,23,63.70,64.34),
  (2027,'M',100,'Farfalla','16',24,24,61.68,62.30),
  (2027,'M',100,'Farfalla','Seniores',16,20,57.91,58.49),
  (2027,'M',100,'Misti','Cadetti',8,7,60.28,60.88),
  (2027,'M',100,'Misti','Juniores',8,8,59.81,60.41),
  (2027,'M',100,'Misti','Ragazzi',8,8,62.38,63.00),
  (2027,'M',100,'Misti','Seniores',8,7,58.10,58.68),
  (2027,'M',100,'Rana','Cadetti',16,19,66.24,66.90),
  (2027,'M',100,'Rana','17',24,25,68.77,69.46),
  (2027,'M',100,'Rana','18',24,26,69.19,69.88),
  (2027,'M',100,'Rana','14',24,24,74.54,75.29),
  (2027,'M',100,'Rana','15',24,24,71.35,72.06),
  (2027,'M',100,'Rana','16',24,23,69.36,70.05),
  (2027,'M',100,'Rana','Seniores',16,16,64.93,65.58),
  (2027,'M',100,'Stile libero','Cadetti',16,15,52.92,53.45),
  (2027,'M',100,'Stile libero','17',24,23,54.95,55.50),
  (2027,'M',100,'Stile libero','18',24,25,54.63,55.18),
  (2027,'M',100,'Stile libero','14',24,20,59.63,60.23),
  (2027,'M',100,'Stile libero','15',24,23,57.46,58.03),
  (2027,'M',100,'Stile libero','16',24,22,55.15,55.70),
  (2027,'M',100,'Stile libero','Seniores',16,16,52.15,52.67),
  (2027,'M',200,'Dorso','Cadetti',16,16,131.89,133.21),
  (2027,'M',200,'Dorso','17',24,25,137.95,139.33),
  (2027,'M',200,'Dorso','18',24,25,139.98,141.38),
  (2027,'M',200,'Dorso','14',24,24,145.77,147.23),
  (2027,'M',200,'Dorso','15',24,24,139.17,140.56),
  (2027,'M',200,'Dorso','16',24,23,137.96,139.34),
  (2027,'M',200,'Dorso','Seniores',16,15,136.04,137.40),
  (2027,'M',200,'Farfalla','Cadetti',16,14,130.97,132.28),
  (2027,'M',200,'Farfalla','17',24,23,138.28,139.66),
  (2027,'M',200,'Farfalla','18',24,24,137.00,138.37),
  (2027,'M',200,'Farfalla','14',24,23,157.11,158.68),
  (2027,'M',200,'Farfalla','15',24,23,145.08,146.53),
  (2027,'M',200,'Farfalla','16',24,23,146.00,147.46),
  (2027,'M',200,'Farfalla','Seniores',16,14,135.61,136.97),
  (2027,'M',200,'Misti','Cadetti',16,18,135.19,136.54),
  (2027,'M',200,'Misti','17',24,24,139.68,141.08),
  (2027,'M',200,'Misti','18',24,25,137.54,138.92),
  (2027,'M',200,'Misti','14',24,24,148.10,149.58),
  (2027,'M',200,'Misti','15',24,23,141.00,142.41),
  (2027,'M',200,'Misti','16',24,24,140.79,142.20),
  (2027,'M',200,'Misti','Seniores',16,16,139.12,140.51),
  (2027,'M',200,'Rana','Cadetti',16,17,149.20,150.69),
  (2027,'M',200,'Rana','17',24,23,154.96,156.51),
  (2027,'M',200,'Rana','18',24,24,155.49,157.04),
  (2027,'M',200,'Rana','14',24,20,163.66,165.30),
  (2027,'M',200,'Rana','15',24,24,157.15,158.72),
  (2027,'M',200,'Rana','16',24,20,158.56,160.15),
  (2027,'M',200,'Rana','Seniores',16,13,154.71,156.26),
  (2027,'M',200,'Stile libero','Cadetti',16,18,115.69,116.85),
  (2027,'M',200,'Stile libero','17',24,24,119.82,121.02),
  (2027,'M',200,'Stile libero','18',24,25,119.08,120.27),
  (2027,'M',200,'Stile libero','14',24,23,131.53,132.85),
  (2027,'M',200,'Stile libero','15',24,24,125.93,127.19),
  (2027,'M',200,'Stile libero','16',24,22,121.09,122.30),
  (2027,'M',200,'Stile libero','Seniores',16,19,116.01,117.17),
  (2027,'M',400,'Misti','Cadetti',12,13,289.80,292.70),
  (2027,'M',400,'Misti','17',12,12,287.97,290.85),
  (2027,'M',400,'Misti','18',12,11,280.24,283.04),
  (2027,'M',400,'Misti','14',16,15,311.87,314.99),
  (2027,'M',400,'Misti','15',16,15,300.71,303.72),
  (2027,'M',400,'Misti','16',16,16,286.91,289.78),
  (2027,'M',400,'Misti','Seniores',12,10,278.84,281.63),
  (2027,'M',400,'Stile libero','Cadetti',12,16,249.43,251.92),
  (2027,'M',400,'Stile libero','17',12,12,253.64,256.18),
  (2027,'M',400,'Stile libero','18',12,12,252.60,255.13),
  (2027,'M',400,'Stile libero','14',16,15,270.68,273.39),
  (2027,'M',400,'Stile libero','15',16,16,263.10,265.73),
  (2027,'M',400,'Stile libero','16',16,16,257.05,259.62),
  (2027,'M',400,'Stile libero','Seniores',12,12,252.04,254.56),
  (2027,'M',800,'Stile libero','Cadetti',8,9,508.60,513.69),
  (2027,'M',800,'Stile libero','17',8,8,526.07,531.33),
  (2027,'M',800,'Stile libero','18',8,8,517.19,522.36),
  (2027,'M',800,'Stile libero','14',8,7,543.72,549.16),
  (2027,'M',800,'Stile libero','15',8,8,528.12,533.40),
  (2027,'M',800,'Stile libero','16',8,8,518.06,523.24),
  (2027,'M',800,'Stile libero','Seniores',8,6,518.85,524.04),
  (2027,'M',1500,'Stile libero','Cadetti',8,7,963.08,972.71),
  (2027,'M',1500,'Stile libero','17',10,8,1006.36,1016.42),
  (2027,'M',1500,'Stile libero','18',10,9,997.66,1007.64),
  (2027,'M',1500,'Stile libero','14',12,12,1072.40,1083.12),
  (2027,'M',1500,'Stile libero','15',12,11,1032.60,1042.93),
  (2027,'M',1500,'Stile libero','16',12,12,1012.96,1023.09),
  (2027,'M',1500,'Stile libero','Seniores',8,7,984.69,994.54)
on conflict (stagione, sesso, distanza, stile, gruppo) do update
  set posti = excluded.posti, partenti_2026 = excluded.partenti_2026, dentro = excluded.dentro, quasi = excluded.quasi;

-- cosa e' gia' stato detto (crea_notifica da sola ricorda solo 10 minuti)
create table if not exists public.avvisi_regionali (
  atleta_id uuid not null references public.profiles(id) on delete cascade,
  stagione integer not null,
  distanza integer not null,
  stile text not null,
  livello smallint not null check (livello in (1, 2)), -- 1 = quasi, 2 = dentro
  tempo numeric(7,2) not null,
  created_at timestamptz not null default now(),
  primary key (atleta_id, stagione, distanza, stile)
);
alter table public.avvisi_regionali enable row level security;
revoke all on public.avvisi_regionali from anon, authenticated;

create or replace function public.controlla_regionali(p_atleta uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  a record; r record; c uuid;
  v_eta int; v_cat text; v_livello int; v_nuovo int;
  v_dentro text[] := '{}'; v_quasi text[] := '{}';
  v_riga text; v_nome text; v_testo text;
begin
  if (now() at time zone 'Europe/Rome')::date > date '2027-02-18' then return; end if;
  -- avvisi delle gare spenti dall'admin: non si segna niente, cosi' si dira' quando tornano accesi
  if not notifica_attiva('gara_regionali') then return; end if;

  select p.nome, p.cognome, p.sesso, p.data_nascita, p.squadra_id into a
  from profiles p join squadre s on s.id = p.squadra_id
  where p.id = p_atleta and p.eliminato_il is null and p.sesso is not null and p.data_nascita is not null
    and s.regione = 'Lombardia';
  if not found then return; end if;

  v_eta := 2027 - extract(year from a.data_nascita)::int;
  v_cat := categoria_fin(a.data_nascita, a.sesso, date '2027-01-01');

  for r in
    select g.distanza, g.stile, min(tempo_sec(g.tempo)) as tempo
    from gare g
    where g.atleta_id = p_atleta and g.vasca = 25 and g.piazzamento is not null
      and coalesce(g.piazzamento ->> 'ente', '') <> 'UISP'
      and g.data_gara between date '2026-10-01' and date '2027-02-14'
      and tempo_sec(g.tempo) > 0
    group by g.distanza, g.stile
    order by g.distanza, g.stile
  loop
    select case when r.tempo <= s.dentro then 2 when r.tempo <= s.quasi then 1 end into v_livello
    from soglie_regionali s
    where s.stagione = 2027 and s.sesso = a.sesso and s.distanza = r.distanza and s.stile = r.stile
      and s.gruppo = case when v_cat in ('Ragazzi', 'Juniores') and not (r.distanza = 100 and r.stile = 'Misti')
                          then v_eta::text else v_cat end;
    if v_livello is null then continue; end if;

    -- si segna e si avvisa solo se e' la prima volta, o se si passa da "quasi" a "dentro"
    v_nuovo := null;
    insert into avvisi_regionali (atleta_id, stagione, distanza, stile, livello, tempo)
    values (p_atleta, 2027, r.distanza, r.stile, v_livello, r.tempo)
    on conflict (atleta_id, stagione, distanza, stile) do update
      set livello = excluded.livello, tempo = excluded.tempo, created_at = now()
      where avvisi_regionali.livello < excluded.livello
    returning livello into v_nuovo;
    if v_nuovo is null then continue; end if;

    v_riga := r.distanza || ' ' || r.stile || ' (' || tempo_testo(r.tempo) || ')';
    if v_nuovo = 2 then v_dentro := v_dentro || v_riga; else v_quasi := v_quasi || v_riga; end if;
  end loop;

  if cardinality(v_dentro) = 0 and cardinality(v_quasi) = 0 then return; end if;

  if cardinality(v_dentro) > 0 then
    perform crea_notifica(p_atleta, 'gara_regionali', 'Potresti entrare ai Regionali',
      array_to_string(v_dentro, ', ') || ': con questo tempo l''anno scorso si gareggiava ai Regionali. '
        || 'È una stima, non una certezza: parlane con il coach.',
      '/gare', 'regionali:' || p_atleta || ':' || md5(array_to_string(v_dentro, ',')));
  end if;

  v_nome := trim(coalesce(a.nome, '') || ' ' || coalesce(a.cognome, ''));
  v_testo := concat_ws(' ',
    case when cardinality(v_dentro) > 0 then 'Potrebbe entrare: ' || array_to_string(v_dentro, ', ') || '.' end,
    case when cardinality(v_quasi) > 0 then 'Ci va vicino: ' || array_to_string(v_quasi, ', ') || '.' end,
    'Stima sui Regionali 2026. Iscrizioni 16-18 febbraio.');
  for c in select coach_della_squadra(a.squadra_id) loop
    -- chi e' allenatore di se stesso ha gia' ricevuto l'avviso da atleta
    if c = p_atleta and cardinality(v_quasi) = 0 then continue; end if;
    perform crea_notifica(c, 'gara_regionali', 'Regionali: ' || v_nome, v_testo, '/gare',
      'regionali:' || p_atleta || ':' || md5(v_testo));
  end loop;
end $$;
revoke all on function public.controlla_regionali(uuid) from public, anon, authenticated;

-- ogni tempo ufficiale nuovo fa ripartire il controllo; un errore qui non deve mai fermare il salvataggio del tempo
create or replace function public.trg_gare_regionali()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.piazzamento is not null then
    begin
      perform controlla_regionali(new.atleta_id);
    exception when others then
      raise warning 'controlla_regionali: %', sqlerrm;
    end;
  end if;
  return null;
end $$;
revoke all on function public.trg_gare_regionali() from public, anon, authenticated;
drop trigger if exists gare_regionali on public.gare;
create trigger gare_regionali after insert or update on public.gare
  for each row execute function public.trg_gare_regionali();

-- copia notturna: aggiunge la tabella all'elenco di fai_copia (come la migrazione 76)
do $$
declare d text;
begin
  if to_regprocedure('copie.fai_copia()') is null then return; end if;
  select pg_get_functiondef('copie.fai_copia()'::regprocedure) into d;
  if position('''avvisi_regionali''' in d) = 0 and position('''gare_squadra''' in d) > 0 then
    execute replace(d, '''gare_squadra''', '''gare_squadra'', ''avvisi_regionali''');
  end if;
end $$;

-- prima volta: i tempi ufficiali gia' nell'app (un avviso per atleta, non uno per gara)
select public.controlla_regionali(x.atleta_id)
from (select distinct atleta_id from public.gare
      where piazzamento is not null and data_gara >= date '2026-10-01') x;
