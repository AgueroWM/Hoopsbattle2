-- 13. Une correction après la clôture peut changer le vainqueur d'un match à élimination directe.
--   · Match suivant encore programmé : le qualifié suit la correction, tout de suite.
--   · Match suivant commencé ou terminé : rien n'est modifié en silence. Le conflit apparaît
--     pour la Direction (vue conflits_qualification, bandeau rouge dans l'espace organisation).
-- Une correction qui donnerait une égalité reste refusée (12 : pas de match terminé à égalité).
-- Ré-exécutable.
begin;

create or replace function public.qualifie_apres_correction() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  gagnant bigint;
begin
  gagnant := case when new.score_team_a > new.score_team_b then new.team_a_id
                  when new.score_team_b > new.score_team_a then new.team_b_id end;
  if gagnant is null then return null; end if;
  -- même règle de place que auto_promote_winner : B si indiqué, sinon A
  if new.next_match_slot = 'B' then
    update public.matches set team_b_id = gagnant
     where id = new.next_match_id and status = 'scheduled' and team_b_id is distinct from gagnant;
  else
    update public.matches set team_a_id = gagnant
     where id = new.next_match_id and status = 'scheduled' and team_a_id is distinct from gagnant;
  end if;
  return null;
end $$;
revoke all on function public.qualifie_apres_correction() from public, anon, authenticated;

drop trigger if exists qualifie_apres_correction on public.matches;
create trigger qualifie_apres_correction
  after update of score_team_a, score_team_b on public.matches
  for each row
  when (new.status = 'finished' and new.next_match_id is not null
        and (old.score_team_a is distinct from new.score_team_a or old.score_team_b is distinct from new.score_team_b))
  execute function public.qualifie_apres_correction();

-- Les qualifiés qui ne correspondent plus au score (le match suivant avait déjà commencé).
create or replace view public.conflits_qualification with (security_invoker = true) as
select m.id                 as match_id,
       m.edition2_code      as match_code,
       m.round              as match_tour,
       m.score_team_a, m.score_team_b,
       n.id                 as suivant_id,
       n.edition2_code      as suivant_code,
       n.round              as suivant_tour,
       n.status             as suivant_statut,
       case when m.next_match_slot = 'B' then 'B' else 'A' end as place,
       case when m.score_team_a > m.score_team_b then m.team_a_id else m.team_b_id end as vainqueur_selon_score,
       case when m.next_match_slot = 'B' then n.team_b_id else n.team_a_id end         as equipe_engagee
  from public.matches m
  join public.matches n on n.id = m.next_match_id
 where m.edition_id = 2
   and m.status = 'finished'
   and m.score_team_a <> m.score_team_b
   and (case when m.score_team_a > m.score_team_b then m.team_a_id else m.team_b_id end)
       is distinct from (case when m.next_match_slot = 'B' then n.team_b_id else n.team_a_id end);
revoke all on public.conflits_qualification from public, anon;
grant select on public.conflits_qualification to authenticated;

commit;
