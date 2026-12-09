-- =====================================================================
-- HOOPS BATTLE · REMISE À ZÉRO APRÈS LA JOURNÉE DE TEST
--
-- À lancer UNE FOIS les essais terminés, AVANT le premier match :
-- Supabase > SQL Editor > coller ce fichier > Run.
-- Après le 12 décembre 8 h (heure de Pointe-Noire), il refuse de s'exécuter.
--
-- Remet à zéro, pour l'Édition III seulement :
--   · tous les matchs : « à venir », 0-0, sans actions ni feuilles de stats,
--     sans lien YouTube collé pendant les essais (à recoller le jour J) ;
--   · les qualifiés poussés au tour suivant pendant les essais ;
--   · le concours de slam dunk : passages, notes des juges, votes du public ;
--   · les votes MVP et pronostics éventuels ;
--   · l'état de la régie (écran et téléphones) : mode automatique, sans le direct
--     YouTube ni la « révélation d'équipe » des essais. Le format du dunk est gardé.
-- Ne touche pas : équipes, joueurs, dossards, photos, horaires, programme,
-- comptes, archive de l'Édition II.
-- =====================================================================
begin;

do $$
begin
  if now() >= timestamptz '2026-12-12 08:00:00+01' then
    raise exception 'Le tournoi a commencé : remise à zéro refusée.';
  end if;
end $$;

-- 1. Les matchs redeviennent « à venir » (avant d'effacer les actions : plus aucun qualifié ne bouge)
update public.matches
   set status = 'scheduled', quarter = 1, started_at = null, finished_at = null, youtube_id = null
 where edition_id = 2;

-- 2. Les actions des matchs. Le score, les fautes et les feuilles de stats sont recalculés à 0.
delete from public.plays where match_id in (select id from public.matches where edition_id = 2);
delete from public.player_stats where match_id in (select id from public.matches where edition_id = 2);
update public.matches set score_team_a = 0, score_team_b = 0, team_a_fouls = 0, team_b_fouls = 0 where edition_id = 2;

-- 3. Les places du tour suivant remplies par un vainqueur pendant les essais redeviennent libres
update public.matches n set team_a_id = null
 where n.edition_id = 2
   and exists (select 1 from public.matches m where m.next_match_id = n.id and m.next_match_slot is distinct from 'B');
update public.matches n set team_b_id = null
 where n.edition_id = 2
   and exists (select 1 from public.matches m where m.next_match_id = n.id and m.next_match_slot = 'B');

-- 4. Le concours de slam dunk
delete from public.dunk_notes where passage_id in (select id from public.dunk_passages where edition_id = 2);
delete from public.dunk_passages where edition_id = 2;

-- 5. Votes MVP et pronostics (options cachées, mais au cas où)
delete from public.fan_votes where match_id in (select id from public.matches where edition_id = 2);
delete from public.predictions where match_id in (select id from public.matches where edition_id = 2);

-- 6. La régie : mode automatique, sans le direct ni l'affichage des essais (le format du concours de dunk reste)
update public.screen_state
   set state = jsonb_build_object('mode', 'auto', 'at', (extract(epoch from now()) * 1000)::bigint)
            || case when state ? 'dunk' then jsonb_build_object('dunk', state -> 'dunk') else '{}'::jsonb end,
       updated_at = now()
 where id = 1;

commit;

-- Vérification : tout doit être à 0, et « matchs à venir » = nombre de matchs
select
  (select count(*) from public.matches where edition_id = 2)                                    as matchs,
  (select count(*) from public.matches where edition_id = 2 and status = 'scheduled')           as matchs_a_venir,
  (select count(*) from public.plays p join public.matches m on m.id = p.match_id where m.edition_id = 2) as actions,
  (select count(*) from public.dunk_passages where edition_id = 2)                              as passages_dunk;
