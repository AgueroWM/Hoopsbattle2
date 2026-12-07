-- =====================================================================
-- HOOPS BATTLE · DONNER L'ACCÈS « STATISTICIEN » À UN COMPTE
-- (version provisoire : la partie Direction est fermée sur le site)
--
-- 1. Supabase > Authentication > Users > Add user : email + mot de passe
--    du statisticien, cocher « Auto Confirm User ».
-- 2. Remplacer EMAIL_DU_STATISTICIEN ci-dessous (2 fois), puis lancer
--    dans Supabase > SQL Editor.
-- 3. Le statisticien se connecte sur le site : bouton « Admin » en haut à droite.
-- =====================================================================
insert into public.staff (user_id, role, display_name)
select id, 'stats', 'Statisticien'
from auth.users
where lower(email) = lower('EMAIL_DU_STATISTICIEN')
on conflict (user_id) do update set role = 'stats';

-- Vérification : doit afficher une ligne avec le rôle « stats »
select u.email, s.role
from public.staff s join auth.users u on u.id = s.user_id
where lower(u.email) = lower('EMAIL_DU_STATISTICIEN');
