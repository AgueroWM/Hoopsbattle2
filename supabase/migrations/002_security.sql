-- =====================================================================
-- 002 — SÉCURITÉ (à exécuter AU MOMENT DE LA BASCULE vers la V3)
--
-- ⚠️ Après ce script, la V1 ne peut plus écrire (son admin utilise la clé
--    publique + un PIN visible dans le code : n'importe qui pouvait modifier
--    les scores). Seuls les comptes de la table `staff` pourront écrire.
--
-- Prérequis : 001 appliqué + au moins un compte admin dans `staff` :
--   insert into public.staff (user_id, role, display_name)
--   select id, 'admin', 'Organisation' from auth.users where email = 'VOTRE_EMAIL';
-- =====================================================================
begin;

-- Tables historiques : lecture publique, écriture réservée au staff
do $$
declare
  t text;
begin
  foreach t in array array['teams', 'players', 'matches', 'player_stats'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "lecture publique" on public.%I', t);
    execute format('create policy "lecture publique" on public.%I for select using (true)', t);
    execute format('drop policy if exists "ecriture staff" on public.%I', t);
    execute format('create policy "ecriture staff" on public.%I for all to authenticated using (public.is_staff()) with check (public.is_staff())', t);
  end loop;
end $$;

-- Highlights : les fans peuvent proposer (en attente de modération), le staff publie
alter table public.highlights enable row level security;
drop policy if exists "lecture highlights publies" on public.highlights;
create policy "lecture highlights publies" on public.highlights for select using (status = 'approved' or public.is_staff());
drop policy if exists "proposition fan" on public.highlights;
create policy "proposition fan" on public.highlights for insert to anon, authenticated with check (status = 'pending');
drop policy if exists "moderation staff" on public.highlights;
create policy "moderation staff" on public.highlights for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists "suppression staff" on public.highlights;
create policy "suppression staff" on public.highlights for delete to authenticated using (public.is_staff());

-- Ancienne table de votes V1 : lecture seule (les votes V3 passent par cast_vote)
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'player_votes') then
    alter table public.player_votes enable row level security;
    drop policy if exists "lecture publique" on public.player_votes;
    create policy "lecture publique" on public.player_votes for select using (true);
  end if;
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'game_events') then
    alter table public.game_events enable row level security;
    drop policy if exists "lecture publique" on public.game_events;
    create policy "lecture publique" on public.game_events for select using (true);
  end if;
end $$;

-- Staff : seuls les admins gèrent la liste
drop policy if exists "admin gere staff" on public.staff;
create policy "admin gere staff" on public.staff for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Ancienne RPC V1 : réservée au staff si elle existe
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'increment_mvp_vote') then
    execute 'revoke execute on function public.increment_mvp_vote from anon';
  end if;
end $$;

commit;

-- Stockage (Supabase > Storage > hoops-media > Policies) :
--   • lecture publique : OK
--   • upload anonyme : limiter au dossier fan_uploads/ et à 50 Mo
--   • suppression : staff uniquement
