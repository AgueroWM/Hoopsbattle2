-- 16 · Tirs ratés : lancer franc, 2 points et 3 points manqués.
-- Trois nouvelles actions du journal (0 point) et trois colonnes sur la feuille de match.
-- Ajout seul : les actions déjà saisies, le score et les fiches ne changent pas. Réexécutable.
begin;

-- 1. Le journal accepte ft_miss, fg2_miss et fg3_miss
do $$
declare c text;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.plays'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%kind%'
  loop
    execute format('alter table public.plays drop constraint %I', c);
  end loop;
end $$;
alter table public.plays add constraint plays_kind_check
  check (kind in ('ft','fg2','fg3','ft_miss','fg2_miss','fg3_miss','reb','ast','stl','blk','foul','tov','timeout','period','note'));

-- 2. La feuille de match compte les tirs ratés, séparés par type
alter table public.player_stats add column if not exists points_1_missed int not null default 0;
alter table public.player_stats add column if not exists points_2_missed int not null default 0;
alter table public.player_stats add column if not exists points_3_missed int not null default 0;

-- 3. Le recalcul (après chaque saisie, correction ou annulation) remplit ces colonnes
create or replace function public.recompute_match(p_match_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  m public.matches%rowtype;
begin
  select * into m from public.matches where id = p_match_id;
  if not found then return; end if;

  update public.plays p
     set score_a = s.a, score_b = s.b
    from (
      select id,
             sum(case when team_id = m.team_a_id then points else 0 end) over (order by id) as a,
             sum(case when team_id = m.team_b_id then points else 0 end) over (order by id) as b
        from public.plays where match_id = p_match_id
    ) s
   where p.id = s.id and (p.score_a is distinct from s.a or p.score_b is distinct from s.b);

  delete from public.player_stats where match_id = p_match_id;
  insert into public.player_stats (match_id, team_id, player_id, points, rebounds_total, assists, steals, blocks, fouls, points_1_made, points_2_made, points_3_made, points_1_missed, points_2_missed, points_3_missed)
  select p_match_id, max(team_id), player_id,
         coalesce(sum(points), 0),
         count(*) filter (where kind = 'reb'),
         count(*) filter (where kind = 'ast'),
         count(*) filter (where kind = 'stl'),
         count(*) filter (where kind = 'blk'),
         count(*) filter (where kind = 'foul'),
         count(*) filter (where kind = 'ft'),
         count(*) filter (where kind = 'fg2'),
         count(*) filter (where kind = 'fg3'),
         count(*) filter (where kind = 'ft_miss'),
         count(*) filter (where kind = 'fg2_miss'),
         count(*) filter (where kind = 'fg3_miss')
    from public.plays
   where match_id = p_match_id and player_id is not null
   group by player_id;

  update public.matches set
    score_team_a = coalesce((select sum(points) from public.plays where match_id = p_match_id and team_id = m.team_a_id), 0),
    score_team_b = coalesce((select sum(points) from public.plays where match_id = p_match_id and team_id = m.team_b_id), 0),
    team_a_fouls = (select count(*) from public.plays where match_id = p_match_id and team_id = m.team_a_id and kind = 'foul'),
    team_b_fouls = (select count(*) from public.plays where match_id = p_match_id and team_id = m.team_b_id and kind = 'foul')
  where id = p_match_id;
end $$;

commit;
