// Vérifie remise-a-zero-apres-tests.sql sur une copie locale (PGlite) de la base :
// une journée de test (matchs joués, qualifié poussé, lien YouTube, slam dunk, votes), puis la remise à zéro.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
const dir = 'supabase/nouveau-projet/';
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql as $$select null::uuid$$;create publication supabase_realtime;");
for (const name of readdirSync(dir).filter((x) => /^\d\d_/.test(x) && !x.startsWith('03_')).sort()) await db.exec(readFileSync(dir + name, 'utf8'));
const rows = async (q) => (await db.query(q)).rows;
const one = async (q) => (await rows(q))[0];

// l'état du programme avant les essais
const before = await rows('select id, team_a_id, team_b_id, start_time, edition2_code from matches where edition_id = 2 order by id');
const fed = await rows("select n.id, m.next_match_slot slot, n.team_a_id, n.team_b_id from matches m join matches n on n.id = m.next_match_id where m.edition_id = 2");
for (const f of fed) assert.equal(f.slot === 'B' ? f.team_b_id : f.team_a_id, null, `la place qualifiée du match ${f.id} est vide au départ`);

// la journée de test
await db.exec("create or replace function public.is_staff() returns boolean language sql as $$select true$$");
await db.exec("create or replace function public.is_manager() returns boolean language sql as $$select true$$");
const m1 = await one("select * from matches where edition2_code = 'M01'");
const m2 = await one("select * from matches where edition2_code = 'M02'");
await db.exec(`update matches set status = 'live', youtube_id = 'jfKfPfyJRdk' where id = ${m1.id};
  select record_play(${m1.id}, ${m1.team_a_id}, null, 'fg3', 1); select record_play(${m1.id}, ${m1.team_b_id}, null, 'foul', 1);
  update matches set quarter = 2 where id = ${m1.id}; select finish_match(${m1.id});
  update matches set status = 'live' where id = ${m2.id}; select record_play(${m2.id}, ${m2.team_a_id}, null, 'fg2', 1);`);
const pid = (await one('select id from players where id >= 1000 order by id limit 1')).id;
const passage = (await one(`select public.dunk_annoncer(1, ${pid}, null) id`)).id;
await db.exec(`insert into dunk_notes (passage_id, appareil, note) values (${passage}, 'appareil-test-1', 9);
  insert into fan_votes (match_id, player_id, device_id) values (${m1.id}, ${pid}, 'appareil-test-1');
  insert into predictions (match_id, team_id, device_id) values (${m2.id}, ${m2.team_a_id}, 'appareil-test-1');
  update screen_state set state = '{"mode":"team","teamId":1001,"title":"Nouvelle équipe","stream":"jfKfPfyJRdk","dunk":{"juges":3,"tours":[3],"public":false},"at":1}'::jsonb where id = 1;`);
assert.equal((await one(`select status from matches where id = ${m1.id}`)).status, 'finished');
const promoted = await one(`select count(*)::int n from matches n join matches m on m.next_match_id = n.id where m.id = ${m1.id} and (n.team_a_id = ${m1.team_a_id} or n.team_b_id = ${m1.team_a_id})`);
assert.equal(promoted.n, 1, 'le vainqueur des essais a été poussé au tour suivant');

// la remise à zéro
await db.exec(readFileSync('supabase/remise-a-zero-apres-tests.sql', 'utf8'));
const s = await one(`select
  (select count(*)::int from matches where edition_id = 2 and status <> 'scheduled') pas_a_venir,
  (select count(*)::int from matches where edition_id = 2 and (score_team_a <> 0 or score_team_b <> 0 or team_a_fouls <> 0 or team_b_fouls <> 0 or quarter <> 1)) pas_a_zero,
  (select count(*)::int from matches where edition_id = 2 and (youtube_id is not null or started_at is not null or finished_at is not null)) traces,
  (select count(*)::int from plays p join matches m on m.id = p.match_id where m.edition_id = 2) actions,
  (select count(*)::int from player_stats p join matches m on m.id = p.match_id where m.edition_id = 2) feuilles,
  (select count(*)::int from dunk_passages where edition_id = 2) passages,
  (select count(*)::int from dunk_notes) notes,
  (select count(*)::int from fan_votes) votes,
  (select count(*)::int from predictions) pronos`);
assert.deepEqual(s, { pas_a_venir: 0, pas_a_zero: 0, traces: 0, actions: 0, feuilles: 0, passages: 0, notes: 0, votes: 0, pronos: 0 });
const after = await rows('select id, team_a_id, team_b_id, start_time, edition2_code from matches where edition_id = 2 order by id');
assert.deepEqual(after, before, 'le programme (équipes, horaires, codes) revient exactement à son état de départ');
const regie = (await one('select state from screen_state where id = 1')).state;
assert.equal(regie.mode, 'auto', 'la régie revient en mode automatique');
assert.ok(!('stream' in regie) && !('teamId' in regie) && !('title' in regie), 'le direct et la révélation des essais sont retirés');
assert.deepEqual(regie.dunk, { juges: 3, tours: [3], public: false }, 'le format du concours de dunk est gardé');
assert.ok(regie.at > 1e12, 'la régie porte une date récente (les téléphones la prennent en compte)');
const archive = await one('select count(*)::int n from player_stats p join matches m on m.id = p.match_id where m.edition_id = 1');
assert.ok(archive.n > 0, "l'archive de l'Édition II n'est pas touchée");
console.log('remise à zéro vérifiée :', s, `· archive intacte (${archive.n} lignes de stats)`);
await db.close();
