-- =====================================================================
-- HOOPS BATTLE · NOUVEAU PROJET SUPABASE
-- 10 — Les photos des tribunes : le public envoie, l'organisation valide
--
-- À lancer après 01_schema.sql. Relançable sans risque.
--   - le public envoie une photo depuis la page d'un match de l'Édition II (5 au plus par téléphone et par 10 minutes)
--   - elle reste invisible tant que l'organisation (Direction, Statisticien, Modération…) ne l'a pas validée
--   - validée : elle apparaît sur la page du match, sur le Live et peut passer sur l'écran géant
-- =====================================================================
begin;

alter table public.highlights add column if not exists appareil text;
create index if not exists highlights_attente on public.highlights (status, created_at) where media_type = 'image';

-- Le stockage des photos du public : un espace à part, images seulement, 5 Mo au plus
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('tribunes', 'tribunes', true, 5242880, array['image/webp', 'image/jpeg'])
    on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
    execute 'drop policy if exists "public envoie ses photos" on storage.objects';
    execute $p$create policy "public envoie ses photos" on storage.objects for insert to anon, authenticated
             with check (bucket_id = 'tribunes' and (storage.foldername(name))[1] = 'envois')$p$;
    execute 'drop policy if exists "staff range les photos" on storage.objects';
    execute $p$create policy "staff range les photos" on storage.objects for delete to authenticated
             using (bucket_id = 'tribunes' and public.is_staff())$p$;
  end if;
end $$;

-- Envoi d'une photo : seulement pour un match de l'édition en cours, avec une adresse du stockage « tribunes »
create or replace function public.photo_envoyer(p_match bigint, p_url text, p_nom text, p_appareil text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_ed integer;
  v_app text;
  n integer;
  v_id bigint;
begin
  select m.edition_id into v_ed
    from public.matches m join public.editions e on e.id = m.edition_id
   where m.id = p_match and e.is_current;
  if v_ed is null then raise exception 'match_invalide'; end if;
  if p_url is null or p_url !~ ('^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/tribunes/envois/' || p_match || '/[A-Za-z0-9-]{8,64}\.(webp|jpg)$') then
    raise exception 'photo_invalide';
  end if;
  if length(coalesce(p_appareil, '')) not between 8 and 64 then raise exception 'appareil_invalide'; end if;
  v_app := md5(p_appareil); -- l'identifiant du téléphone n'est jamais stocké en clair
  select count(*) into n from public.highlights where appareil = v_app and created_at > now() - interval '10 minutes';
  if n >= 5 then raise exception 'trop_de_photos'; end if;
  insert into public.highlights (edition_id, title, media_type, media_url, match_id, status, user_name, appareil)
  values (v_ed, 'Photo des tribunes', 'image', p_url, p_match, 'pending', nullif(left(trim(coalesce(p_nom, '')), 30), ''), v_app)
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.photo_envoyer(bigint, text, text, text) from public;
grant execute on function public.photo_envoyer(bigint, text, text, text) to anon, authenticated;

-- Temps réel : une photo validée apparaît tout de suite (le public ne reçoit que les photos validées)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'highlights') then
    alter publication supabase_realtime add table public.highlights;
  end if;
end $$;
commit;
