// Scénarios 2 et 3 de la revue SQL, sur une copie locale (PGlite) des fichiers 01 à 15.
//   2. Après la clôture d'une demi-finale, une correction change le vainqueur.
//   3. On rejoue l'import des effectifs avec un classeur corrigé.
// Le scénario 1 (deux connexions simultanées) est dans test-deux-connexions.mjs.
// Lancer : npm run test:scenarios          (SANS_CORRECTIF=1 : sans les fichiers 13 à 15)
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('./nouveau-projet/', import.meta.url);
const read = (f) => readFileSync(new URL(f, dir), 'utf8');
const sansCorrectif = !!process.env.SANS_CORRECTIF;
const db = new PGlite();
let fails = 0;
const ok = (cond, label, extra = '') => {
  if (!cond) fails++;
  console.log(cond ? 'OK   ' : 'ÉCHEC', label, extra);
};
const rows = async (q) => (await db.query(q)).rows;
const one = async (q) => (await rows(q))[0];
const tryExec = async (sql) => {
  try {
    await db.exec(sql);
    return null;
  } catch (e) {
    try { await db.exec('rollback'); } catch { /* rien */ }
    return e.message;
  }
};

const DIR = '11111111-1111-1111-1111-111111111111';
await db.exec(`create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
  create publication supabase_realtime;
  insert into auth.users values ('${DIR}', 'direction@x');`);
const fichiers = readdirSync(dir).filter((f) => /^\d\d_.*\.sql$/.test(f) && !f.startsWith('03_')).sort()
  .filter((f) => !(sansCorrectif && /^1[345]_/.test(f)));
for (const f of fichiers) await db.exec(read(f));
await db.exec(`insert into public.staff (user_id, role) values ('${DIR}', 'admin'); select set_config('request.uid', '${DIR}', false);`);
console.log(`${fichiers.length} fichiers appliqués${sansCorrectif ? ' (SANS les correctifs 13 à 15)' : ''}\n`);

/* ------------------------------------------------------------------
   Scénario 2 : correction après la clôture d'une demi-finale
------------------------------------------------------------------- */
console.log('— Scénario 2 : correction après la clôture d’une demi-finale');
const code = async (c) => one(`select * from matches where edition2_code = '${c}'`);
const equipe = async (c) => (await one(`select id from teams where edition2_code = '${c}'`)).id;
const [A, B, C, D] = [await equipe('E02'), await equipe('E07'), await equipe('E10'), await equipe('E14')];
const m13 = await code('M13');
const m14 = await code('M14');
const m16 = await code('M16');
const panier = (m, team, kind = 'fg2') => db.query(`select id from record_play(${m}, ${team}, null, '${kind}', 1, gen_random_uuid())`);
// demi-finale M13 : A gagne 2-0, clôture → A en finale (place A)
await db.exec(`update matches set team_a_id = ${A}, team_b_id = ${B} where id = ${m13.id}; update matches set status = 'live' where id = ${m13.id}`);
const p13a = (await panier(m13.id, A)).rows[0].id;
await db.exec(`select finish_match(${m13.id})`);
ok((await code('M16')).team_a_id === A, 'clôture : le vainqueur de la demi-finale monte en finale');
// la table corrige : le panier était pour B, et B en a marqué un autre (2-0 → 0-3)
await panier(m13.id, B, 'fg3');
await db.exec(`select delete_play(${p13a})`);
const corr = await code('M13');
ok(corr.score_team_a === 0 && corr.score_team_b === 3 && corr.status === 'finished', 'la correction est enregistrée sur la demi-finale clôturée', `${corr.score_team_a}-${corr.score_team_b}`);
ok((await code('M16')).team_a_id === B, 'finale encore programmée : le qualifié suit la correction (B remplace A)', `place A = ${(await code('M16')).team_a_id === A ? 'A (ancien vainqueur)' : 'B'}`);
// une correction qui donnerait une égalité reste refusée
const egal = await tryExec(`select record_play(${m13.id}, ${A}, null, 'fg3', 1, gen_random_uuid())`);
ok(!!egal && /egalite/.test(egal), 'une correction qui mène à l’égalité est refusée', egal ? '(egalite)' : '→ acceptée');
// l'autre demi-finale, puis la finale commence
await db.exec(`update matches set team_a_id = ${C}, team_b_id = ${D} where id = ${m14.id}; update matches set status = 'live' where id = ${m14.id}`);
await panier(m14.id, C);
await db.exec(`select finish_match(${m14.id}); update matches set status = 'live' where id = ${m16.id}`);
const finale = await code('M16');
ok(finale.team_a_id === B && finale.team_b_id === C && finale.status === 'live', 'la finale commence : B contre C');
// nouvelle correction sur M13 qui redonne la victoire à A pendant que la finale se joue
await panier(m13.id, A, 'fg2');
await panier(m13.id, A, 'fg2');
const apres = await code('M13');
ok(apres.score_team_a === 4 && apres.score_team_b === 3, 'correction pendant la finale : enregistrée (4-3, A gagne)');
ok((await code('M16')).team_a_id === B, 'finale commencée : l’équipe engagée n’est pas changée en silence');
let conflits = [];
try {
  conflits = await rows(`select match_code, suivant_code, suivant_statut, vainqueur_selon_score, equipe_engagee from conflits_qualification`);
} catch (e) {
  conflits = null;
}
ok(Array.isArray(conflits) && conflits.length === 1 && conflits[0].match_code === 'M13' && conflits[0].vainqueur_selon_score === A && conflits[0].equipe_engagee === B,
  'le conflit est visible pour la Direction (M13 → M16)', conflits === null ? '→ aucune vue des conflits' : JSON.stringify(conflits));
// la Direction annule la correction : le conflit disparaît
await db.exec(`select undo_last_play(${m13.id}); select undo_last_play(${m13.id})`);
const resolu = conflits === null ? null : await rows(`select * from conflits_qualification`);
ok(resolu !== null && resolu.length === 0, 'correction annulée : plus de conflit');

/* ------------------------------------------------------------------
   Scénario 3 : rejouer l'import des effectifs avec un classeur corrigé
------------------------------------------------------------------- */
console.log('\n— Scénario 3 : rejouer l’import des effectifs');
const sql11 = read('11_programme_officiel.sql');
/** le script 11 avec un classeur modifié (même format, mêmes codes) */
const classeur = (modifEquipes, modifJoueurs) => {
  const swap = (sql, table, fn) => {
    const start = sql.indexOf(`create temporary table ${table}`);
    const a = sql.indexOf("jsonb_to_recordset('", start) + "jsonb_to_recordset('".length;
    const b = sql.indexOf("]'", a) + 1;
    const data = JSON.parse(sql.slice(a, b).replaceAll("''", "'"));
    fn(data);
    return sql.slice(0, a) + JSON.stringify(data).replaceAll("'", "''") + sql.slice(b);
  };
  return swap(swap(sql11, 'import_teams', modifEquipes), 'import_players', modifJoueurs);
};
const joueur = (c) => one(`select id, name, avatar_url, archive_player_id, team_id from players where edition2_code = '${c}'`);
const ids = async () => (await rows(`select edition2_code c, id from players where edition2_code is not null union all select edition2_code, id from teams where edition2_code is not null order by 1`)).map((r) => `${r.c}:${r.id}`).join(',');
const idsAvant = await ids();
const archive1 = (await one(`select id from players where edition2_code is null order by id limit 1`)).id;
const archive2 = (await one(`select id from players where edition2_code is null order by id desc limit 1`)).id;
const j002 = await joueur('J002');
// corrections du staff (depuis l'espace organisation)
await db.exec(`update players set name = 'Mouhamed Seyni (corrigé)' where edition2_code = 'J002';
  update players set avatar_url = '/portraits/edition-2/J003-staff.webp' where edition2_code = 'J003';
  update players set archive_player_id = ${archive1} where edition2_code = 'J004';
  update teams set name = 'NO EXCUSES' where edition2_code = 'E03';`);
// 1) le même classeur rejoué : rien ne bouge
const err1 = await tryExec(sql11);
ok(!err1, 'le script d’import se rejoue sans erreur', err1 ?? '');
ok((await ids()) === idsAvant, 'identifiants inchangés, aucun doublon');
ok((await joueur('J002')).name === 'Mouhamed Seyni (corrigé)' && (await joueur('J003')).avatar_url === '/portraits/edition-2/J003-staff.webp' && (await joueur('J004')).archive_player_id === archive1,
  'les corrections du staff et le lien vers l’Édition I sont conservés');
// 2) le classeur corrigé : nom, portrait, lien d'archive, nom d'équipe
const corrige = classeur(
  (t) => {
    t.find((x) => x.code === 'E01').name = 'BRIGADE FANTÔME 242';
    t.find((x) => x.code === 'E03').name = 'NO EXCUSE'; // inchangé : la correction du staff doit rester
  },
  (p) => {
    p.find((x) => x.code === 'J001').name = 'Kissoka Énock';
    p.find((x) => x.code === 'J002').name = 'Mouhamed Seyni M.'; // le staff l'avait corrigé autrement
    p.find((x) => x.code === 'J005').photo = '/portraits/edition-2/J005.webp';
    p.find((x) => x.code === 'J006').hist = archive2;
  },
);
const err2 = await tryExec(corrige);
ok(!err2, 'le classeur corrigé s’importe', err2 ?? '');
ok((await ids()) === idsAvant, 'identifiants toujours inchangés (150 joueurs, 16 équipes)');
ok((await joueur('J001')).name === 'Kissoka Énock', 'correction de nom du classeur appliquée', `→ « ${(await joueur('J001')).name} »`);
ok((await joueur('J005')).avatar_url === '/portraits/edition-2/J005.webp', 'nouveau portrait du classeur appliqué', `→ ${(await joueur('J005')).avatar_url}`);
ok((await joueur('J006')).archive_player_id === archive2, 'nouveau lien vers l’Édition I appliqué');
ok((await one(`select name from teams where edition2_code = 'E01'`)).name === 'BRIGADE FANTÔME 242', 'correction de nom d’équipe appliquée');
ok((await joueur('J002')).name === 'Mouhamed Seyni (corrigé)', 'nom corrigé par le staff : conservé face au classeur');
ok((await one(`select name from teams where edition2_code = 'E03'`)).name === 'NO EXCUSES', 'nom d’équipe corrigé par le staff : conservé');
ok((await joueur('J003')).avatar_url === '/portraits/edition-2/J003-staff.webp' && (await joueur('J004')).archive_player_id === archive1, 'portrait et lien d’archive du staff : conservés (absents du classeur)');
ok((await joueur('J002')).id === j002.id, 'même identifiant pour le joueur corrigé');
let desaccords = null;
try {
  desaccords = await rows(`select entite, code, champ, valeur_site, valeur_classeur from import_desaccords order by code`);
} catch { /* table absente */ }
ok(Array.isArray(desaccords) && desaccords.length === 1 && desaccords[0].code === 'J002' && desaccords[0].valeur_classeur === 'Mouhamed Seyni M.',
  'le désaccord staff / classeur est noté pour la Direction', desaccords === null ? '→ aucune trace' : JSON.stringify(desaccords));
// 3) le classeur corrigé rejoué une 2e fois : rien ne bouge, pas de nouveau désaccord
const avant3 = JSON.stringify(await rows(`select edition2_code, name, avatar_url, archive_player_id, team_id, captain from players where edition2_code is not null order by 1`));
await tryExec(corrige);
const apres3 = JSON.stringify(await rows(`select edition2_code, name, avatar_url, archive_player_id, team_id, captain from players where edition2_code is not null order by 1`));
ok(avant3 === apres3 && (desaccords === null || (await rows('select * from import_desaccords')).length === 1), 'rejoué une 2e fois : rien ne change');

await db.close();
console.log(fails ? `\n${fails} échec(s)` : '\nTout est vert.');
process.exit(fails ? 1 : 0);
