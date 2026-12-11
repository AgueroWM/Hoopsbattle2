// Copie de secours de l'Édition III (src/data/edition2-opening.json) : équipes, effectifs, programme.
// Le site l'affiche si la base ne répond pas (coupure réseau). À relancer après une correction d'effectif :
//   npm run snapshot
// Lecture publique seulement (mêmes droits que le site). Le programme n'est copié que si aucun match
// n'a commencé : la copie décrit l'ouverture du tournoi, sans score.
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('../src/data/edition2-opening.json', import.meta.url);
const ED = 2;

function supabaseConfig() {
  const src = readFileSync(new URL('../src/lib/supabase.ts', import.meta.url), 'utf8');
  const url = process.env.VITE_SUPABASE_URL || /BASE_URL = '([^']+)'/.exec(src)?.[1];
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || /BASE_KEY = '([^']+)'/.exec(src)?.[1];
  return { url, key };
}

async function rows(table, query) {
  const { url, key } = supabaseConfig();
  const res = await fetch(`${url}/rest/v1/${table}?${query}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`${table} : ${res.status} ${await res.text()}`);
  return res.json();
}

const before = JSON.parse(readFileSync(FILE, 'utf8'));
const cols = (t) => Object.keys(before[t][0]).join(',');

const edition_teams = await rows('edition_teams', `select=${cols('edition_teams')}&edition_id=eq.${ED}&order=sort_order,team_id`);
const ids = edition_teams.map((e) => e.team_id).join(',');
const [teams, players, editions, matches] = await Promise.all([
  rows('teams', `select=${cols('teams')}&id=in.(${ids})&order=id`),
  rows('players', `select=${cols('players')}&team_id=in.(${ids})&order=id`),
  rows('editions', `select=${cols('editions')}&id=eq.${ED}`),
  rows('matches', `select=${cols('matches')}&edition_id=eq.${ED}&order=id`),
]);

if (teams.length !== edition_teams.length || !players.length || editions.length !== 1) {
  throw new Error(`Lecture incomplète (${teams.length} équipes, ${players.length} joueurs) : fichier inchangé.`);
}
const started = matches.filter((m) => m.status !== 'scheduled');
const keepMatches = started.length > 0 || matches.length === 0;
if (keepMatches) console.log(`Programme non copié (${started.length} match(s) déjà commencé(s)) : l'ancien est gardé.`);

const next = { teams, players, matches: keepMatches ? before.matches : matches, editions, edition_teams, copied_at: new Date().toISOString() };
writeFileSync(FILE, JSON.stringify(next));

const perTeam = Object.fromEntries(teams.map((t) => [t.name, players.filter((p) => p.team_id === t.id).length]));
const was = new Set(before.players.map((p) => p.id));
const now = new Set(players.map((p) => p.id));
console.log(`Copie à jour : ${teams.length} équipes, ${players.length} joueurs, ${next.matches.length} matchs.`);
console.log(`Joueurs ajoutés : ${players.filter((p) => !was.has(p.id)).length} · retirés : ${before.players.filter((p) => !now.has(p.id)).length}`);
console.log('Par équipe :', perTeam);
