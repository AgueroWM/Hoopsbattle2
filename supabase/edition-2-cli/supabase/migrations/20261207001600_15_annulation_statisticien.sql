-- 15. « Annuler » dans la console, avec deux statisticiens sur le même match.
-- Avant : undo_last_play supprimait la dernière action DU MATCH, même saisie par l'autre statisticien,
-- et une annulation renvoyée après une coupure réseau supprimait une action de plus.
-- Maintenant :
--   · avec p_client_id (la console envoie l'identifiant de SA dernière action confirmée) :
--     seule cette action est retirée ; renvoyée une 2e fois, l'annulation ne retire plus rien ;
--   · sans p_client_id (ancienne console) : la dernière action saisie par CE compte.
-- Renvoie l'id de l'action retirée, ou null si rien n'a été retiré. Ré-exécutable.
begin;

drop function if exists public.undo_last_play(bigint);
create or replace function public.undo_last_play(p_match_id bigint, p_client_id uuid default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  cible bigint;
begin
  if not public.is_staff() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform 1 from public.matches where id = p_match_id and edition_id = 2 for update;
  if not found then raise exception 'match_absent_ou_archive'; end if;
  if p_client_id is not null then
    select id into cible from public.plays where match_id = p_match_id and client_id = p_client_id;
  else
    select max(id) into cible from public.plays where match_id = p_match_id and created_by = auth.uid();
  end if;
  if cible is null then return null; end if;
  delete from public.plays where id = cible;
  return cible;
end $$;
revoke all on function public.undo_last_play(bigint, uuid) from public, anon;
grant execute on function public.undo_last_play(bigint, uuid) to authenticated;

commit;
