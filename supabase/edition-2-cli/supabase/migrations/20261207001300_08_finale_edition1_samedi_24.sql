-- =====================================================================
-- HOOPS BATTLE · NOUVEAU PROJET SUPABASE
-- 08 (migration datée) — Corrections de l'archive de l'Édition I (à lancer une fois, relançable sans risque)
--
-- La finale (La Meute 50–48 Les Mercenaires, match 26) s'est jouée le SAMEDI 24 janvier,
-- pas le dimanche 25. L'heure exacte n'est pas connue : 22 h à Pointe-Noire (21 h UTC),
-- après les demi-finales du même soir. À ajuster ici si l'organisation donne l'heure exacte.
-- =====================================================================
begin;
update public.matches
   set start_time = '2026-01-24T21:00:00+00:00'
 where id = 26 and edition_id = 1;

update public.editions
   set ends_on = '2026-01-24'
 where id = 1;
commit;

-- Vérification : la finale doit afficher le 24 janvier
select id, start_time at time zone 'Africa/Brazzaville' as heure_pointe_noire from public.matches where id = 26;
