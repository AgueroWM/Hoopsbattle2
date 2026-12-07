-- =====================================================================
-- HOOPS BATTLE · NOUVEAU PROJET SUPABASE
-- 09 — Le concours de dunk : 4 juges + LE PUBLIC, 5e juge
--
-- À lancer après 04_slam_dunk.sql (et à relancer si 04 est relancé). Relançable sans risque.
--
-- Un passage suit ces étapes, pilotées par la régie (Direction ou Statisticien) :
--   annonce  → le nom du dunkeur s'affiche (écran géant + téléphones)
--   vote     → le public note de 5 à 10 pendant N secondes (1 note par téléphone)
--   juges    → vote clos : la note du public est figée (moyenne, arrondie au dixième)
--   revele   → les 4 notes des juges puis celle du public s'affichent, et le total (sur 50)
--   annule   → passage retiré (erreur de manipulation), hors classement
-- Tout reste corrigeable : rouvrir le vote, corriger les notes des juges, annuler un passage.
-- =====================================================================
begin;

alter table public.dunk_passages alter column player_id drop not null;
alter table public.dunk_passages
  add column if not exists dunker_name  text,
  add column if not exists round        integer not null default 1,
  add column if not exists status       text not null default 'vote',
  add column if not exists vote_ends_at timestamptz,
  add column if not exists vote_seconds integer,
  add column if not exists judge_notes  numeric[],
  add column if not exists public_note  numeric(4,1),
  add column if not exists public_votes integer not null default 0,
  add column if not exists created_at   timestamptz not null default now(),
  add column if not exists revealed_at  timestamptz,
  add column if not exists updated_at   timestamptz not null default now();

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'dunk_status_valide') then
    alter table public.dunk_passages add constraint dunk_status_valide check (status in ('annonce', 'vote', 'juges', 'revele', 'annule'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'dunk_round_valide') then
    alter table public.dunk_passages add constraint dunk_round_valide check (round between 1 and 5);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'dunk_dunkeur_connu') then
    alter table public.dunk_passages add constraint dunk_dunkeur_connu check (player_id is not null or length(trim(coalesce(dunker_name, ''))) between 1 and 60);
  end if;
end $$;

-- passages créés avec la première version (04) : terminés = révélés
update public.dunk_passages set status = 'revele' where closed and status = 'vote';
create index if not exists dunk_passages_edition on public.dunk_passages (edition_id, id);

-- Lecture publique des passages (les notes individuelles restent privées)
grant select on public.dunk_passages to anon, authenticated;
drop policy if exists "dunk lecture publique" on public.dunk_passages;
create policy "dunk lecture publique" on public.dunk_passages for select using (true);

-- Temps réel : chaque changement d'étape arrive tout de suite sur les téléphones et l'écran
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'dunk_passages') then
    alter publication supabase_realtime add table public.dunk_passages;
  end if;
end $$;

create or replace function public.dunk_edition_courante() returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select id from public.editions where is_current order by id desc limit 1), 2)
$$;

-- L'état complet en un appel, avec l'heure du serveur (le compte à rebours ne dépend pas de l'horloge du téléphone)
create or replace function public.dunk_etat(p_edition integer default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'now', now(),
    'passages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'round', d.round, 'status', d.status, 'closed', d.closed,
        'player_id', d.player_id, 'dunker_name', d.dunker_name,
        'vote_ends_at', d.vote_ends_at, 'vote_seconds', d.vote_seconds, 'judge_notes', d.judge_notes,
        'public_note', d.public_note, 'public_votes', d.public_votes,
        'created_at', d.created_at, 'revealed_at', d.revealed_at, 'updated_at', d.updated_at
      ) order by d.id)
      from public.dunk_passages d
      where d.edition_id = coalesce(p_edition, public.dunk_edition_courante())
    ), '[]'::jsonb)
  )
$$;

-- Nombre de votes reçus (pour l'écran géant et la régie ; ne dit rien des notes)
create or replace function public.dunk_compte(p_passage bigint) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.dunk_notes where passage_id = p_passage
$$;

create or replace function public.dunk_annoncer(p_round integer, p_player bigint, p_name text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
  v_name text := nullif(regexp_replace(trim(coalesce(p_name, '')), '[[:space:]]+', ' ', 'g'), '');
begin
  if not public.is_manager() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_player is null and v_name is null then raise exception 'dunkeur_manquant'; end if;
  if p_player is not null and (p_player < 1000 or not exists (select 1 from public.players where id = p_player)) then
    raise exception 'invalid_player'; -- les fiches de l'archive (Édition I) ne concourent pas
  end if;
  insert into public.dunk_passages (edition_id, player_id, dunker_name, round, status)
  values (public.dunk_edition_courante(), p_player, case when p_player is null then left(v_name, 60) end, greatest(1, least(coalesce(p_round, 1), 5)), 'annonce')
  returning id into v_id;
  return v_id;
exception when unique_violation then
  raise exception 'passage_en_cours';
end $$;

create or replace function public.dunk_ouvrir_vote(p_passage bigint, p_secondes integer default 30) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.dunk_passages
     set status = 'vote',
         vote_seconds = greatest(5, least(coalesce(p_secondes, 30), 300)),
         vote_ends_at = now() + make_interval(secs => greatest(5, least(coalesce(p_secondes, 30), 300))),
         public_note = null, updated_at = now()
   where id = p_passage and not closed and status in ('annonce', 'vote', 'juges');
  if not found then raise exception 'passage_ferme'; end if;
end $$;

-- Le public : une note par téléphone, seulement pendant le vote (3 s de tolérance réseau)
create or replace function public.dunk_noter(p_passage bigint, p_note integer, p_appareil text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.dunk_passages%rowtype;
begin
  select * into p from public.dunk_passages where id = p_passage for share;
  if not found or p.closed or p.status <> 'vote'
     or (p.vote_ends_at is not null and now() > p.vote_ends_at + interval '3 seconds') then
    raise exception 'passage_ferme';
  end if;
  insert into public.dunk_notes (passage_id, appareil, note) values (p_passage, p_appareil, p_note);
exception when unique_violation then
  raise exception 'deja_vote';
end $$;

-- Fin du vote : la note du public est figée
create or replace function public.dunk_clore_vote(p_passage bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.dunk_passages d
     set status = case when d.status in ('annonce', 'vote') then 'juges' else d.status end,
         vote_ends_at = least(coalesce(d.vote_ends_at, now()), now()),
         public_note = s.moyenne, public_votes = s.n, updated_at = now()
    from (select round(avg(note)::numeric, 1) as moyenne, count(*)::int as n
            from public.dunk_notes where passage_id = p_passage) s
   where d.id = p_passage and not d.closed;
  if not found then raise exception 'passage_ferme'; end if;
end $$;

-- Notes des juges : de 5 à 10, demi-points acceptés. Corrigeables même après la révélation.
create or replace function public.dunk_juges(p_passage bigint, p_notes numeric[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  n numeric;
begin
  if not public.is_manager() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_notes is null or coalesce(array_length(p_notes, 1), 0) not between 1 and 6 then raise exception 'notes_juges_invalides'; end if;
  foreach n in array p_notes loop
    if n is null or n < 5 or n > 10 or n * 2 <> floor(n * 2) then raise exception 'notes_juges_invalides'; end if;
  end loop;
  update public.dunk_passages set judge_notes = p_notes, updated_at = now()
   where id = p_passage and status <> 'annule';
  if not found then raise exception 'passage_absent'; end if;
end $$;

create or replace function public.dunk_reveler(p_passage bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.dunk_passages%rowtype;
begin
  if not public.is_manager() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into p from public.dunk_passages where id = p_passage for update;
  if not found or p.status = 'annule' then raise exception 'passage_absent'; end if;
  if p.judge_notes is null then raise exception 'notes_juges_manquantes'; end if;
  if not p.closed and p.status in ('annonce', 'vote') then perform public.dunk_clore_vote(p_passage); end if;
  update public.dunk_passages
     set status = 'revele', closed = true, revealed_at = coalesce(revealed_at, now()), updated_at = now()
   where id = p_passage;
end $$;

create or replace function public.dunk_annuler(p_passage bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_manager() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.dunk_passages set status = 'annule', closed = true, updated_at = now() where id = p_passage;
  if not found then raise exception 'passage_absent'; end if;
end $$;

-- Remise à zéro du concours (après les essais). Direction uniquement.
create or replace function public.dunk_effacer_essais() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if not public.is_admin() then raise exception 'reserve_a_la_direction' using errcode = '42501'; end if;
  delete from public.dunk_notes where passage_id in (select id from public.dunk_passages where edition_id = public.dunk_edition_courante());
  delete from public.dunk_passages where edition_id = public.dunk_edition_courante();
  get diagnostics n = row_count;
  return n;
end $$;

-- La première version (04) reste lisible : nom libre accepté, passages annulés exclus
create or replace function public.dunk_resultats(p_edition integer)
returns table (id bigint, joueur text, closed boolean, votes bigint, moyenne numeric)
language sql stable security definer set search_path = '' as $$
  select d.id, coalesce(p.name, d.dunker_name), d.closed, count(n.note), round(avg(n.note), 2)
  from public.dunk_passages d
  left join public.players p on p.id = d.player_id
  left join public.dunk_notes n on n.passage_id = d.id
  where d.edition_id = p_edition and d.status <> 'annule'
  group by d.id, p.name
  order by d.id desc
$$;

revoke all on function public.dunk_annoncer(integer, bigint, text), public.dunk_ouvrir_vote(bigint, integer),
  public.dunk_clore_vote(bigint), public.dunk_juges(bigint, numeric[]), public.dunk_reveler(bigint),
  public.dunk_annuler(bigint), public.dunk_effacer_essais(), public.dunk_etat(integer), public.dunk_compte(bigint),
  public.dunk_edition_courante() from public, anon, authenticated;
grant execute on function public.dunk_annoncer(integer, bigint, text), public.dunk_ouvrir_vote(bigint, integer),
  public.dunk_clore_vote(bigint), public.dunk_juges(bigint, numeric[]), public.dunk_reveler(bigint),
  public.dunk_annuler(bigint), public.dunk_effacer_essais() to authenticated;
grant execute on function public.dunk_etat(integer), public.dunk_compte(bigint), public.dunk_edition_courante(),
  public.dunk_noter(bigint, integer, text), public.dunk_resultats(integer) to anon, authenticated;
commit;
