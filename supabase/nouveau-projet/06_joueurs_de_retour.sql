-- Une inscription II peut référencer la personne de l'archive après confirmation humaine.
-- Les deux inscriptions gardent leur équipe, leur numéro et leurs statistiques.
begin;
alter table public.players add column if not exists archive_player_id bigint
  references public.players(id) on delete restrict
  check (archive_player_id is null or (id >= 1000 and archive_player_id between 1 and 999));
create unique index if not exists players_unique_archive_entry on public.players(archive_player_id)
  where archive_player_id is not null;
commit;
