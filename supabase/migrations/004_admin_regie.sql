-- =====================================================================
-- 004 — ESPACE ORGANISATION (/admin) + RÉGIE DE L'ÉCRAN GÉANT
-- Additif, ré-exécutable. À lancer après 001 et 003 (avant ou après 002).
--
-- Ce que ça ajoute :
--   1. screen_state       : ce que l'écran géant affiche (piloté depuis /admin → Régie)
--   2. droits plus fins    : équipes, éditions et annonces → administrateurs seulement
--                            (la table de marque garde le score, les joueurs, le direct)
--   3. staff_list / staff_upsert : gérer les comptes staff depuis /admin, sans SQL
--   4. stockage hoops-media : le staff peut envoyer logos et photos depuis /admin
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1. Régie : une seule ligne, lue par tous les écrans, écrite par le staff
-- ---------------------------------------------------------------------
create table if not exists public.screen_state (
  id         int primary key default 1 check (id = 1),
  state      jsonb not null default '{"mode":"auto","at":0}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.screen_state (id) values (1) on conflict do nothing;

alter table public.screen_state enable row level security;
drop policy if exists "lecture publique" on public.screen_state;
create policy "lecture publique" on public.screen_state for select using (true);
drop policy if exists "ecriture staff" on public.screen_state;
create policy "ecriture staff" on public.screen_state for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- temps réel : l'écran change en moins d'une seconde
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'screen_state') then
    alter publication supabase_realtime add table public.screen_state;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. Équipes, éditions, annonces : réservé aux administrateurs.
--    Politiques RESTRICTIVES : elles s'ajoutent à celles de 002/003
--    (même si 002 est relancé plus tard, elles restent en vigueur).
--    La lecture n'est pas touchée.
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['teams', 'editions', 'edition_teams'] loop
    execute format('drop policy if exists "admin seulement (ajout)" on public.%I', t);
    execute format('create policy "admin seulement (ajout)" on public.%I as restrictive for insert to authenticated with check (public.is_admin())', t);
    execute format('drop policy if exists "admin seulement (modif)" on public.%I', t);
    execute format('create policy "admin seulement (modif)" on public.%I as restrictive for update to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('drop policy if exists "admin seulement (suppr)" on public.%I', t);
    execute format('create policy "admin seulement (suppr)" on public.%I as restrictive for delete to authenticated using (public.is_admin())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 3. Gestion du staff depuis /admin (un admin ne peut pas lire auth.users lui-même)
-- ---------------------------------------------------------------------
create or replace function public.staff_list()
returns table (user_id uuid, email text, role text, display_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'reserve_aux_admins';
  end if;
  return query
    select s.user_id, u.email::text, s.role, s.display_name
    from public.staff s join auth.users u on u.id = s.user_id
    order by s.role, u.email;
end $$;
revoke all on function public.staff_list() from public, anon;
grant execute on function public.staff_list() to authenticated;

create or replace function public.staff_upsert(p_email text, p_role text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
begin
  if not public.is_admin() then
    raise exception 'reserve_aux_admins';
  end if;
  if p_role not in ('admin', 'scorer', 'moderator') then
    raise exception 'role_inconnu';
  end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then
    raise exception 'compte introuvable : %', p_email;
  end if;
  -- garde-fou : on ne retire pas le dernier administrateur
  if uid = auth.uid() and p_role <> 'admin'
     and (select count(*) from public.staff where role = 'admin') <= 1 then
    raise exception 'dernier_admin';
  end if;
  insert into public.staff (user_id, role) values (uid, p_role)
  on conflict (user_id) do update set role = excluded.role;
end $$;
revoke all on function public.staff_upsert(text, text) from public, anon;
grant execute on function public.staff_upsert(text, text) to authenticated;

commit;

-- ---------------------------------------------------------------------
-- 4. Stockage : logos et photos envoyés depuis /admin (bucket existant hoops-media).
--    Séparé du reste : sur un projet sans Storage, cette partie est simplement ignorée.
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage')
     and exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    insert into storage.buckets (id, name, public) values ('hoops-media', 'hoops-media', true) on conflict (id) do nothing;
    execute 'drop policy if exists "staff envoie logos et photos" on storage.objects';
    execute $p$create policy "staff envoie logos et photos" on storage.objects for insert to authenticated
             with check (bucket_id = 'hoops-media' and (storage.foldername(name))[1] in ('teams', 'players') and public.is_staff())$p$;
  end if;
end $$;
