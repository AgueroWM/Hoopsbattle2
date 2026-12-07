-- Édition II. Une ligne représente un passage, plusieurs passages par joueur sont possibles.
begin;
create table if not exists public.dunk_passages (
  id bigint generated always as identity primary key,
  edition_id integer not null references public.editions(id),
  player_id bigint not null references public.players(id),
  closed boolean not null default false
);
create unique index if not exists dunk_open_per_edition on public.dunk_passages(edition_id) where not closed;
create table if not exists public.dunk_notes (
  passage_id bigint references public.dunk_passages(id),
  appareil text check (length(appareil) between 8 and 64),
  note integer not null check (note between 5 and 10),
  primary key (passage_id, appareil)
);
alter table public.dunk_passages enable row level security;
alter table public.dunk_notes enable row level security;
revoke all on public.dunk_passages, public.dunk_notes from public, anon, authenticated;

create or replace function public.dunk_resultats(p_edition integer)
returns table (id bigint, joueur text, closed boolean, votes bigint, moyenne numeric)
language sql stable security definer set search_path = '' as $$
  select d.id, p.name, d.closed, count(n.note), round(avg(n.note), 2)
  from public.dunk_passages d join public.players p on p.id = d.player_id
  left join public.dunk_notes n on n.passage_id = d.id
  where d.edition_id = p_edition group by d.id, p.name order by d.id desc
$$;
create or replace function public.dunk_ouvrir(p_joueur bigint, p_edition integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'forbidden'; end if;
  if p_edition <> 2 or not exists (
    select 1 from public.players p join public.edition_teams et on et.team_id = p.team_id
    where p.id = p_joueur and et.edition_id = p_edition
  ) then raise exception 'invalid_player'; end if;
  insert into public.dunk_passages(player_id, edition_id) values(p_joueur, p_edition);
exception when unique_violation then raise exception 'passage_deja_ouvert';
end $$;
create or replace function public.dunk_fermer(p_passage bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'forbidden'; end if;
  update public.dunk_passages set closed = true where id = p_passage and not closed;
  if not found then raise exception 'passage_ferme'; end if;
end $$;
create or replace function public.dunk_noter(p_passage bigint, p_note integer, p_appareil text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform id from public.dunk_passages where id = p_passage and not closed for share;
  if not found then raise exception 'passage_ferme'; end if;
  insert into public.dunk_notes values (p_passage, p_appareil, p_note);
exception when unique_violation then raise exception 'deja_vote';
end $$;
revoke all on function public.dunk_ouvrir(bigint, integer), public.dunk_fermer(bigint), public.dunk_resultats(integer), public.dunk_noter(bigint,integer,text) from public, anon, authenticated;
grant execute on function public.dunk_ouvrir(bigint, integer), public.dunk_fermer(bigint) to authenticated;
grant execute on function public.dunk_resultats(integer), public.dunk_noter(bigint,integer,text) to anon, authenticated;
commit;
