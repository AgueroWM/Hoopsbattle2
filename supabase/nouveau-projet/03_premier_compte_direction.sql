-- =====================================================================
-- HOOPS BATTLE · NOUVEAU PROJET SUPABASE
-- 03 — LE PREMIER COMPTE « DIRECTION »
--
-- Une seule fois, après 01 et 02. Ensuite, tous les autres accès se donnent
-- depuis le site : /admin → « Accès & staff » (sans SQL).
--
-- Avant : créer le compte dans Supabase > Authentication > Users > Add user
--         (email + mot de passe, cocher « Auto Confirm User »).
-- Puis  : remplacer TON_EMAIL ci-dessous (2 fois) et lancer.
-- =====================================================================
insert into public.staff (user_id, role, display_name)
select id, 'admin', 'Direction'
from auth.users
where lower(email) = lower('TON_EMAIL')
on conflict (user_id) do update set role = 'admin';

-- Vérification : doit afficher une ligne avec le rôle « admin »
select u.email, s.role
from public.staff s join auth.users u on u.id = s.user_id
where lower(u.email) = lower('TON_EMAIL');
