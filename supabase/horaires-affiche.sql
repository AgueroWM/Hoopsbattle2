-- =====================================================================
-- HOOPS BATTLE · LES HORAIRES DE L'AFFICHE (début à 10h les 12 et 13)
--
-- L'affiche annonce « 12 & 13 décembre · 10h – 21h ». La base démarrait à 09:00.
-- Ce fichier décale d'une heure la matinée des deux samedis-dimanches de poules :
--   M01 / M07   09:00 → 10:00   (premier tour)
--   M02 / M08   10:00 → 11:00   (premier tour)
--   M03 / M09   11:30 → 12:30   (finale de poule)
-- L'après-midi (16:00, 17:00, 18:30) et le 19 décembre (15:00, 16:15, 18:15) ne bougent pas.
-- Le coup d'envoi de l'édition (compte à rebours du site) passe à 10:00.
--
-- Supabase > SQL Editor > coller ce fichier > Run. On peut le relancer sans risque.
-- Il ne touche qu'aux matchs encore « programmés » (jamais à un match commencé).
-- =====================================================================
do $$
begin
  if now() > timestamptz '2026-12-12 10:00+01' then
    raise exception 'Le tournoi a commencé : horaires à corriger match par match dans l’espace organisation.';
  end if;
end $$;

update public.matches m
   set start_time = v.heure::timestamptz
  from (values
    ('M01', '2026-12-12 10:00+01'), ('M02', '2026-12-12 11:00+01'), ('M03', '2026-12-12 12:30+01'),
    ('M07', '2026-12-13 10:00+01'), ('M08', '2026-12-13 11:00+01'), ('M09', '2026-12-13 12:30+01')
  ) as v(code, heure)
 where m.edition_id = 2
   and m.edition2_code = v.code
   and m.status = 'scheduled';

update public.editions
   set kickoff = timestamptz '2026-12-12 10:00+01'
 where id = 2;

-- Vérification : les 15 matchs à l'heure de Pointe-Noire, puis le coup d'envoi
select edition2_code as match, round as tour,
       to_char(start_time at time zone 'Africa/Brazzaville', 'DD/MM HH24:MI') as heure, status
  from public.matches
 where edition_id = 2
 order by start_time;

select to_char(kickoff at time zone 'Africa/Brazzaville', 'DD/MM HH24:MI') as coup_d_envoi
  from public.editions where id = 2;
