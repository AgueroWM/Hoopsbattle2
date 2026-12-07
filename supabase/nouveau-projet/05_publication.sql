-- Préparer les effectifs avant leur annonce. Les identifiants < 1000 sont réservés à l'archive.
begin;

drop policy if exists "lecture publique" on public.teams;
drop policy if exists "equipes publiees" on public.teams;
create policy "equipes publiees" on public.teams for select using (
  id < 1000 or public.is_manager()
  or exists (select 1 from public.edition_teams et where et.team_id = teams.id)
  or exists (select 1 from public.matches m where teams.id in (m.team_a_id, m.team_b_id))
);
drop policy if exists "lecture publique" on public.players;
drop policy if exists "joueurs publies" on public.players;
create policy "joueurs publies" on public.players for select using (
  id < 1000 or public.is_manager() or exists (select 1 from public.teams t where t.id = players.team_id)
);
-- Le rôle de table peut saisir des joueurs pendant le match, uniquement sur ses équipes publiées.
drop policy if exists "ecriture staff" on public.players;
drop policy if exists "modifier joueurs du tournoi" on public.players;
create policy "modifier joueurs du tournoi" on public.players for all to authenticated
  using (id >= 1000 and public.is_staff() and exists (select 1 from public.teams t where t.id = players.team_id and t.id >= 1000))
  with check (id >= 1000 and public.is_staff() and exists (select 1 from public.teams t where t.id = players.team_id and t.id >= 1000));
drop policy if exists "ecriture organisation" on public.teams;
drop policy if exists "modifier equipes du tournoi" on public.teams;
create policy "modifier equipes du tournoi" on public.teams for all to authenticated
  using (id >= 1000 and public.is_manager()) with check (id >= 1000 and public.is_manager());

-- L'import est une transaction. Une relance du même lot retrouve les fiches déjà enregistrées.
create or replace function public.import_roster(p_team bigint, p_players jsonb)
returns int language plpgsql security invoker set search_path = '' as $$
declare
  entry jsonb;
  player_name text;
  jersey int;
  saved public.players%rowtype;
  added int := 0;
begin
  if not public.is_manager() then raise exception 'Accès réservé à l’organisation'; end if;
  perform 1 from public.teams where id = p_team and id >= 1000 for update;
  if not found then raise exception 'Choisir une équipe de la nouvelle édition'; end if;
  if jsonb_typeof(p_players) is distinct from 'array' or jsonb_array_length(p_players) = 0 then
    raise exception 'Liste vide ou illisible';
  end if;
  for entry in select value from jsonb_array_elements(p_players) loop
    player_name := regexp_replace(trim(entry->>'name'), '[[:space:]]+', ' ', 'g');
    if coalesce(player_name, '') = '' then raise exception 'Nom manquant'; end if;
    jersey := (entry->>'number')::int;
    if jersey not between 0 and 99 then raise exception 'Numéro invalide pour %', player_name; end if;
    if (select count(*) from public.players where team_id = p_team and lower(trim(name)) = lower(player_name)) > 1 then
      raise exception 'Homonymes à vérifier dans cette équipe : %', player_name;
    end if;
    select * into saved from public.players where team_id = p_team and lower(trim(name)) = lower(player_name);
    if found then
      if saved.number is distinct from jersey then raise exception 'Vérifier le numéro de % dans la fiche existante', player_name; end if;
      continue;
    end if;
    insert into public.players(name, number, team_id) values (player_name, jersey, p_team);
    added := added + 1;
  end loop;
  return added;
end $$;
revoke all on function public.import_roster(bigint,jsonb) from public, anon, authenticated;
grant execute on function public.import_roster(bigint,jsonb) to authenticated;

create or replace function public.draft_rosters() returns jsonb
language sql stable security invoker set search_path = '' as $$
  with drafts as (
    select t.* from public.teams t where public.is_manager() and t.id >= 1000
      and not exists (select 1 from public.edition_teams et where et.team_id = t.id)
      and not exists (select 1 from public.matches m where t.id in (m.team_a_id, m.team_b_id))
  )
  select jsonb_build_object(
    'teams', coalesce((select jsonb_agg(d order by d.id) from drafts d), '[]'::jsonb),
    'players', coalesce((select jsonb_agg(p order by p.id) from public.players p join drafts d on d.id = p.team_id), '[]'::jsonb)
  );
$$;
revoke all on function public.draft_rosters() from public, anon, authenticated;
grant execute on function public.draft_rosters() to authenticated;

-- Privilèges explicites pour les projets créés avec des droits par défaut plus restrictifs.
grant select on public.editions, public.teams, public.players, public.edition_teams, public.matches, public.player_stats, public.plays, public.highlights, public.screen_state, public.archive_vote_counts to anon, authenticated;
grant select,insert,update,delete on public.staff to authenticated;
grant insert,update,delete on public.teams, public.editions, public.edition_teams, public.players, public.matches, public.player_stats, public.screen_state to authenticated;
grant insert on public.highlights to anon, authenticated;
grant update,delete on public.highlights to authenticated;
grant usage on sequence public.teams_id_seq, public.players_id_seq, public.matches_id_seq, public.player_stats_id_seq to authenticated;
grant usage on sequence public.highlights_id_seq to anon, authenticated;
commit;
