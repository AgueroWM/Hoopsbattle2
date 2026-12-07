// Scénario 1 de la revue SQL : deux statisticiens saisissent en même temps,
// l'un perd sa connexion et renvoie son action. Vrai PostgreSQL 17 (pas PGlite : il faut
// plusieurs connexions simultanées), lancé en local et jeté à la fin.
//
// Prérequis (une fois, sans toucher package.json) :
//   npm i --no-save embedded-postgres@17.12.0-beta.19 pg
// ou bien un dossier qui les contient déjà : PG_TEST_MODULES=<dossier avec node_modules>
// Lancer : npm run test:sql:connexions        (SANS_CORRECTIF=1 : sans les migrations 13 à 15)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

const here = path.dirname(fileURLToPath(import.meta.url));
async function load(name, entry) {
  try {
    return (await import(name)).default;
  } catch {
    const dir = process.env.PG_TEST_MODULES;
    if (!dir) {
      console.log(`Module « ${name} » absent. Installe-le sans toucher package.json :\n  npm i --no-save embedded-postgres@17.12.0-beta.19 pg\nou indique un dossier : PG_TEST_MODULES=<dossier>`);
      process.exit(2);
    }
    return (await import(pathToFileURL(path.join(dir, 'node_modules', name, entry)).href)).default;
  }
}
const EmbeddedPostgres = await load('embedded-postgres', 'dist/index.js');

const MIG = path.join(here, 'edition-2-cli', 'supabase', 'migrations');
const sansCorrectif = !!process.env.SANS_CORRECTIF;
const files = fs.readdirSync(MIG).filter((f) => f.endsWith('.sql')).sort()
  .filter((f) => !(sansCorrectif && /_1[345]_/.test(f)));

let fails = 0;
const ok = (cond, label, extra = '') => {
  if (!cond) fails++;
  console.log(cond ? 'OK   ' : 'ÉCHEC', label, extra);
};

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoops-pg-'));
const port = 55000 + Math.floor(Math.random() * 2000);
const pg = new EmbeddedPostgres({ databaseDir: dataDir, user: 'postgres', password: 'local-test', port, persistent: false, initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => {}, onError: () => {} });
const DIR = '11111111-1111-1111-1111-111111111111';
const S1 = '22222222-2222-2222-2222-222222222222';
const S2 = '55555555-5555-5555-5555-555555555555';
const clients = [];
try {
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('hoops');
  const connect = async (uid) => {
    const c = pg.getPgClient('hoops');
    await c.connect();
    c.on('error', () => {});
    if (uid) await c.query(`select set_config('request.uid', $1, false)`, [uid]);
    clients.push(c);
    return c;
  };
  const admin = await connect(null);
  await admin.query(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    create publication supabase_realtime;
    insert into auth.users values ('${DIR}', 'direction@x'), ('${S1}', 'stats1@x'), ('${S2}', 'stats2@x');`);
  for (const f of files) await admin.query(fs.readFileSync(path.join(MIG, f), 'utf8'));
  console.log(`PostgreSQL 17 local · ${files.length} migrations appliquées${sansCorrectif ? ' (SANS les correctifs 13 à 15)' : ''}`);
  await admin.query(`insert into public.staff (user_id, role) values ('${DIR}', 'admin'), ('${S1}', 'stats'), ('${S2}', 'stats')`);

  const one = async (c, q, p) => (await c.query(q, p)).rows[0];
  const m = await one(admin, `select id, team_a_id a, team_b_id b from matches where edition2_code = 'M01'`);
  const pa = (await one(admin, `select id from players where team_id = $1 order by roster_order limit 1`, [m.a])).id;
  const pb = (await one(admin, `select id from players where team_id = $1 order by roster_order limit 1`, [m.b])).id;
  await admin.query(`update matches set status = 'live' where id = $1`, [m.id]);
  const play = (c, team, player, kind, client) => c.query(`select id from record_play($1, $2, $3, $4, 1, $5)`, [m.id, team, player, kind, client]);
  const etat = () => one(admin, `
    select m.score_team_a sa, m.score_team_b sb,
           (select count(*)::int from plays where match_id = m.id) n,
           (select coalesce(sum(points), 0)::int from player_stats where match_id = m.id) pts_fiches,
           (select score_a from plays where match_id = m.id order by id desc limit 1) ja,
           (select score_b from plays where match_id = m.id order by id desc limit 1) jb
      from matches m where m.id = $1`, [m.id]);

  // 1. deux paniers au même instant + renvoi de la même action pendant que la 1re n'est pas finie
  const s1 = await connect(S1);
  const s2 = await connect(S2);
  const s1bis = await connect(S1); // le téléphone du statisticien 1, reconnecté, renvoie
  const U1 = randomUUID();
  await s1.query('begin');
  await play(s1, m.a, pa, 'fg2', U1);
  const p2 = play(s2, m.b, pb, 'fg3', randomUUID());
  const p3 = play(s1bis, m.a, pa, 'fg2', U1);
  await new Promise((r) => setTimeout(r, 400));
  const waiting = await one(admin, `select count(*)::int n from pg_stat_activity where datname = 'hoops' and wait_event_type = 'Lock'`);
  ok(waiting.n === 2, 'les deux autres saisies attendent vraiment (verrou du match)', `en attente : ${waiting.n}`);
  await s1.query('commit');
  const [r2, r3] = await Promise.all([p2, p3]);
  ok(r2.rows[0].id !== null && r3.rows[0].id === null, 'le panier du 2e statisticien passe, le renvoi est ignoré');
  let e = await etat();
  ok(e.sa === 2 && e.sb === 3 && e.n === 2, 'score 2-3, deux actions au journal', JSON.stringify(e));
  ok(e.pts_fiches === 5 && e.ja === 2 && e.jb === 3, 'fiches joueurs (5 pts) et score du journal cohérents');

  // 2. coupure AVANT l'enregistrement : la transaction meurt, le renvoi compte une seule fois
  const coupe = await connect(S1);
  const U3 = randomUUID();
  await coupe.query('begin');
  await play(coupe, m.a, pa, 'fg2', U3);
  const pid = (await one(coupe, 'select pg_backend_pid() pid')).pid;
  await admin.query('select pg_terminate_backend($1)', [pid]);
  await play(s1bis, m.a, pa, 'fg2', U3);
  await play(s1bis, m.a, pa, 'fg2', U3);
  e = await etat();
  ok(e.sa === 4 && e.n === 3, 'connexion coupée avant validation : le renvoi compte une fois', JSON.stringify(e));

  // 3. rafale : 2 statisticiens × 25 actions en parallèle, avec renvois
  const ids = [...Array(25)].map(() => [randomUUID(), randomUUID()]);
  const suite = async (fn) => { for (let i = 0; i < 25; i++) await fn(i); };
  await Promise.all([
    suite((i) => play(s1, m.a, pa, i % 3 ? 'fg2' : 'ft', ids[i][0])),
    suite((i) => play(s1bis, m.a, pa, i % 3 ? 'fg2' : 'ft', ids[i][0])), // renvoi de chaque action
    suite((i) => play(s2, m.b, pb, i % 2 ? 'fg3' : 'reb', ids[i][1])),
  ]);
  e = await etat();
  const attendu = { sa: 4 + 25 * 0 + [...Array(25).keys()].reduce((s, i) => s + (i % 3 ? 2 : 1), 0), sb: 3 + [...Array(25).keys()].reduce((s, i) => s + (i % 2 ? 3 : 0), 0) };
  ok(e.sa === attendu.sa && e.sb === attendu.sb && e.n === 53, 'rafale parallèle : chaque action compte une fois', `${JSON.stringify(e)} attendu ${JSON.stringify(attendu)}, 53 actions`);
  ok(e.pts_fiches === e.sa + e.sb && e.ja === e.sa && e.jb === e.sb, 'rafale : fiches joueurs et journal égaux au score');

  // 4. « Annuler » : le statisticien 1 annule SA dernière action, pas celle du statisticien 2
  const U4 = randomUUID();
  await play(s1, m.a, pa, 'fg2', U4);
  await play(s2, m.b, pb, 'fg3', randomUUID());
  const avant = await etat();
  let nouvelle = true;
  try {
    await s1.query(`select undo_last_play($1, $2)`, [m.id, U4]);
  } catch {
    nouvelle = false; // ancienne fonction (sans p_client_id)
    await s1.query(`select undo_last_play($1)`, [m.id]);
  }
  e = await etat();
  ok(e.sa === avant.sa - 2 && e.sb === avant.sb, 'Annuler retire l’action de celui qui annule, pas celle de l’autre', `avant ${avant.sa}-${avant.sb}, après ${e.sa}-${e.sb}`);

  // 5. l'annulation est renvoyée après une coupure : rien de plus n'est retiré
  const avant2 = await etat();
  if (nouvelle) await s1.query(`select undo_last_play($1, $2)`, [m.id, U4]);
  else await s1.query(`select undo_last_play($1)`, [m.id]);
  e = await etat();
  ok(e.n === avant2.n && e.sa === avant2.sa && e.sb === avant2.sb, 'Annuler renvoyé deux fois : une seule action retirée', `actions ${avant2.n} → ${e.n}`);

  // 6. ancienne console (sans identifiant) : seule la dernière action DE CE COMPTE est retirée
  await play(s1, m.a, pa, 'ft', randomUUID());
  await play(s2, m.b, pb, 'fg2', randomUUID());
  const avant3 = await etat();
  await s1.query(`select undo_last_play($1)`, [m.id]);
  e = await etat();
  ok(e.sa === avant3.sa - 1 && e.sb === avant3.sb, 'Annuler sans identifiant : la dernière action de ce statisticien', `avant ${avant3.sa}-${avant3.sb}, après ${e.sa}-${e.sb}`);
} catch (err) {
  fails++;
  console.log('ÉCHEC', 'erreur inattendue', '→', err.message);
} finally {
  for (const c of clients) await c.end().catch(() => {});
  await pg.stop().catch(() => {});
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(fails ? `\n${fails} échec(s)` : '\nTout est vert.');
process.exit(fails ? 1 : 0);
