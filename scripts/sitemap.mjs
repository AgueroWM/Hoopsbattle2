// Plan du site pour Google (dist/sitemap.xml), écrit après le build.
// Les pages fixes, plus chaque équipe, joueur et match publiés dans la base (lecture publique).
// Ne fait jamais échouer le build : sans réseau, le plan garde au moins les pages fixes.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const SITE = 'https://www.hoopscg.com';
const STATIC = ['/', '/live', '/matchs', '/joueurs', '/classements', '/equipes', '/slam-dunk', '/edition-2', '/edition-1'];

function supabaseConfig() {
  const src = readFileSync(new URL('../src/lib/supabase.ts', import.meta.url), 'utf8');
  const url = process.env.VITE_SUPABASE_URL || /BASE_URL = '([^']+)'/.exec(src)?.[1];
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || /BASE_KEY = '([^']+)'/.exec(src)?.[1];
  return { url, key };
}

async function rows(table, select) {
  const { url, key } = supabaseConfig();
  if (!url || !key) return [];
  const res = await fetch(`${url}/rest/v1/${table}?select=${select}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`${table} ${res.status}`);
  return res.json();
}

const urls = STATIC.map((p) => ({ loc: SITE + p, priority: p === '/' ? '1.0' : '0.8', freq: p === '/live' || p === '/' ? 'hourly' : 'daily' }));
try {
  const [teams, players, matches] = await Promise.all([
    rows('teams', 'id'),
    rows('players', 'id'),
    rows('matches', 'id,team_a_id,team_b_id'),
  ]);
  for (const t of teams) urls.push({ loc: `${SITE}/equipe/${t.id}`, priority: '0.6', freq: 'daily' });
  for (const p of players) urls.push({ loc: `${SITE}/joueur/${p.id}`, priority: '0.5', freq: 'daily' });
  for (const m of matches) if (m.team_a_id && m.team_b_id) urls.push({ loc: `${SITE}/match/${m.id}`, priority: '0.6', freq: 'hourly' });
} catch (e) {
  console.warn('sitemap : base injoignable, pages fixes seulement (' + e.message + ')');
}

const today = new Date().toISOString().slice(0, 10);
const xml =
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${today}</lastmod><changefreq>${u.freq}</changefreq><priority>${u.priority}</priority></url>`).join('\n') +
  '\n</urlset>\n';
if (existsSync(new URL('../dist/', import.meta.url))) {
  writeFileSync(new URL('../dist/sitemap.xml', import.meta.url), xml);
  console.log(`sitemap : ${urls.length} adresses`);
}
