-- =====================================================================
-- 003 — ÉDITION II : dates officielles + équipes annoncées
-- Additif, ré-exécutable. À lancer après 001.
--
-- Ensuite, l'organisation gère tout depuis Supabase > Table Editor :
--   • editions      : starts_on, ends_on, kickoff (coup d'envoi), venue (lieu)
--   • edition_teams : une ligne par équipe annoncée (le site l'affiche aussitôt)
-- =====================================================================
begin;

alter table public.editions add column if not exists kickoff timestamptz;
alter table public.editions add column if not exists dates_label text;   -- facultatif : texte libre ("Les 3 week-ends de janvier")

create table if not exists public.edition_teams (
  edition_id   int    not null references public.editions(id) on delete cascade,
  team_id      bigint not null references public.teams(id) on delete cascade,
  sort_order   int,
  announced_at timestamptz not null default now(),
  primary key (edition_id, team_id)
);

alter table public.edition_teams enable row level security;
drop policy if exists "lecture publique" on public.edition_teams;
create policy "lecture publique" on public.edition_teams for select using (true);
drop policy if exists "ecriture staff" on public.edition_teams;
create policy "ecriture staff" on public.edition_teams for all to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists "ecriture staff" on public.editions;
create policy "ecriture staff" on public.editions for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- Les équipes de l'Édition I sont celles qui ont joué : on les inscrit pour l'historique
insert into public.edition_teams (edition_id, team_id)
select distinct 1, x.team_id
from public.matches m
cross join lateral (values (m.team_a_id), (m.team_b_id)) as x(team_id)
where m.edition_id = 1 and x.team_id is not null
on conflict do nothing;

commit;

-- ---------------------------------------------------------------------
-- EXEMPLES (à adapter puis lancer séparément)
-- ---------------------------------------------------------------------
-- Fixer les dates et le coup d'envoi de l'Édition II :
--   update public.editions
--      set starts_on = '2027-01-09', ends_on = '2027-01-24',
--          kickoff = '2027-01-09 14:00+01', venue = 'Gymnase …, Pointe-Noire'
--    where id = 2;
--
-- Annoncer une équipe (nouvelle ou déjà existante) pour l'Édition II :
--   insert into public.teams (name, short_name, color, logo_url) values ('Nom Équipe', 'NOM', '#e0185a', 'https://…/logo.png') returning id;
--   insert into public.edition_teams (edition_id, team_id) values (2, <id renvoyé>);
