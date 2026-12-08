-- =====================================================================
-- HOOPS BATTLE · LE COMPTE DES STATISTICIENS (connexion par code)
--
-- Sur le site, l'espace organisation n'a pas de bouton : on y entre par
--   https://www.hoopscg.com/table-de-marque-7k2q
-- (adresse dans src/config/acces.ts), puis on tape seulement le code.
--
-- 1. Supabase > Authentication > Users > Add user > Create new user :
--      email        statisticien@hoopscg.com   (exactement celle-ci)
--      mot de passe le CODE que tu donneras au statisticien
--                   (au moins 8 caractères, lettres et chiffres)
--      cocher « Auto Confirm User ».
-- 2. Lancer ce fichier dans Supabase > SQL Editor.
-- 3. Envoyer au statisticien l'adresse ci-dessus et le code.
--
-- Changer le code : Authentication > Users > statisticien@hoopscg.com,
-- puis un nouveau mot de passe. L'ancien code ne marche plus.
-- =====================================================================
insert into public.staff (user_id, role, display_name)
select id, 'stats', 'Statisticien'
from auth.users
where lower(email) = 'statisticien@hoopscg.com'
on conflict (user_id) do update set role = 'stats';

-- Vérification : doit afficher une ligne avec le rôle « stats »
select u.email, s.role
from public.staff s join auth.users u on u.id = s.user_id
where lower(u.email) = 'statisticien@hoopscg.com';
