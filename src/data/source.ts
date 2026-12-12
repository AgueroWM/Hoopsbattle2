import { publicData as supabase } from '../lib/supabase';
import { essai } from '../lib/essai';
import { prettyName } from '../lib/format';
import type { EditionInfo, Highlight, Match, MatchStatus, Play, Player, StatLine, Team, Tournament, VoteCount } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const TEAM_PALETTE = ['#ee4f14', '#f7a823', '#2f6bff', '#29d391', '#a855f7', '#ff6b35', '#14b8a6', '#facc15', '#ef4444', '#60a5fa'];
const POSTERS = new Set([15, 18, 19, 20, 21, 22, 25, 26]);
const num = (v: unknown, d = 0) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

const STOP = new Set(['la', 'le', 'les', 'de', 'du', 'des', 'a', 'à', 'qui', 'the']);
/** Code façon NBA : "La Meute" -> MEU, "Les Mercenaires" -> MER, "No Limit" -> NOL */
export function teamCode(name: string) {
  const words = name.split(/\s+/).filter((w) => w && !STOP.has(w.toLowerCase()));
  const clean = (w: string) => w.normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (!words.length) return clean(name).slice(0, 3);
  if (words.length === 1) return clean(words[0]).slice(0, 3);
  if (words.length === 2) return (clean(words[0]).slice(0, 2) + clean(words[1])[0]).slice(0, 3);
  return words.slice(0, 3).map((w) => clean(w)[0]).join('');
}

export function mapTeam(r: Row): Team {
  const color = r.color && r.color !== '#000000' ? r.color : TEAM_PALETTE[num(r.id) % TEAM_PALETTE.length];
  const name = prettyName(r.name) || 'À déterminer';
  return {
    id: num(r.id),
    name,
    short: r.short_name || teamCode(name),
    logo: r.logo_url || null,
    color,
  };
}

export function mapPlayer(r: Row): Player {
  return {
    id: num(r.id),
    name: prettyName(r.name) || 'Joueur',
    captain: r.captain === true,
    archivePlayerId: r.archive_player_id == null ? null : num(r.archive_player_id),
    teamId: r.team_id === null || r.team_id === undefined ? null : num(r.team_id),
    number: r.number === null || r.number === undefined ? null : num(r.number),
    position: r.position || null,
    avatar: r.avatar_url || null,
  };
}

export function mapMatch(r: Row): Match {
  // horaire absent ou illisible : on garde le match, affiché « maintenant », plutôt que « Invalid Date »
  const start = r.start_time && !Number.isNaN(Date.parse(r.start_time)) ? r.start_time : new Date().toISOString();
  return {
    id: num(r.id),
    editionId: num(r.edition_id, new Date(start) < new Date('2026-06-01') ? 1 : 2),
    teamA: r.team_a_id === null || r.team_a_id === undefined ? null : num(r.team_a_id),
    teamB: r.team_b_id === null || r.team_b_id === undefined ? null : num(r.team_b_id),
    scoreA: Math.max(0, num(r.score_team_a)),
    scoreB: Math.max(0, num(r.score_team_b)),
    status: (['scheduled', 'live', 'finished'].includes(r.status) ? r.status : 'scheduled') as MatchStatus,
    start,
    // « 2 », « Q2 » ou 2 : on garde le chiffre ; borné de 1 à 8 (4 quart-temps + prolongations)
    period: Math.max(1, num(String(r.quarter ?? '').replace(/\D/g, ''), 1)),
    code: r.edition2_code, pool: r.pool_code, sourceA: r.source_a, sourceB: r.source_b,
    regulationPeriods: r.regulation_periods === 4 ? 4 : 2,
    round: r.round || null,
    stream: r.youtube_id || null,
    nextMatchId: r.next_match_id ? num(r.next_match_id) : null,
    nextSlot: r.next_match_slot === 'A' || r.next_match_slot === 'B' ? r.next_match_slot : null,
    foulsA: num(r.team_a_fouls),
    foulsB: num(r.team_b_fouls),
    review: r.review_text || null,
  };
}

export function mapStat(r: Row): StatLine {
  return {
    matchId: num(r.match_id),
    teamId: r.team_id === null || r.team_id === undefined ? null : num(r.team_id),
    playerId: num(r.player_id),
    pts: num(r.points),
    reb: num(r.rebounds_total),
    ast: num(r.assists),
    stl: num(r.steals),
    blk: num(r.blocks),
    fouls: num(r.fouls),
    ftm: num(r.points_1_made),
    fg2m: num(r.points_2_made),
    fg3m: num(r.points_3_made),
    ftx: num(r.points_1_missed),
    fg2x: num(r.points_2_missed),
    fg3x: num(r.points_3_missed),
  };
}

export function mapPlay(r: Row): Play {
  return {
    id: num(r.id),
    matchId: num(r.match_id),
    teamId: r.team_id ? num(r.team_id) : null,
    playerId: r.player_id ? num(r.player_id) : null,
    kind: r.kind,
    points: num(r.points),
    period: num(r.period, 1),
    scoreA: num(r.score_a),
    scoreB: num(r.score_b),
    note: r.note || null,
    createdAt: r.created_at,
  };
}

function mapHighlight(r: Row): Highlight {
  const id = num(r.id);
  return {
    id,
    title: (r.title || 'Action').trim(),
    mediaType: r.media_type === 'image' ? 'image' : 'video',
    url: r.media_url || r.video_url || '',
    poster: r.poster_url || (POSTERS.has(id) ? `/archive/action-${id}.webp` : null),
    matchId: r.match_id ? num(r.match_id) : null,
    playerId: r.player_id ? num(r.player_id) : null,
  };
}

function build(
  raw: { teams: Row[]; players: Row[]; matches: Row[]; player_stats: Row[]; plays?: Row[]; highlights?: Row[]; vote_counts?: Row[]; editions?: Row[]; edition_teams?: Row[] },
  source: Tournament['source'],
): Tournament {
  const editions = new Map<number, EditionInfo>();
  (raw.editions || []).forEach((r) =>
    editions.set(num(r.id), { id: num(r.id), name: r.name, startsOn: r.starts_on, endsOn: r.ends_on, kickoff: r.kickoff, venue: r.venue, programme: r.programme_annexe ?? [], datesLabel: r.dates_label }),
  );
  const editionTeams = new Map<number, number[]>();
  (raw.edition_teams || [])
    .sort((a, b) => num(a.sort_order, 999) - num(b.sort_order, 999))
    .forEach((r) => {
      const ed = num(r.edition_id);
      editionTeams.set(ed, [...(editionTeams.get(ed) || []), num(r.team_id)]);
    });
  const teams = new Map<number, Team>();
  raw.teams.forEach((r) => teams.set(num(r.id), mapTeam(r)));
  // Filet : une référence vers une équipe qui n'existe pas (supprimée, faute de frappe) devient « à définir »
  const known = (id: number | null) => (id !== null && teams.has(id) ? id : null);
  for (const [ed, ids] of editionTeams) editionTeams.set(ed, [...new Set(ids)].filter((id) => teams.has(id)));
  const players = new Map<number, Player>();
  raw.players.forEach((r) => {
    const p = mapPlayer(r);
    players.set(p.id, { ...p, teamId: known(p.teamId) });
  });
  const ids = new Set(raw.matches.map((r) => num(r.id)));
  const matches = raw.matches
    .map(mapMatch)
    .map((m) => {
      const teamA = known(m.teamA);
      const teamB = known(m.teamB) === teamA ? null : known(m.teamB); // une équipe ne joue pas contre elle-même
      const nextMatchId = m.nextMatchId !== null && m.nextMatchId !== m.id && ids.has(m.nextMatchId) ? m.nextMatchId : null;
      return { ...m, teamA, teamB, nextMatchId };
    })
    // un match "terminé" sans équipes est un emplacement vide : on l'ignore
    .filter((m) => !(m.status === 'finished' && (m.teamA === null || m.teamB === null)))
    .sort((a, b) => +new Date(a.start) - +new Date(b.start) || a.id - b.id);
  return {
    editions,
    editionTeams,
    teams,
    players,
    matches,
    stats: raw.player_stats.map(mapStat),
    plays: (raw.plays || []).map(mapPlay).sort((a, b) => a.id - b.id),
    highlights: (raw.highlights || []).filter((h) => !h.status || h.status === 'approved').map(mapHighlight),
    votes: (raw.vote_counts || []).map((v): VoteCount => ({ matchId: num(v.match_id), playerId: num(v.player_id), category: v.category, total: num(v.total_votes) })),
    source,
    loadedAt: Date.now(),
  };
}

async function loadDemo(): Promise<Tournament> {
  const data = (await import('./edition1.json')).default as any;
  // changements faits dans l'espace organisation en mode démo (stockés sur cet appareil)
  if (supabase || import.meta.env.PROD) return build(data, 'demo');
  const { applyOverlay } = await import('../admin/api');
  return build(applyOverlay(data), 'demo');
}

/* ------------------------------------------------------------------
   État de la base, pour que le site ne casse jamais :
   - demo            pas de base branchée : archive de l'Édition II
   - ok              base en direct
   - empty           base branchée, tables créées, mais encore vide
   - schema-missing  base branchée mais tables absentes (01_schema.sql pas encore lancé)
   - unreachable     base injoignable (réseau) : on affiche la dernière version reçue
------------------------------------------------------------------- */
export type DbHealth = 'demo' | 'ok' | 'empty' | 'schema-missing' | 'unreachable';
let health: DbHealth = supabase ? 'ok' : 'demo';
export const dbHealth = () => health;
interface ReadError { code?: string }
const missingTable = (code?: string) => code === 'PGRST205' || code === '42P01';

const CACHE_KEY = 'hb_public_tournament_v2';
type RawTournament = Parameters<typeof build>[0];
interface Snapshot { raw: RawTournament; at: number; statsUnavailable?: boolean }

function saveCache(snapshot: Snapshot) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    /* stockage plein ou navigation privée : tant pis, on garde le direct */
  }
}
function readSnapshot(): Snapshot | null {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (!Number.isFinite(c?.at) || !['teams', 'players', 'matches', 'player_stats'].every((key) => Array.isArray(c.raw?.[key]))) return null;
    return c;
  } catch {
    return null;
  }
}

// Le score peut avoir avancé depuis le chargement complet de la feuille.
function cacheMatches(matches: Row[], at: number) {
  const snapshot = readSnapshot();
  if (snapshot && snapshot.at <= at) saveCache({ ...snapshot, at, raw: { ...snapshot.raw, matches } });
}

/** Lecture complète d'une table, page par page : Supabase renvoie au plus 1 000 lignes par requête. */
async function safeSelect(table: string, query?: (q: any) => any, required = false): Promise<Row[]> {
  if (!supabase) return [];
  const PAGE = 1000;
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    let q: any = supabase.from(table).select('*');
    if (query) q = query(q);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    let rows: Row[];
    try {
      const { data, error } = await q.range(from, from + PAGE - 1).abortSignal(controller.signal);
      if (error) {
        if (!required && from === 0 && missingTable(error.code)) return [];
        throw Object.assign(new Error(error.message), { code: error.code, table });
      }
      rows = data ?? [];
    } finally {
      window.clearTimeout(timeout);
    }
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

/** Ordre stable pour que la lecture page par page ne saute ni ne double aucune ligne. */
const byId = (q: any) => q.order('id', { ascending: true });

/** Les actions (plays) de quelques matchs : on ne charge jamais tout l'historique d'un coup. */
export async function loadPlaysFor(matchIds: number[]): Promise<Play[]> {
  if (!supabase || !matchIds.length) return [];
  return (await selectPlays(matchIds)).map(mapPlay);
}

function selectPlays(matchIds: number[]) {
  return safeSelect('plays', (q) => q.in('match_id', matchIds).order('id', { ascending: true }), true);
}

/** Remplace la tranche d'un seul match (actions ou feuille de stats) par sa version à jour. */
export async function reloadMatchSlice(t: Tournament, table: 'plays' | 'player_stats', matchId: number): Promise<Tournament> {
  if (!supabase) return t;
  if (table === 'plays') {
    const fresh = await loadPlaysFor([matchId]);
    return { ...t, plays: [...t.plays.filter((p) => p.matchId !== matchId), ...fresh].sort((a, b) => a.id - b.id) };
  }
  const rows = await safeSelect('player_stats', (q) => byId(q.eq('match_id', matchId)), true).catch(() => null);
  if (!rows) return { ...t, statsUnavailable: true };
  return { ...t, stats: [...t.stats.filter((s) => s.matchId !== matchId), ...rows.map(mapStat)] };
}

/** Votes V1 (vue vote_counts) + votes V3 (vue fan_vote_counts). */
async function loadVotes(): Promise<Row[]> {
  const order = (q: any) => q.order('match_id').order('player_id').order('category');
  const [legacy, v3] = await Promise.all([safeSelect('vote_counts', order), safeSelect('fan_vote_counts', order)]);
  return [...legacy, ...v3];
}

/* Mode essai : les VRAIES données de l'édition (lecture seule), plus ce qu'on a changé sur cet appareil
   (espace organisation, console de match). Rien n'est écrit dans la base. */
let essaiBase: { raw: RawTournament; at: number } | null = null;
async function essaiRaw(): Promise<RawTournament> {
  if (essaiBase && Date.now() - essaiBase.at < 60_000) return essaiBase.raw;
  try {
    const optional = (query: Promise<Row[]>) => query.catch(() => [] as Row[]);
    const [teams, players, matches, player_stats, highlights, vote_counts, editions, edition_teams] = await Promise.all([
      safeSelect('teams', byId, true), safeSelect('players', byId, true), safeSelect('matches', byId, true),
      optional(safeSelect('player_stats', byId)),
      optional(safeSelect('highlights', (q) => q.eq('status', 'approved').eq('media_type', 'video').order('created_at', { ascending: false }).order('id'))),
      optional(loadVotes()), optional(safeSelect('editions', byId)),
      optional(safeSelect('edition_teams', (q) => q.order('edition_id').order('team_id'))),
    ]);
    if (!teams.length && !matches.length) throw new Error('base vide');
    essaiBase = { raw: { teams, players, matches, player_stats, highlights, vote_counts, editions, edition_teams, plays: [] }, at: Date.now() };
  } catch {
    if (essaiBase) return essaiBase.raw;
    const snapshot = readSnapshot();
    if (snapshot) return snapshot.raw;
    const [archive, opening] = await Promise.all([import('./edition1.json'), import('./edition2-opening.json')]);
    const old = archive.default as RawTournament;
    const start = opening.default;
    return {
      ...old, teams: [...old.teams, ...start.teams], players: [...old.players, ...start.players],
      matches: [...old.matches, ...start.matches],
      editions: [...(old.editions ?? []).filter((e) => e.id !== 2), ...start.editions],
      edition_teams: [...(old.edition_teams ?? []).filter((e) => e.edition_id !== 2), ...start.edition_teams],
    };
  }
  return essaiBase.raw;
}

export async function loadTournament(previous: Tournament | null = null): Promise<Tournament> {
  if (supabase && essai()) {
    const [{ applyOverlay }, { applyEssaiPlays }] = await Promise.all([import('../admin/api'), import('../lib/essaiMatch')]);
    return build(applyEssaiPlays(applyOverlay(await essaiRaw())), 'demo');
  }
  if (!supabase) return loadDemo();
  // Seules les lectures intégrales des tables principales permettent de publier un nouvel état.
  // Les tables complémentaires peuvent être provisoirement indisponibles.
  const optional = (query: Promise<Row[]>) => query.catch(() => null);
  try {
    const [teams, players, matches, player_stats, highlights, vote_counts, editions, edition_teams] = await Promise.all([
      safeSelect('teams', byId, true), safeSelect('players', byId, true), safeSelect('matches', byId, true),
      optional(safeSelect('player_stats', byId, true)),
      optional(safeSelect('highlights', (q) => q.eq('status', 'approved').eq('media_type', 'video').order('created_at', { ascending: false }).order('id'))),
      optional(loadVotes()), optional(safeSelect('editions', byId)),
      optional(safeSelect('edition_teams', (q) => q.order('edition_id').order('team_id'))),
    ]);
    if (!teams.length && !matches.length) {
      health = 'empty';
      return loadDemo();
    }
    const liveIds = matches.filter((m) => m.status === 'live').map((m) => num(m.id));
    const live = liveIds.length ? await optional(selectPlays(liveIds)) : [];
    const partial = [player_stats, highlights, vote_counts, editions, edition_teams, live].some((rows) => rows === null);
    const cached = partial ? readSnapshot()?.raw : undefined;
    const raw: RawTournament = {
      teams, players, matches,
      player_stats: player_stats ?? cached?.player_stats ?? [],
      highlights: highlights ?? cached?.highlights ?? [],
      vote_counts: vote_counts ?? cached?.vote_counts ?? [],
      editions: editions ?? cached?.editions ?? [],
      edition_teams: edition_teams ?? cached?.edition_teams ?? [],
      plays: live ?? cached?.plays?.filter((p) => liveIds.includes(num(p.match_id))) ?? [],
    };
    const prior = previous?.source === 'demo' ? null : previous;
    const next = build(raw, 'supabase');
    if (prior) {
      if (!player_stats) next.stats = prior.stats;
      if (!highlights) next.highlights = prior.highlights;
      if (!vote_counts) next.votes = prior.votes;
      if (!editions) next.editions = prior.editions;
      if (!edition_teams) next.editionTeams = prior.editionTeams;
    }
    if (prior) next.plays = [
      ...prior.plays.filter((p) => live === null || !liveIds.includes(p.matchId)),
      ...(live === null ? [] : next.plays),
    ].sort((a, b) => a.id - b.id);
    next.statsUnavailable = player_stats === null;
    saveCache({ raw, at: next.loadedAt, statsUnavailable: next.statsUnavailable });
    health = 'ok';
    return next;
  } catch (error) {
    const failed = error as ReadError;
    health = missingTable(failed?.code) ? 'schema-missing' : 'unreachable';
    if (previous && previous.source !== 'demo') return { ...previous, source: 'cache' };
    return loadFallback();
  }
}

/** Réseau lent : de quoi afficher tout de suite (dernière version reçue, sinon l'archive), sans attendre la base. */
export async function loadFallback(): Promise<Tournament> {
  const snapshot = readSnapshot();
  if (snapshot) {
    try {
      return { ...build(snapshot.raw, 'cache'), loadedAt: snapshot.at, statsUnavailable: snapshot.statsUnavailable };
    } catch { /* Ancienne copie illisible : l'archive embarquée reste accessible. */ }
  }
  if (supabase && !essai()) {
    const [archive, opening] = await Promise.all([import('./edition1.json'), import('./edition2-opening.json')]);
    const old = archive.default as RawTournament;
    const start = opening.default;
    const tournament = build({
      ...old, teams: [...old.teams, ...start.teams], players: [...old.players, ...start.players],
      matches: [...old.matches, ...start.matches],
      editions: [...(old.editions ?? []).filter(e => e.id !== 2), ...start.editions],
      edition_teams: [...(old.edition_teams ?? []).filter(e => e.edition_id !== 2), ...start.edition_teams],
    }, 'cache');
    // date de la copie (npm run snapshot)
    const copiedAt = 'copied_at' in start ? Date.parse(String(start.copied_at)) : NaN;
    return { ...tournament, loadedAt: Number.isFinite(copiedAt) ? copiedAt : Date.parse('2026-12-07T00:00:00+01:00'), statsUnavailable: true };
  }
  return loadDemo();
}

export async function reloadTable(t: Tournament, table: 'matches' | 'player_stats' | 'plays' | 'players' | 'teams' | 'vote_counts'): Promise<Tournament> {
  if (!supabase) return t;
  if (table === 'plays') {
    // on ne recharge que les matchs déjà affichés + ceux en cours
    const ids = new Set([...t.plays.map((p) => p.matchId), ...t.matches.filter((m) => m.status === 'live').map((m) => m.id)]);
    return { ...t, plays: (await loadPlaysFor([...ids])).sort((a, b) => a.id - b.id) };
  }
  const rows = await (table === 'vote_counts' ? loadVotes() : safeSelect(table, byId, true)).catch(() => null);
  if (!rows) {
    if (table === 'matches') {
      health = 'unreachable';
      return { ...t, source: 'cache' };
    }
    return table === 'player_stats' ? { ...t, statsUnavailable: true } : t;
  }
  const next = { ...t };
  switch (table) {
    case 'matches':
      next.loadedAt = Date.now();
      cacheMatches(rows, next.loadedAt);
      next.matches = rows.map(mapMatch).filter((m) => !(m.status === 'finished' && (m.teamA === null || m.teamB === null))).sort((a, b) => +new Date(a.start) - +new Date(b.start));
      break;
    case 'player_stats':
      next.stats = rows.map(mapStat);
      next.statsUnavailable = false;
      break;
    case 'players':
      next.players = new Map(rows.map((r) => [num(r.id), mapPlayer(r)]));
      break;
    case 'teams':
      next.teams = new Map(rows.map((r) => [num(r.id), mapTeam(r)]));
      break;
    case 'vote_counts':
      next.votes = rows.map((v) => ({ matchId: num(v.match_id), playerId: num(v.player_id), category: v.category, total: num(v.total_votes) }));
      break;
  }
  return next;
}
