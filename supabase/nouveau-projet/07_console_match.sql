-- Toutes les écritures du journal prennent le verrou du match avant de recalculer son score.
begin;
create or replace function public.record_play(
  p_match_id bigint, p_team_id bigint, p_player_id bigint, p_kind text, p_period int default 1, p_client_id uuid default null, p_note text default null
) returns public.plays
language plpgsql security definer set search_path = public as $$
declare
  m public.matches%rowtype;
  r public.plays;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into m from public.matches where id = p_match_id for update;
  if not found then raise exception 'unknown_match'; end if;
  if m.edition_id <> 2 then raise exception 'archive_match'; end if;
  if p_team_id is distinct from m.team_a_id and p_team_id is distinct from m.team_b_id then raise exception 'team_not_in_match'; end if;
  if p_player_id is not null and exists (select 1 from public.players where id = p_player_id and team_id is distinct from p_team_id) then
    raise exception 'player_not_in_team';
  end if;
  if not exists (select 1 from public.plays where match_id = p_match_id)
     and exists (select 1 from public.player_stats where match_id = p_match_id) then
    raise exception 'legacy_match_has_manual_stats';
  end if;
  insert into public.plays (match_id, team_id, player_id, kind, points, period, client_id, note)
  values (p_match_id, p_team_id, p_player_id, p_kind,
          case p_kind when 'ft' then 1 when 'fg2' then 2 when 'fg3' then 3 else 0 end,
          greatest(1, coalesce(p_period, 1)), p_client_id, p_note)
  on conflict (client_id) do nothing
  returning * into r;
  return r;
end $$;

-- Annuler la dernière action d'un match
create or replace function public.undo_last_play(p_match_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform 1 from public.matches where id = p_match_id and edition_id = 2 for update;
  if not found then raise exception 'match_absent_ou_archive'; end if;
  delete from public.plays where id = (select max(id) from public.plays where match_id = p_match_id);
end $$;

-- Supprimer une action précise (dans le journal de la console)
create or replace function public.delete_play(p_play_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform 1 from public.matches where id = (select match_id from public.plays where id = p_play_id) and edition_id = 2 for update;
  if not found then raise exception 'match_absent_ou_archive'; end if;
  delete from public.plays where id = p_play_id;
end $$;

-- Corriger une action (mauvais joueur, 2 points au lieu de 3…) sans la supprimer
create or replace function public.update_play(p_play_id bigint, p_player_id bigint, p_kind text) returns public.plays
language plpgsql security definer set search_path = public as $$
declare
  r public.plays;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform 1 from public.matches where id = (select match_id from public.plays where id = p_play_id) and edition_id = 2 for update;
  if not found then raise exception 'match_absent_ou_archive'; end if;
  select * into r from public.plays where id = p_play_id;
  if not found then raise exception 'unknown_play'; end if;
  if p_player_id is not null and exists (select 1 from public.players where id = p_player_id and team_id is distinct from r.team_id) then
    raise exception 'player_not_in_team';
  end if;
  update public.plays set
    player_id = p_player_id,
    kind      = coalesce(p_kind, kind),
    points    = case coalesce(p_kind, kind) when 'ft' then 1 when 'fg2' then 2 when 'fg3' then 3 else 0 end
  where id = p_play_id
  returning * into r;
  return r;
end $$;

-- Le statut et la qualification sont validés dans la même transaction.
create or replace function public.finish_match(p_match_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.matches%rowtype;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into m from public.matches where id = p_match_id and edition_id = 2 for update;
  if not found then raise exception 'match_absent_ou_archive'; end if;
  if m.status = 'finished' then return; end if;
  if m.status <> 'live' then raise exception 'match_non_demarre'; end if;
  if m.next_match_id is not null then
    perform 1 from public.matches where id = m.next_match_id and edition_id = 2 and status = 'scheduled' for update;
    if not found then raise exception 'tour_suivant_indisponible'; end if;
    if m.score_team_a = m.score_team_b then raise exception 'egalite'; end if;
  end if;
  update public.matches set status = 'finished' where id = m.id;
  perform public.auto_promote_winner(m.id);
end $$;
revoke all on function public.finish_match(bigint) from public, anon;
grant execute on function public.finish_match(bigint) to authenticated;
commit;
