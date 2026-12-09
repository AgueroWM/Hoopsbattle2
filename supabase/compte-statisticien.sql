-- =====================================================================
-- HOOPS BATTLE · LES CODES D'ACCÈS (une seule étape)
--
-- On entre dans l'espace organisation par
--   https://www.hoopscg.com/table-de-marque-7k2q
-- (adresse dans src/config/acces.ts), puis on tape seulement le code.
--
-- 1. Remplace CHANGE-MOI ci-dessous par le code du statisticien
--    (au moins 8 caractères, lettres et chiffres).
--    Pour un code Direction (accès complet), remplis aussi sa ligne ;
--    laissée vide, elle est ignorée.
-- 2. Supabase > SQL Editor > colle tout ce fichier > Run.
-- 3. Envoie au statisticien l'adresse ci-dessus et son code.
--
-- Le code n'est jamais gardé en clair : Supabase n'en stocke qu'une
-- empreinte chiffrée (bcrypt). Pour changer un code, modifie la ligne et
-- relance le fichier : l'ancien code ne marche plus.
-- Ne colle pas ce fichier rempli sur GitHub ni dans un message.
-- =====================================================================
do $$
declare
  comptes constant jsonb := jsonb_build_array(
    jsonb_build_object('email', 'statisticien@hoopscg.com', 'role', 'stats', 'nom', 'Statisticien', 'code', 'CHANGE-MOI'),
    jsonb_build_object('email', 'direction@hoopscg.com',    'role', 'admin', 'nom', 'Direction',    'code', '')
  );
  c    jsonb;
  uid  uuid;
  code text;
begin
  for c in select * from jsonb_array_elements(comptes) loop
    code := coalesce(c->>'code', '');
    continue when code = '';
    if code = 'CHANGE-MOI' then
      raise exception 'Remplace CHANGE-MOI par le code de % avant de lancer le fichier.', c->>'email';
    end if;
    if length(code) < 8 then
      raise exception 'Le code de % doit faire au moins 8 caractères.', c->>'email';
    end if;

    uid := null;
    select id into uid from auth.users where lower(email) = c->>'email';
    if uid is null then
      uid := gen_random_uuid();
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change
      ) values (
        '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', c->>'email',
        extensions.crypt(code, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('nom', c->>'nom'), now(), now(),
        '', '', '', ''
      );
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), uid, uid::text,
              jsonb_build_object('sub', uid::text, 'email', c->>'email', 'email_verified', true),
              'email', now(), now(), now());
    else
      update auth.users
         set encrypted_password = extensions.crypt(code, extensions.gen_salt('bf')),
             email_confirmed_at = coalesce(email_confirmed_at, now()),
             updated_at = now()
       where id = uid;
    end if;

    insert into public.staff (user_id, role, display_name)
    values (uid, c->>'role', c->>'nom')
    on conflict (user_id) do update set role = excluded.role;
  end loop;
end $$;

-- Vérification : une ligne par code rempli, avec son rôle (stats = statisticien, admin = Direction)
select u.email, s.role
from public.staff s join auth.users u on u.id = s.user_id
where lower(u.email) in ('statisticien@hoopscg.com', 'direction@hoopscg.com');

-- En cas d'erreur « permission denied » sur auth.users : ancienne méthode en deux temps.
-- a) Supabase > Authentication > Users > Add user > Create new user :
--    email statisticien@hoopscg.com, mot de passe = le code, cocher « Auto Confirm User ».
-- b) Dans le SQL Editor, lancer seulement ces lignes (sans les deux tirets du début) :
-- insert into public.staff (user_id, role, display_name)
-- select id, 'stats', 'Statisticien' from auth.users where lower(email) = 'statisticien@hoopscg.com'
-- on conflict (user_id) do update set role = 'stats';
