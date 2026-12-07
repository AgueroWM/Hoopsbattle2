-- =====================================================================
-- 000 — INSPECTION (lecture seule, ne modifie rien)
-- À exécuter AVANT les migrations, dans Supabase > SQL Editor.
-- Le résultat de chaque requête permet de vérifier le schéma réel.
-- =====================================================================

-- 1. Colonnes des tables utilisées par le site
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in ('teams','players','matches','player_stats','highlights','player_votes','vote_counts','game_events','profiles')
order by table_name, ordinal_position;

-- 2. Clés primaires / uniques / étrangères
select tc.table_name, tc.constraint_type, tc.constraint_name, string_agg(kcu.column_name, ', ') as columns
from information_schema.table_constraints tc
join information_schema.key_column_usage kcu on tc.constraint_name = kcu.constraint_name and tc.table_schema = kcu.table_schema
where tc.table_schema = 'public'
group by 1, 2, 3
order by 1, 2;

-- 3. RLS activé ? + politiques existantes
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by 1;

select tablename, policyname, cmd, roles, qual, with_check
from pg_policies where schemaname = 'public' order by 1, 2;

-- 4. Fonctions et déclencheurs existants
select p.proname, pg_get_function_identity_arguments(p.oid) as args, p.prosecdef as security_definer
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' order by 1;

select event_object_table as table_name, trigger_name, action_timing, event_manipulation
from information_schema.triggers where trigger_schema = 'public' order by 1, 2;

-- 5. Tables diffusées en temps réel
select * from pg_publication_tables where pubname = 'supabase_realtime';
