import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('le dernier score et la feuille restent disponibles après une lecture interrompue', async (t) => {
  const origin = 'https://hoops-test.invalid';
  const server = await createServer({
    configFile: false,
    envDir: false,
    cacheDir: 'node_modules/.cache/hoops-data-test',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, watch: null },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(origin),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('public-test-key'),
    },
  });
  t.after(() => server.close());
  const storage = new Map();
  const teams = [{ id: 1, name: 'Équipe A' }, { id: 2, name: 'Équipe B' }];
  const match = { id: 1400, edition_id: 2, team_a_id: 1, team_b_id: 2, status: 'live', start_time: '2026-12-12T12:00:00Z', score_team_a: 104, score_team_b: 101 };
  const tables = {
    teams, matches: [match], players: [{ id: 7, name: 'Joueur A', team_id: 1 }],
    player_stats: [{ id: 1, match_id: 1400, player_id: 7, team_id: 1, points: 12 }],
  };
  let fails = () => false;
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    assert.equal(url.origin, origin);
    const table = url.pathname.split('/').pop();
    const offset = Number(url.searchParams.get('offset')) || 0;
    if (fails(table, offset)) return Response.json({ code: 'TEST', message: 'Lecture interrompue' }, { status: 400 });
    const limit = Number(url.searchParams.get('limit')) || 1000;
    return Response.json((tables[table] ?? []).slice(offset, offset + limit));
  });
  const { loadTournament, loadFallback, reloadTable } = await server.ssrLoadModule('/src/data/source.ts');
  // Seul le stockage et le minuteur de la page sont nécessaires aux lectures publiques.
  globalThis.window = { setTimeout, clearTimeout };
  globalThis.localStorage = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  t.after(() => { delete globalThis.window; delete globalThis.localStorage; });

  const initial = await loadTournament();
  assert.equal(initial.source, 'supabase');
  match.score_team_a = 108;
  const updated = await reloadTable(initial, 'matches');
  assert.equal(updated.matches[0].scoreA, 108);
  assert.equal((await loadFallback()).matches[0].scoreA, 108);

  // La première page réussit. La deuxième échoue, aucune liste tronquée ne doit être publiée.
  tables.matches = Array.from({ length: 1001 }, (_, i) => ({ ...match, id: 1400 + i }));
  fails = (table, offset) => table === 'matches' && offset === 1000;
  const partial = await loadTournament(updated);
  assert.equal(partial.source, 'cache');
  assert.deepEqual(partial.matches, updated.matches);
  assert.deepEqual((await loadFallback()).matches, updated.matches);

  tables.matches = [match];
  match.score_team_a = 111;
  fails = (table) => table === 'player_stats';
  const noStats = await loadTournament(partial);
  assert.equal(noStats.matches[0].scoreA, 111);
  assert.equal(noStats.statsUnavailable, true);
  assert.equal(noStats.stats[0].pts, 12);
  const cached = await loadFallback();
  assert.equal(cached.statsUnavailable, true);
  assert.equal(cached.matches[0].scoreA, 111);
  assert.equal(cached.stats[0].pts, 12);

  storage.clear();
  const firstPartial = await loadTournament();
  assert.equal(firstPartial.statsUnavailable, true);
  assert.equal((await loadFallback()).matches[0].scoreA, 111);

  fails = () => false;
  tables.player_stats = [];
  const recovered = await loadTournament(noStats);
  assert.equal(recovered.statsUnavailable, false);
  assert.deepEqual(recovered.stats, []);
  storage.clear();
  fails = (table) => table === 'teams';
  const memory = await loadTournament(recovered);
  assert.equal(memory.matches[0].scoreA, 111);
  assert.equal(memory.source, 'cache');
});
