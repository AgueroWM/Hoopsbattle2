-- Article 2 bis. Les fautes collectives des prolongations restent dans la dernière période.
begin;
create or replace function public.regles_match_edition2() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.edition_id <> 2 then return new; end if;
  if new.status in ('live', 'finished') and (new.team_a_id is null or new.team_b_id is null) then
    raise exception 'equipes_non_qualifiees';
  end if;
  if new.status='finished' and new.score_team_a=new.score_team_b then raise exception 'egalite'; end if;
  if new.quarter is distinct from old.quarter
     or new.team_a_fouls is distinct from old.team_a_fouls
     or new.team_b_fouls is distinct from old.team_b_fouls
     or new.quarter >= 2 then
    select count(*) filter (where p.team_id=new.team_a_id), count(*) filter (where p.team_id=new.team_b_id)
      into new.team_a_fouls,new.team_b_fouls from public.plays p
      where p.match_id=new.id and p.kind='foul'
        and least(p.period,new.regulation_periods)=least(new.quarter,new.regulation_periods);
  end if;
  return new;
end $$;
drop trigger if exists regles_edition2 on public.matches;
create trigger regles_edition2 before update of quarter,status,team_a_fouls,team_b_fouls,score_team_a,score_team_b on public.matches
 for each row execute function public.regles_match_edition2();
commit;
