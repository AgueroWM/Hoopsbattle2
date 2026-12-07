// Fabrique 02_archive_edition1.sql à partir de l'archive de l'Édition I embarquée dans le site
// (src/data/edition1.json : la copie exacte des données de la V1).
// Lancer : node supabase/nouveau-projet/generer-archive.mjs
import fs from 'fs';

const here = new URL('./', import.meta.url);
const d = JSON.parse(fs.readFileSync(new URL('../../src/data/edition1.json', here), 'utf8'));

const lit = (v) => (v === null || v === undefined || v === '' ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const rows = (list, cols) => list.map((r) => `  (${cols.map((c) => lit(typeof c === 'function' ? c(r) : r[c])).join(', ')})`).join(',\n');

// Lignes de stats sans match (12 dans la V1) : le site ne les a jamais comptées, on ne les importe pas.
const stats = d.player_stats.filter((s) => s.match_id !== null && s.match_id !== undefined);
// La V1 stockait la période en texte (« 2 », « Q1 ») : on garde le chiffre.
const quarter = (m) => Number(String(m.quarter ?? '1').replace(/\D/g, '')) || 1;

const teamsPlayed = new Set(d.matches.flatMap((m) => [m.team_a_id, m.team_b_id]).filter((x) => x !== null));

const sql = `-- =====================================================================
-- HOOPS BATTLE · NOUVEAU PROJET SUPABASE
-- 02 — ARCHIVE DE L'ÉDITION I (fichier généré : ne pas modifier à la main)
--
-- À lancer APRÈS 01_schema.sql, une seule fois (ré-exécutable : rien n'est écrasé).
-- Copie exacte des données de la V1 : ${d.teams.length} équipes, ${d.players.length} joueurs, ${d.matches.length} matchs,
-- ${stats.length} lignes de stats (${d.player_stats.length - stats.length} lignes sans match ignorées, comme sur le site), ${d.highlights.length} vidéos, ${d.vote_counts.length} totaux de votes MVP.
-- Les numéros d'origine sont conservés : les liens déjà partagés restent valables.
--
-- Régénérer : node supabase/nouveau-projet/generer-archive.mjs
-- =====================================================================
begin;

insert into public.editions (id, name, starts_on, ends_on, is_current) values (1, 'Édition I', '2026-01-10', '2026-01-24', false)
on conflict (id) do nothing;

insert into public.teams (id, name, short_name, logo_url, color) values
${rows(d.teams, ['id', 'name', 'short_name', 'logo_url', 'color'])}
on conflict (id) do nothing;

insert into public.players (id, name, team_id, number, position, avatar_url) values
${rows(d.players, ['id', 'name', 'team_id', 'number', 'position', 'avatar_url'])}
on conflict (id) do nothing;

-- matchs : d'abord sans le lien vers le match suivant (il peut pointer vers un match pas encore inséré)
insert into public.matches (id, edition_id, team_a_id, team_b_id, score_team_a, score_team_b, status, start_time, quarter, youtube_id, next_match_slot) values
${rows(d.matches, ['id', () => 1, 'team_a_id', 'team_b_id', 'score_team_a', 'score_team_b', 'status', 'start_time', quarter, 'youtube_id', 'next_match_slot'])}
on conflict (id) do nothing;
${d.matches
  .filter((m) => m.next_match_id)
  .map((m) => `update public.matches set next_match_id = ${m.next_match_id} where id = ${m.id} and next_match_id is null;`)
  .join('\n')}
-- l'horodatage automatique a pu marquer ces matchs « terminés maintenant » : on remet la vraie date
update public.matches set finished_at = start_time + interval '1 hour' where edition_id = 1 and status = 'finished' and (finished_at is null or finished_at > start_time + interval '1 day');

insert into public.player_stats (match_id, team_id, player_id, points, rebounds_total, assists, steals, blocks, fouls, points_1_made, points_2_made, points_3_made) values
${rows(stats, ['match_id', 'team_id', 'player_id', 'points', 'rebounds_total', 'assists', 'steals', 'blocks', 'fouls', 'points_1_made', 'points_2_made', 'points_3_made'])}
on conflict (match_id, player_id) do nothing;

insert into public.highlights (id, edition_id, title, media_type, media_url, match_id, player_id, status) values
${rows(d.highlights, ['id', () => 1, 'title', 'media_type', 'media_url', 'match_id', 'player_id', 'status'])}
on conflict (id) do nothing;

insert into public.archive_vote_counts (match_id, player_id, category, total_votes) values
${rows(d.vote_counts, ['match_id', 'player_id', 'category', 'total_votes'])}
on conflict do nothing;

-- équipes de l'Édition I : celles qui ont joué
insert into public.edition_teams (edition_id, team_id) values
${[...teamsPlayed].sort((a, b) => a - b).map((id) => `  (1, ${id})`).join(',\n')}
on conflict do nothing;

commit;
`;

fs.writeFileSync(new URL('02_archive_edition1.sql', here), sql);
console.log(`02_archive_edition1.sql : ${(sql.length / 1024).toFixed(0)} Ko`);
