// Teste le schéma du NOUVEAU projet (supabase/nouveau-projet/) sur un Postgres embarqué (PGlite),
// en simulant Supabase (rôles anon/authenticated, auth.uid()). Chaque ligne affiche OK ou ÉCHEC.
// Lancer : npm run test:sql:nouveau
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';

const read = (f) => fs.readFileSync(new URL(`./nouveau-projet/${f}`, import.meta.url), 'utf8');
const db = new PGlite();
let fails = 0;
const ok = (cond, label, extra = '') => {
  if (!cond) fails++;
  console.log(cond ? 'OK   ' : 'ÉCHEC', label, extra);
};
const run = async (sql) => {
  try {
    return { rows: (await db.query(sql)).rows };
  } catch (e) {
    return { error: e.message };
  }
};
const exec = async (sql, label) => {
  try {
    await db.exec(sql);
    ok(true, label);
  } catch (e) {
    ok(false, label, '→ ' + e.message);
    try { await db.exec('rollback'); } catch { /* rien */ }
  }
};
const expectOk = async (sql, label, check = () => true) => {
  const r = await run(sql);
  ok(!r.error && check(r.rows), label, r.error ? '→ ' + r.error : JSON.stringify(r.rows).slice(0, 120));
  return r.rows;
};
const expectFail = async (sql, label, msg) => {
  const r = await run(sql);
  ok(!!r.error && (!msg || r.error.includes(msg)), label, r.error ? `(refusé : ${r.error})` : '→ accepté alors qu’il devait être refusé');
};
const as = async (uid) => {
  await db.exec(`reset role; select set_config('request.uid', '${uid ?? ''}', false); set role ${uid ? 'authenticated' : 'anon'}`);
};

const DIR = '11111111-1111-1111-1111-111111111111';
const STATS = '22222222-2222-2222-2222-222222222222';
const TABLE = '33333333-3333-3333-3333-333333333333';
const FAN = '44444444-4444-4444-4444-444444444444';

// ---------- Supabase simulé ----------
await exec(
  `create role anon; create role authenticated;
   create schema auth;
   create table auth.users (id uuid primary key, email text);
   create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
   create publication supabase_realtime;
   insert into auth.users values ('${DIR}', 'direction@x'), ('${STATS}', 'stats@x'), ('${TABLE}', 'table@x'), ('${FAN}', 'fan@x');`,
  'Supabase simulé',
);

// ---------- schéma + archive ----------
const schema = read('01_schema.sql');
const archive = read('02_archive_edition1.sql');
await exec(schema, '01_schema (1re fois)');
await exec(schema, '01_schema (2e fois : ré-exécutable)');
await exec(archive, '02_archive (1re fois)');
await exec(archive, '02_archive (2e fois : rien n’est doublé)');
await exec(read('07_console_match.sql'), 'saisies concurrentes et validation du tableau');
await exec(read('16_tirs_rates.sql'), 'tirs ratés (16)');
await exec(read('16_tirs_rates.sql'), 'tirs ratés : réexécutable');
await exec(
  `grant usage on schema public, auth to anon, authenticated;
   grant select, insert, update, delete on all tables in schema public to anon, authenticated;
   grant select on auth.users to authenticated;`,
  'droits par défaut façon Supabase',
);
await expectOk(`select (select count(*) from teams)::int t, (select count(*) from players)::int p, (select count(*) from matches)::int m, (select count(*) from player_stats)::int s, (select count(*) from vote_counts)::int v`, 'archive importée (21 équipes, 163 joueurs, 20 matchs, 283 lignes, 37 votes)', (r) => r[0].t === 21 && r[0].p === 163 && r[0].m === 20 && r[0].s === 283 && r[0].v === 37);
await expectOk(`select score_team_a, score_team_b from matches where id = 26`, 'la finale : 50-48', (r) => r[0].score_team_a === 50 && r[0].score_team_b === 48);
await expectOk(`select count(*)::int n from matches where next_match_id is not null`, 'tableau final relié', (r) => r[0].n > 0);
await expectOk(`select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1`, 'temps réel : matches, players, plays, player_stats, screen_state', (r) => r.length === 5);

// ---------- comptes ----------
await exec(`insert into staff values ('${DIR}', 'admin', 'Direction'), ('${STATS}', 'stats', 'Stat'), ('${TABLE}', 'scorer', 'Table')`, 'comptes direction / statisticien / table de marque');

// ---------- public (anon) ----------
await as(null);
await expectOk(`select count(*)::int n from teams`, 'public : lit les équipes', (r) => r[0].n === 21);
await expectOk(`delete from teams returning id`, 'public : supprime une équipe → 0 ligne', (r) => r.length === 0);
await expectOk(`update matches set score_team_a = 99 returning id`, 'public : change un score → 0 ligne', (r) => r.length === 0);
await expectFail(`insert into teams (name) values ('Pirate')`, 'public : crée une équipe');
await expectFail(`select record_play(26, 1, null, 'fg3')`, 'public : saisit une action');
await expectFail(`select * from staff_list()`, 'public : liste les accès');
await expectOk(`select my_role()`, 'public : my_role() = null', (r) => r[0].my_role === null);
await expectFail(`insert into highlights (title, status) values ('x', 'approved')`, 'public : publie une vidéo directement');
await expectOk(`insert into highlights (title, status) values ('x', 'pending')`, 'public : propose une vidéo (en attente de validation, invisible jusque-là)');
await expectOk(`select count(*)::int n from fan_votes`, 'public : ne lit pas les votes bruts', (r) => r[0].n === 0);

// ---------- statisticien ----------
await as(STATS);
await expectOk(`select my_role()`, 'statisticien : my_role() = stats', (r) => r[0].my_role === 'stats');
await expectOk(`select is_manager(), is_admin()`, 'statisticien : organisation oui, direction non', (r) => r[0].is_manager === true && r[0].is_admin === false);
const [{ id: tA }] = await expectOk(`insert into teams (name, short_name) values ('Équipe A', 'EQA') returning id`, 'statisticien : crée une équipe (n° ≥ 1000)', (r) => r[0].id >= 1000);
const [{ id: tB }] = await expectOk(`insert into teams (name, short_name) values ('Équipe B', 'EQB') returning id`, 'statisticien : crée une 2e équipe');
await expectOk(`insert into edition_teams (edition_id, team_id) values (2, ${tA}), (2, ${tB}) returning team_id`, 'statisticien : annonce les équipes', (r) => r.length === 2);
await expectOk(`update editions set kickoff = '2027-01-09 14:00+01', venue = 'Pointe-Noire' where id = 2 returning id`, 'statisticien : fixe le coup d’envoi', (r) => r.length === 1);
const pl = await expectOk(`insert into players (name, team_id, number) values ('A1', ${tA}, 4), ('A2', ${tA}, 7), ('B1', ${tB}, 10) returning id`, 'statisticien : ajoute des joueurs', (r) => r.length === 3);
const [a1, a2, b1] = pl.map((r) => r.id);
// Concours du nouveau projet : cycle complet et contrôles des différents rôles.
await db.exec('reset role');
await exec(read('04_slam_dunk.sql'), 'installation du concours');
await exec(read('04_slam_dunk.sql'), 'réinstallation du concours');
await as(STATS);
await expectFail(`select dunk_ouvrir(${a1},1)`, 'archive exclue du concours', 'invalid_player');
await expectOk(`select dunk_ouvrir(${a1},2)`, 'ouverture par la régie');
await expectFail(`select dunk_ouvrir(${a2},2)`, 'un seul passage ouvert', 'passage_deja_ouvert');
await as(null);
const [{id: passage}] = await expectOk('select id from dunk_resultats(2)', 'lecture publique du passage');
await expectFail(`select dunk_fermer(${passage})`, 'clôture refusée au public');
await expectFail(`select dunk_noter(${passage},11,'telephone-a')`, 'note hors barème');
await expectOk(`select dunk_noter(${passage},8,'telephone-a')`, 'première note');
await expectFail(`select dunk_noter(${passage},7,'telephone-a')`, 'double vote refusé', 'deja_vote');
await expectOk(`select dunk_noter(${passage},9,'telephone-b')`, 'deuxième appareil');
await expectFail('select * from dunk_notes', 'notes individuelles privées');
await as(STATS);
await expectOk(`select dunk_fermer(${passage})`, 'clôture du passage');
await as(null);
await expectFail(`select dunk_noter(${passage},8,'telephone-c')`, 'vote tardif refusé', 'passage_ferme');
await expectOk('select * from dunk_resultats(2)', 'moyenne finale de 8,5', (r) =>
  r[0].closed && Number(r[0].votes) === 2 && Number(r[0].moyenne) === 8.5);
await as(STATS);
await expectFail(`insert into players (name, team_id, number) values ('X', ${tA}, 150)`, 'numéro de maillot impossible (150)');
await expectFail(`insert into matches (team_a_id, team_b_id) values (${tA}, ${tA})`, 'match d’une équipe contre elle-même');
const [{ id: mFinal }] = await expectOk(`insert into matches (team_a_id, team_b_id, start_time, round) values (null, null, '2027-01-24 18:00+01', 'Finale') returning id`, 'statisticien : programme la finale (équipes à venir)');
const [{ id: m1 }] = await expectOk(`insert into matches (team_a_id, team_b_id, start_time, next_match_id, next_match_slot) values (${tA}, ${tB}, '2027-01-09 14:00+01', ${mFinal}, 'B') returning id, edition_id`, 'statisticien : programme un match (Édition II par défaut)', (r) => r[0].edition_id === 2);
await expectOk(`update screen_state set state = '{"mode":"pause","at":1}' where id = 1 returning id`, 'statisticien : pilote l’écran géant', (r) => r.length === 1);
await expectFail(`select * from staff_list()`, 'statisticien : liste les accès', 'reserve_a_la_direction');
await expectFail(`select staff_upsert('fan@x', 'admin')`, 'statisticien : se donne des droits', 'reserve_a_la_direction');
await expectOk(`update staff set role = 'admin' where user_id = '${STATS}' returning user_id`, 'statisticien : se nomme direction → 0 ligne', (r) => r.length === 0);

// ---------- table de marque : le direct ----------
await as(TABLE);
await expectOk(`select my_role()`, 'table de marque : my_role() = scorer', (r) => r[0].my_role === 'scorer');
await expectOk(`update teams set name = 'Pirate' where id = ${tA} returning id`, 'table de marque : renomme une équipe → 0 ligne', (r) => r.length === 0);
await expectOk(`update matches set status = 'live' where id = ${m1} returning started_at is not null as started`, 'table de marque : lance le match (heure de début notée)', (r) => r[0]?.started === true);
await expectFail(`select finish_match(${m1})`, 'égalité en élimination directe', 'egalite');
for (const [team, p, k] of [[tA, a1, 'fg3'], [tA, a2, 'fg2'], [tB, b1, 'ft'], [tA, a1, 'reb'], [tB, b1, 'foul'], [tA, a2, 'ast']]) await run(`select record_play(${m1}, ${team}, ${p}, '${k}', 1, gen_random_uuid())`);
await expectOk(`select score_team_a, score_team_b, team_b_fouls from matches where id = ${m1}`, 'score recalculé : 5-1, 1 faute', (r) => r[0].score_team_a === 5 && r[0].score_team_b === 1 && r[0].team_b_fouls === 1);
const cid = '55555555-5555-5555-5555-555555555555';
await run(`select record_play(${m1}, ${tB}, ${b1}, 'fg2', 1, '${cid}')`);
await expectOk(`select (record_play(${m1}, ${tB}, ${b1}, 'fg2', 1, '${cid}')).id`, 'action renvoyée deux fois (coupure réseau) : pas de doublon', (r) => r[0].id === null);
await expectOk(`select score_team_b from matches where id = ${m1}`, 'score B = 3', (r) => r[0].score_team_b === 3);
// tirs ratés (16) : 0 point, comptés à part et séparés par type
for (const [team, p, k] of [[tA, a1, 'fg3_miss'], [tA, a2, 'fg2_miss'], [tA, a2, 'fg2_miss'], [tB, b1, 'ft_miss']]) await run(`select record_play(${m1}, ${team}, ${p}, '${k}', 1, gen_random_uuid())`);
await expectOk(`select score_team_a, score_team_b from matches where id = ${m1}`, 'tirs ratés : le score ne bouge pas (5-3)', (r) => r[0].score_team_a === 5 && r[0].score_team_b === 3);
await expectOk(`select count(*)::int as n from plays where match_id = ${m1} and kind like '%_miss' and points = 0`, 'tirs ratés : 4 actions à 0 point dans le journal', (r) => r[0].n === 4);
await expectOk(`select player_id, points_1_missed as l, points_2_missed as d, points_3_missed as t, points_2_made as d_ok from player_stats where match_id = ${m1} order by player_id`, 'feuille de match : A1 1 tir à 3 raté, A2 2 tirs à 2 ratés (et 1 réussi), B1 1 lancer raté',
  (r) => { const by = Object.fromEntries(r.map((x) => [Number(x.player_id), x])); return by[a1].t === 1 && by[a1].d === 0 && by[a2].d === 2 && by[a2].d_ok === 1 && by[b1].l === 1 && by[b1].d === 0; });
const [{ id: miss }] = await expectOk(`select id from plays where match_id = ${m1} and kind = 'fg3_miss'`, 'le tir raté est dans le journal');
await expectOk(`select (update_play(${miss}, ${a1}, 'fg3')).points`, 'correction : le tir « raté » était réussi → 3 points', (r) => r[0].points === 3);
await expectOk(`select m.score_team_a, s.points_3_missed, s.points_3_made from matches m join player_stats s on s.match_id = m.id and s.player_id = ${a1} where m.id = ${m1}`, 'score et fiche suivent : 8, 0 raté, 2 réussis', (r) => r[0].score_team_a === 8 && r[0].points_3_missed === 0 && r[0].points_3_made === 2);
await expectOk(`select (update_play(${miss}, ${a1}, 'fg3_miss')).points`, 'correction inverse : réussi → raté, 0 point', (r) => r[0].points === 0);
await expectOk(`select score_team_a from matches where id = ${m1}`, 'score revenu à 5', (r) => r[0].score_team_a === 5);
await expectFail(`select record_play(${m1}, ${tA}, ${a1}, 'fg4_miss')`, 'type de tir raté inconnu refusé');
await expectFail(`select record_play(${m1}, ${tA}, ${b1}, 'fg2')`, 'joueur de l’autre équipe', 'player_not_in_team');
await expectFail(`select record_play(${m1}, ${tA}, ${a1}, 'dunk')`, 'type d’action inconnu');
await expectFail(`select record_play(26, (select team_a_id from matches where id = 26), null, 'fg2')`, 'match archivé protégé', 'archive_match');
// erreurs de saisie : on corrige, tout suit
const [{ id: wrong }] = await expectOk(`select (record_play(${m1}, ${tA}, ${a1}, 'fg3', 1, gen_random_uuid())).id`, 'erreur de saisie : 3 points au lieu de 2');
await expectOk(`select (update_play(${wrong}, ${a2}, 'fg2')).points`, 'correction : bon joueur, 2 points', (r) => r[0].points === 2);
await expectOk(`select score_team_a from matches where id = ${m1}`, 'score A corrigé : 7', (r) => r[0].score_team_a === 7);
await expectOk(`select points from player_stats where match_id = ${m1} and player_id = ${a2}`, 'stats du joueur corrigées : A2 = 4 pts', (r) => r[0].points === 4);
await expectFail(`select update_play(${wrong}, ${b1}, 'fg2')`, 'correction vers un joueur de l’autre équipe', 'player_not_in_team');
await run(`select undo_last_play(${m1})`);
await expectOk(`select score_team_a from matches where id = ${m1}`, 'annuler la dernière action : 5', (r) => r[0].score_team_a === 5);
await expectOk(`select finish_match(${m1})`, 'fin et qualification atomiques');
await expectOk(`select finish_match(${m1})`, 'relance après perte de confirmation');
await expectOk(`select finished_at is not null as fin from matches where id = ${m1}`, 'fin du match (heure notée)', (r) => r[0].fin === true);

await expectOk(`select team_b_id from matches where id = ${mFinal}`, 'Équipe A placée en finale (côté B)', (r) => Number(r[0].team_b_id) === Number(tA));
await expectOk(`update matches set status = 'live' where id = ${m1} returning id`, 'erreur : match remis en direct par mégarde (réversible)', (r) => r.length === 1);
await expectOk(`update matches set status = 'finished' where id = ${m1} returning id`, '… et re-terminé', (r) => r.length === 1);

// ---------- votes ----------
await as(null);
await expectOk(`select cast_vote(${m1}, ${a1}, 'mvp', 'device-aaaa-1')`, 'vote MVP');
await expectFail(`select cast_vote(${m1}, ${a1}, 'mvp', 'device-aaaa-1')`, 'revote du même appareil', 'already_voted');
await expectFail(`select cast_vote(26, 36, 'mvp', 'device-bbbb-2')`, 'vote sur un match de janvier 2026', 'votes_closed');
await expectOk(`select total_votes from fan_vote_counts where match_id = ${m1}`, 'compteur de votes lisible', (r) => r[0].total_votes === 1);

// ---------- direction ----------
await as(DIR);
await expectOk(`select email, role from staff_list()`, 'direction : liste les accès', (r) => r.length === 3);
await expectOk(`select staff_upsert('fan@x', 'moderator')`, 'direction : nomme un modérateur');
await expectFail(`select staff_upsert('inconnu@x', 'scorer')`, 'direction : email sans compte', 'compte introuvable');
await expectFail(`select staff_upsert('fan@x', 'boss')`, 'direction : rôle inconnu', 'role_inconnu');
await expectFail(`select staff_upsert('direction@x', 'stats')`, 'direction : le dernier compte Direction se rétrograde', 'dernier_admin');
await expectFail(`delete from staff where user_id = '${DIR}'`, 'direction : supprime le dernier compte Direction', 'dernier_admin');

await db.exec('reset role');
await exec(read('05_publication.sql'), 'publication des effectifs');
await exec(read('05_publication.sql'), 'publication réexécutable');
await as(DIR);
const draftTeam = (await run("insert into teams(name) values ('Brouillon test') returning id")).rows[0].id;
const batch = JSON.stringify([{ name: 'Jean-Pierre Test', number: 7 }, { name: 'Grâce Test', number: 9 }]);
await expectOk(`select import_roster(${draftTeam}, '${batch}') as n`, 'import de deux fiches', r => r[0].n === 2);
await expectOk(`select import_roster(${draftTeam}, '${batch}') as n`, 'relance du même import', r => r[0].n === 0);
await expectFail(`select import_roster(${draftTeam}, '[{"name":"Nouveau","number":3},{"name":"Grâce Test","number":1}]')`, 'conflit de maillot', 'Vérifier');
await expectOk(`select count(*)::int n from players where team_id=${draftTeam}`, 'lot annulé intégralement', r => r[0].n === 2);
await expectOk('select jsonb_array_length(draft_rosters()->\'teams\') as n'.replace("", ""), 'brouillons accessibles à la direction', r => r[0].n >= 1);
await as(null);
await expectOk(`select count(*)::int n from teams where id=${draftTeam}`, 'équipe en brouillon invisible au public', r => r[0].n === 0);
await expectOk(`select count(*)::int n from players where team_id=${draftTeam}`, 'effectif en brouillon invisible au public', r => r[0].n === 0);
await as(DIR);
await expectOk(`insert into edition_teams(edition_id,team_id) values (2,${draftTeam})`, 'annonce de l’équipe');
await as(null);
await expectOk(`select count(*)::int n from players where team_id=${draftTeam}`, 'effectif publié visible au public', r => r[0].n === 2);
await db.exec('reset role');
await exec(read('06_joueurs_de_retour.sql'), 'inscriptions liées à l’archive');
await as(DIR);
await expectOk(`update players set archive_player_id=36 where team_id=${draftTeam} and number=7 returning id`, 'relier une inscription à la fiche historique', r => r.length === 1);
await expectFail(`update players set archive_player_id=36 where team_id=${draftTeam} and number=9`, 'une seule inscription II par joueur historique', 'unique');
await expectOk('select team_id, number from players where id=36', 'équipe et numéro historiques conservés', r => Number(r[0].team_id) === 5 && r[0].number === 9);
await db.exec('reset role');
// ---------- 08 : la finale de l'Édition I le samedi 24 janvier ----------
await exec(read('08_corrections_edition1.sql'), 'correction de l’archive (finale le 24)');
await expectOk(`select to_char(start_time at time zone 'Africa/Brazzaville', 'YYYY-MM-DD') as d from matches where id = 26`, 'finale de l’Édition I : samedi 24 janvier', (r) => r[0].d === '2026-01-24');

// ---------- 09 : le concours de dunk, le public 5e juge ----------
await exec(read('09_dunk_cinquieme_juge.sql'), 'installation du 5e juge');
await exec(read('09_dunk_cinquieme_juge.sql'), 'réinstallation du 5e juge');
await expectOk(`select status from dunk_passages where id = ${passage}`, 'ancien passage (04) : marqué révélé', (r) => r[0].status === 'revele');
await as(null);
await expectFail(`select dunk_annoncer(1, null, 'Pirate')`, 'public : annonce un dunkeur', 'permission denied');
await as(TABLE);
await expectFail(`select dunk_annoncer(1, null, 'Pirate')`, 'table de marque : annonce un dunkeur', 'forbidden');
await as(STATS);
await expectFail(`select dunk_annoncer(1, 36, null)`, 'fiche de l’archive refusée au concours', 'invalid_player');
await expectFail(`select dunk_annoncer(1, null, '   ')`, 'dunkeur sans nom refusé', 'dunkeur_manquant');
const [{ dunk_annoncer: d1 }] = await expectOk(`select dunk_annoncer(1, ${a1}, null)`, 'statisticien : annonce un joueur inscrit');
await expectFail(`select dunk_annoncer(1, null, 'Invité')`, 'un seul passage à la fois', 'passage_en_cours');
await as(null);
await expectFail(`select dunk_noter(${d1}, 9, 'telephone-a')`, 'vote refusé avant l’ouverture', 'passage_ferme');
await expectOk(`select dunk_etat() -> 'passages' -> -1 ->> 'status' as s`, 'public : voit l’annonce', (r) => r[0].s === 'annonce');
await as(STATS);
await expectOk(`select dunk_ouvrir_vote(${d1}, 30)`, 'ouverture du vote (30 s)');
await as(null);
await expectOk(`select dunk_noter(${d1}, 9, 'telephone-a')`, 'téléphone A : 9');
await expectFail(`select dunk_noter(${d1}, 10, 'telephone-a')`, 'téléphone A : 2e vote refusé', 'deja_vote');
await expectOk(`select dunk_noter(${d1}, 8, 'telephone-b')`, 'téléphone B : 8');
await expectOk(`select dunk_noter(${d1}, 10, 'telephone-c')`, 'téléphone C : 10');
await expectFail(`select dunk_noter(${d1}, 4, 'telephone-d')`, 'note hors barème (4)');
await expectOk(`select dunk_compte(${d1}) as n`, 'compteur public : 3 votes', (r) => r[0].n === 3);
await expectOk(`select public_note from dunk_passages where id = ${d1}`, 'pendant le vote, la moyenne reste secrète', (r) => r[0].public_note === null);
await expectFail(`select * from dunk_notes`, 'notes individuelles privées');
await as(STATS);
await expectFail(`select dunk_reveler(${d1})`, 'révélation sans notes des juges refusée', 'notes_juges_manquantes');
await expectOk(`select dunk_clore_vote(${d1})`, 'clôture du vote');
await as(null);
await expectFail(`select dunk_noter(${d1}, 9, 'telephone-e')`, 'vote après la clôture refusé', 'passage_ferme');
await expectOk(`select public_note, public_votes, status from dunk_passages where id = ${d1}`, 'note du public figée : 9,0 (3 votes)', (r) => Number(r[0].public_note) === 9 && r[0].public_votes === 3 && r[0].status === 'juges');
await as(STATS);
await expectFail(`select dunk_juges(${d1}, array[8, 9, 11, 7]::numeric[])`, 'note de juge hors barème (11)', 'notes_juges_invalides');
await expectFail(`select dunk_juges(${d1}, array[8.3, 9, 10, 7]::numeric[])`, 'note de juge 8,3 refusée (demi-points seulement)', 'notes_juges_invalides');
await expectOk(`select dunk_juges(${d1}, array[8, 9.5, 10, 7]::numeric[])`, 'notes des 4 juges');
await expectOk(`select dunk_reveler(${d1})`, 'révélation');
await as(null);
await expectOk(`select (select sum(x) from unnest(judge_notes) x) + public_note as total, closed from dunk_passages where id = ${d1}`, 'total : 34,5 + 9 = 43,5 / 50', (r) => Number(r[0].total) === 43.5 && r[0].closed === true);
await as(STATS);
await expectOk(`select dunk_juges(${d1}, array[8, 9.5, 10, 8]::numeric[])`, 'correction d’une note après la révélation');
const [{ dunk_annoncer: d2 }] = await expectOk(`select dunk_annoncer(3, null, 'Invité surprise')`, 'passage suivant : dunkeur invité (nom libre), finale');
await expectOk(`select dunk_ouvrir_vote(${d2}, 5)`, 'vote ouvert (5 s)');
await expectOk(`select dunk_annuler(${d2})`, 'erreur de manipulation : passage annulé');
await as(null);
await expectFail(`select dunk_noter(${d2}, 9, 'telephone-a')`, 'vote sur un passage annulé refusé', 'passage_ferme');
await expectOk(`select count(*)::int as n from dunk_resultats(2)`, 'résultats : le passage annulé n’apparaît pas', (r) => r[0].n === 2);
await as(STATS);
await expectFail(`select dunk_effacer_essais()`, 'statisticien : efface le concours', 'reserve_a_la_direction');
await as(DIR);
await expectOk(`select dunk_effacer_essais() as n`, 'direction : efface les essais du concours', (r) => r[0].n === 3);
await as(null);
await expectOk(`select jsonb_array_length(dunk_etat() -> 'passages') as n`, 'concours remis à zéro', (r) => r[0].n === 0);
await db.exec('reset role');
await expectOk(`select count(*)::int as n from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'dunk_passages'`, 'temps réel : passages diffusés', (r) => r[0].n === 1);

// ---------- 10 : les photos des tribunes ----------
await db.exec('reset role');
await exec(read('10_photos_tribunes.sql'), 'installation des photos des tribunes');
await exec(read('10_photos_tribunes.sql'), 'réinstallation des photos des tribunes');
const photoUrl = (m, f = 'a1b2c3d4-e5f6') => `https://lsphxcjnrfthklwxfdkp.supabase.co/storage/v1/object/public/tribunes/envois/${m}/${f}.webp`;
await as(null);
const [{ photo_envoyer: ph1 }] = await expectOk(`select photo_envoyer(${m1}, '${photoUrl(m1)}', 'Grace', 'telephone-photo-1')`, 'public : envoie une photo du match');
await expectFail(`select photo_envoyer(26, '${photoUrl(26)}', null, 'telephone-photo-1')`, 'photo sur un match de l’Édition I refusée', 'match_invalide');
await expectFail(`select photo_envoyer(${m1}, 'https://site-pirate.com/x.webp', null, 'telephone-photo-1')`, 'adresse étrangère refusée', 'photo_invalide');
await expectFail(`select photo_envoyer(${m1}, '${photoUrl(mFinal)}', null, 'telephone-photo-1')`, 'photo rangée sous un autre match refusée', 'photo_invalide');
for (let i = 2; i <= 5; i++) await run(`select photo_envoyer(${m1}, '${photoUrl(m1, 'photo-000' + i)}', null, 'telephone-photo-1')`);
await expectFail(`select photo_envoyer(${m1}, '${photoUrl(m1, 'photo-0006')}', null, 'telephone-photo-1')`, '6e photo en 10 minutes refusée', 'trop_de_photos');
await expectOk(`select photo_envoyer(${m1}, '${photoUrl(m1, 'photo-autre')}', null, 'telephone-photo-2')`, 'un autre téléphone peut envoyer');
await expectOk(`select count(*)::int as n from highlights where id = ${ph1}`, 'public : la photo reste invisible avant validation', (r) => r[0].n === 0);
await expectOk(`update highlights set status = 'approved' where id = ${ph1} returning id`, 'public : ne peut pas valider sa photo (0 ligne modifiée)', (r) => r.length === 0);
await expectOk(`select count(*)::int as n from highlights where id = ${ph1}`, 'toujours invisible', (r) => r[0].n === 0);
await as(STATS);
await expectOk(`select appareil <> 'telephone-photo-1' as cache, user_name from highlights where id = ${ph1}`, 'statisticien : voit la photo en attente (téléphone masqué)', (r) => r[0].cache === true && r[0].user_name === 'Grace');
await expectOk(`update highlights set status = 'approved' where id = ${ph1} returning id`, 'statisticien : valide la photo');
await as(null);
await expectOk(`select count(*)::int as n from highlights where id = ${ph1} and status = 'approved'`, 'public : la photo validée apparaît', (r) => r[0].n === 1);
await db.exec('reset role');
await expectOk(`select count(*)::int as n from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'highlights'`, 'temps réel : photos diffusées', (r) => r[0].n === 1);

console.log(fails ? `\n${fails} ÉCHEC(S)` : '\nTout est OK');
process.exit(fails ? 1 : 0);
