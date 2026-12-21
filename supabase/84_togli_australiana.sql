-- ============================================
-- SwimLine4 — 84: tolta la gara interna "australiana" — 21 dicembre 2026
-- Cancella la tabella della 83 con tutti i suoi dati (gare, batterie, tempi, nomi degli ospiti).
-- Non tocca gare, allenamenti, record o profili. Si può rieseguire.
-- ============================================
drop table if exists public.gare_australiane cascade;
