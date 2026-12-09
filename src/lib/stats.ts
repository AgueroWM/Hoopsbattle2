import type { Match, Player, StatLine, Team, Tournament } from '../data/types';
import { editionLabel } from '../config/event';

/* ------------------------------------------------------------------
   Agrégats joueurs
------------------------------------------------------------------- */

export type StatKey = 'pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'fg3m' | 'ftm' | 'fg2m' | 'fouls';

export interface PlayerTotals {
  player: Player;
  team: Team | null;
  gp: number;
  pts: number; reb: number; ast: number; stl: number; blk: number; fouls: number; ftm: number; fg2m: number; fg3m: number;
  /** moyennes par match */
  avg: Record<StatKey, number>;
  /** "impact" par match, base de la note OVR */
  impact: number;
  /** moyennes « justes » pour comparer : chaque match ramené à la même durée et pondéré par sa difficulté,
   *  puis tiré vers la moyenne générale tant qu'il y a peu de matchs (voir `ajuster`) */
  adj: Record<StatKey, number>;
  /** même chose pour l'impact (base de la note OVR) */
  adjImpact: number;
  /** régularité de 0 à 1 (1 = même niveau à chaque match ; 0,5 = inconnue avec un seul match) */
  regularity: number;
  best: { line: StatLine; match: Match } | null;
  lines: StatLine[];
}

export const STAT_LABEL: Record<StatKey, { short: string; long: string; one: string }> = {
  pts: { short: 'PTS', long: 'Points', one: 'point' },
  reb: { short: 'REB', long: 'Rebonds', one: 'rebond' },
  ast: { short: 'PD', long: 'Passes décisives', one: 'passe' },
  stl: { short: 'INT', long: 'Interceptions', one: 'interception' },
  blk: { short: 'CTR', long: 'Contres', one: 'contre' },
  fg3m: { short: '3PTS', long: 'Tirs à 3 points', one: 'tir à 3 pts' },
  ftm: { short: 'LF', long: 'Lancers francs', one: 'lancer franc' },
  fg2m: { short: '2PTS', long: 'Paniers à 2 points', one: 'panier à 2 pts' },
  fouls: { short: 'FTE', long: 'Fautes', one: 'faute' },
};

const impactOf = (l: Pick<StatLine, 'pts' | 'reb' | 'ast' | 'stl' | 'blk' | 'fouls'>) =>
  l.pts + 1.1 * l.reb + 1.5 * l.ast + 2 * l.stl + 2 * l.blk - 0.6 * l.fouls;

/* ------------------------------------------------------------------
   Comparer juste : un match isolé ne vaut pas quatre matchs réguliers, et un match de phase finale
   (plus dur, et deux fois plus long : 4 périodes au lieu de 2) ne se compare pas à un premier tour.
------------------------------------------------------------------- */

/** Difficulté d'un tour : plus on avance, plus l'adversaire est fort. Tour inconnu (archives) : 1. */
export function roundWeight(round: string | null | undefined): number {
  const r = (round ?? '').toLowerCase();
  if (r.startsWith('finale de poule')) return 1.1;
  if (r.includes('quart')) return 1.15;
  if (r.includes('demi')) return 1.2;
  if (r.includes('finale')) return 1.3;
  return 1;
}

/** Poids d'une ligne de stats : difficulté du tour × durée ramenée à un match de 2 périodes. */
export const lineWeight = (m: Pick<Match, 'round' | 'regulationPeriods'>) => roundWeight(m.round) * (2 / Math.max(1, m.regulationPeriods ?? 2));

/** Combien de « matchs moyens » on ajoute à chaque joueur : avec 1 match, la moyenne générale pèse encore beaucoup ;
 *  avec 4 matchs, c'est surtout son propre niveau qui compte. */
const PRIOR_GAMES = 2;

const AVG_KEYS: StatKey[] = ['pts', 'reb', 'ast', 'stl', 'blk', 'fouls', 'ftm', 'fg2m', 'fg3m'];

function ajuster(out: PlayerTotals[], matchById: Map<number, Match>) {
  const w = (l: StatLine) => {
    const m = matchById.get(l.matchId);
    return m ? lineWeight(m) : 1;
  };
  const all = out.flatMap((p) => p.lines);
  const n = Math.max(1, all.length);
  const mean = Object.fromEntries(AVG_KEYS.map((k) => [k, all.reduce((a, l) => a + w(l) * l[k], 0) / n])) as Record<StatKey, number>;
  const meanImpact = all.reduce((a, l) => a + w(l) * impactOf(l), 0) / n;
  for (const p of out) {
    const gp = p.lines.length;
    p.adj = Object.fromEntries(AVG_KEYS.map((k) => [k, (p.lines.reduce((a, l) => a + w(l) * l[k], 0) + PRIOR_GAMES * mean[k]) / (gp + PRIOR_GAMES)])) as Record<StatKey, number>;
    const per = p.lines.map((l) => w(l) * impactOf(l));
    p.adjImpact = (per.reduce((a, v) => a + v, 0) + PRIOR_GAMES * meanImpact) / (gp + PRIOR_GAMES);
    if (gp < 2) p.regularity = 0.5;
    else {
      const avg = per.reduce((a, v) => a + v, 0) / gp;
      const sd = Math.sqrt(per.reduce((a, v) => a + (v - avg) ** 2, 0) / gp);
      p.regularity = avg > 0 ? Math.max(0, Math.min(1, 1 - sd / avg)) : 0;
    }
  }
}

export function matchesOf(t: Tournament, editionId?: number) {
  return editionId ? t.matches.filter((m) => m.editionId === editionId) : t.matches;
}

export function linesOf(t: Tournament, editionId?: number) {
  if (!editionId) return t.stats;
  const ids = new Set(matchesOf(t, editionId).map((m) => m.id));
  return t.stats.filter((s) => ids.has(s.matchId));
}

/** Une ligne compte comme "match joué" si le joueur a une ligne de stats (même à 0). */
export function playerTotals(t: Tournament, editionId?: number): PlayerTotals[] {
  const matchById = new Map(t.matches.map((m) => [m.id, m]));
  const by = new Map<number, StatLine[]>();
  for (const l of linesOf(t, editionId)) {
    if (!matchById.has(l.matchId)) continue;
    if (!by.has(l.playerId)) by.set(l.playerId, []);
    by.get(l.playerId)!.push(l);
  }
  const out: PlayerTotals[] = [];
  for (const [pid, lines] of by) {
    const player = t.players.get(pid);
    if (!player) continue;
    const sum = (k: StatKey) => lines.reduce((a, l) => a + l[k], 0);
    const gp = lines.length;
    const tot = { pts: sum('pts'), reb: sum('reb'), ast: sum('ast'), stl: sum('stl'), blk: sum('blk'), fouls: sum('fouls'), ftm: sum('ftm'), fg2m: sum('fg2m'), fg3m: sum('fg3m') };
    const avg = Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, gp ? v / gp : 0])) as Record<StatKey, number>;
    let best: PlayerTotals['best'] = null;
    for (const l of lines) {
      if (!best || impactOf(l) > impactOf(best.line)) best = { line: l, match: matchById.get(l.matchId)! };
    }
    const lastTeamId = [...lines].sort((a, b) => +new Date(matchById.get(b.matchId)!.start) - +new Date(matchById.get(a.matchId)!.start))[0]?.teamId ?? player.teamId;
    out.push({ player, team: t.teams.get(lastTeamId ?? player.teamId ?? -1) ?? null, gp, ...tot, avg, impact: gp ? impactOf(tot) / gp : 0, adj: avg, adjImpact: 0, regularity: 0.5, best, lines });
  }
  ajuster(out, matchById);
  return out;
}

/* ------------------------------------------------------------------
   Notes façon jeu vidéo (OVR 60–99) + sous-notes
------------------------------------------------------------------- */

export interface Ratings { ovr: number; sco: number; reb: number; pla: number; def: number; archetype: string }

function scale(value: number, max: number) {
  if (max <= 0) return 60;
  const r = Math.max(0, Math.min(1, value / max));
  return Math.round(58 + 41 * Math.pow(r, 0.75));
}

/** La note OVR : l'impact « juste » (même durée, difficulté du tour, peu de matchs → tiré vers la moyenne),
 *  avec un bonus de régularité (jusqu'à 10 %). Les sous-notes suivent les mêmes moyennes justes. */
export function ratingsFor(all: PlayerTotals[]): Map<number, Ratings> {
  const eligible = all.filter((p) => p.gp > 0);
  const base = (p: PlayerTotals) => p.adjImpact * (0.88 + 0.12 * p.regularity);
  const max = {
    impact: Math.max(...eligible.map(base), 1),
    sco: Math.max(...eligible.map((p) => p.adj.pts), 1),
    reb: Math.max(...eligible.map((p) => p.adj.reb), 1),
    pla: Math.max(...eligible.map((p) => p.adj.ast), 1),
    def: Math.max(...eligible.map((p) => p.adj.stl + p.adj.blk), 1),
  };
  const map = new Map<number, Ratings>();
  for (const p of eligible) {
    const r = {
      ovr: scale(base(p), max.impact),
      sco: scale(p.adj.pts, max.sco),
      reb: scale(p.adj.reb, max.reb),
      pla: scale(p.adj.ast, max.pla),
      def: scale(p.adj.stl + p.adj.blk, max.def),
    };
    map.set(p.player.id, { ...r, archetype: archetype(p, r) });
  }
  return map;
}

function archetype(p: PlayerTotals, r: Omit<Ratings, 'archetype'>): string {
  if (p.fg3m >= 3 && p.fg3m * 3 >= p.pts * 0.4) return 'Sniper';
  const subs = [
    ['Scoreur', r.sco],
    ['Pivot dominant', r.reb],
    ['Meneur', r.pla],
    ['Verrou défensif', r.def],
  ] as const;
  const sorted = [...subs].sort((a, b) => b[1] - a[1]);
  if (sorted[0][1] >= 80 && sorted[1][1] >= 80) return 'Couteau suisse';
  return sorted[0][1] >= 70 ? sorted[0][0] : 'Rôle clé';
}

/* ------------------------------------------------------------------
   Classements
------------------------------------------------------------------- */

export function leaders(all: PlayerTotals[], key: StatKey, mode: 'total' | 'avg' = 'total', minGp = 1) {
  return all
    .filter((p) => p.gp >= minGp && p[key] > 0)
    .sort((a, b) => (mode === 'avg' ? b.adj[key] - a.adj[key] || b.gp - a.gp : b[key] - a[key] || b.avg[key] - a.avg[key]));
}

export function rankOf(all: PlayerTotals[], key: StatKey, playerId: number, mode: 'total' | 'avg' = 'total') {
  const list = leaders(all, key, mode);
  const idx = list.findIndex((p) => p.player.id === playerId);
  return idx === -1 ? null : idx + 1;
}

/* ------------------------------------------------------------------
   Distinctions automatiques — ce qui rend une carte "partageable"
------------------------------------------------------------------- */

export interface Badge { label: string; detail?: string; tone: 'gold' | 'flame' | 'amber' | 'blue' | 'green'; weight: number; icon: string }

const KEYS: StatKey[] = ['pts', 'reb', 'ast', 'stl', 'blk', 'fg3m'];
const MATCH_TITLES: Record<string, string> = {
  pts: 'Meilleur marqueur du match',
  reb: 'Roi du rebond du match',
  ast: 'Meilleur passeur du match',
  stl: "Le plus d'interceptions du match",
  blk: 'Le plus de contres du match',
  fg3m: 'Le plus de 3 pts du match',
};
const ICONS: Record<string, string> = { pts: '🔥', reb: '🧱', ast: '🎯', stl: '🕵️', blk: '🚫', fg3m: '💧' };

export function teamOfLine(m: Match, l: StatLine): 'A' | 'B' | null {
  if (l.teamId === m.teamA) return 'A';
  if (l.teamId === m.teamB) return 'B';
  return null;
}

/** Distinctions pour la performance d'un joueur dans un match. */
export function matchBadges(t: Tournament, matchId: number, playerId: number, editionTotals?: PlayerTotals[]): Badge[] {
  const match = t.matches.find((m) => m.id === matchId);
  const lines = t.stats.filter((s) => s.matchId === matchId);
  const me = lines.find((l) => l.playerId === playerId);
  if (!match || !me) return [];
  const badges: Badge[] = [];

  for (const k of KEYS) {
    const max = Math.max(...lines.map((l) => l[k]));
    if (me[k] > 0 && me[k] === max) {
      const tied = lines.filter((l) => l[k] === max).length > 1;
      badges.push({ label: tied ? MATCH_TITLES[k].replace('Meilleur', 'Co-meilleur').replace('Roi', 'Co-roi') : MATCH_TITLES[k], detail: `${me[k]} ${STAT_LABEL[k].short}`, tone: k === 'pts' ? 'flame' : 'amber', weight: (k === 'pts' ? 60 : 40) + me[k] - (tied ? 10 : 0), icon: ICONS[k] });
    }
  }

  const doubles = (['pts', 'reb', 'ast', 'stl', 'blk'] as StatKey[]).filter((k) => me[k] >= 10).length;
  if (doubles >= 3) badges.push({ label: 'Triple-double', tone: 'gold', weight: 120, icon: '👑' });
  else if (doubles === 2) badges.push({ label: 'Double-double', tone: 'gold', weight: 90, icon: '✌️' });

  if (me.pts >= 20) badges.push({ label: `${me.pts} points`, detail: 'Gros match', tone: 'flame', weight: 70 + me.pts, icon: '💥' });

  // part des points de l'équipe
  const side = teamOfLine(match, me);
  const teamPts = side === 'A' ? match.scoreA : side === 'B' ? match.scoreB : 0;
  if (teamPts > 0 && me.pts / teamPts >= 0.35) {
    badges.push({ label: `${Math.round((me.pts / teamPts) * 100)} % des points de son équipe`, tone: 'blue', weight: 55 + me.pts / teamPts * 50, icon: '🏋️' });
  }

  // record personnel / record du tournoi
  const totals = editionTotals ?? playerTotals(t, match.editionId);
  const mine = totals.find((p) => p.player.id === playerId);
  if (mine && mine.gp > 1 && me.pts > 0 && me.pts === Math.max(...mine.lines.map((l) => l.pts))) {
    badges.push({ label: 'Record personnel', detail: `${me.pts} pts`, tone: 'green', weight: 50, icon: '📈' });
  }
  const edLines = linesOf(t, match.editionId);
  for (const k of ['pts', 'reb', 'ast', 'fg3m'] as StatKey[]) {
    const max = Math.max(...edLines.map((l) => l[k]));
    if (me[k] > 0 && me[k] === max) {
      badges.push({ label: `Record du tournoi · ${STAT_LABEL[k].long.toLowerCase()} sur un match`, detail: `${me[k]}`, tone: 'gold', weight: 110 + me[k], icon: '🏆' });
    }
  }

  // victoire en finale
  const won = side === 'A' ? match.scoreA > match.scoreB : side === 'B' ? match.scoreB > match.scoreA : false;
  if (match.status === 'finished' && won && isFinal(match)) badges.push({ label: 'Champion', detail: 'Vainqueur de la finale', tone: 'gold', weight: 200, icon: '🏆' });

  return dedupe(badges).sort((a, b) => b.weight - a.weight);
}

/** Distinctions sur l'ensemble d'une édition. */
export function seasonBadges(t: Tournament, playerId: number, editionId: number, totals?: PlayerTotals[]): Badge[] {
  const all = totals ?? playerTotals(t, editionId);
  const me = all.find((p) => p.player.id === playerId);
  if (!me) return [];
  const out: Badge[] = [];
  const titles: Record<string, string> = {
    pts: 'Meilleur marqueur du tournoi',
    reb: 'Meilleur rebondeur du tournoi',
    ast: 'Meilleur passeur du tournoi',
    stl: 'Roi des interceptions du tournoi',
    blk: 'Roi des contres du tournoi',
    fg3m: 'Le plus de 3 pts du tournoi',
  };
  for (const k of KEYS) {
    const r = rankOf(all, k, playerId);
    if (r === 1) out.push({ label: titles[k], detail: `${me[k]} ${STAT_LABEL[k].short}`, tone: 'gold', weight: 150 + me[k], icon: '🏆' });
    else if (r && r <= 3) out.push({ label: `Top ${r} ${STAT_LABEL[k].long.toLowerCase()} du tournoi`, detail: `${me[k]} ${STAT_LABEL[k].short}`, tone: 'amber', weight: 80 - r * 5 + me[k] / 4, icon: ICONS[k] });
    else if (r && r <= 10 && k === 'pts') out.push({ label: `Top 10 scoreurs`, detail: `${r}e · ${me.pts} pts`, tone: 'blue', weight: 40, icon: '📊' });
  }
  const champ = championOf(t, editionId);
  if (champ && me.team?.id === champ.id) out.push({ label: `Champion ${editionLabel(editionId)}`, detail: champ.name, tone: 'gold', weight: 220, icon: '🏆' });
  return dedupe(out).sort((a, b) => b.weight - a.weight);
}

function dedupe(b: Badge[]) {
  const seen = new Set<string>();
  return b.filter((x) => (seen.has(x.label) ? false : (seen.add(x.label), true)));
}

/* ------------------------------------------------------------------
   Tournoi : finale, champion, équipes
------------------------------------------------------------------- */

export function isFinal(m: Match) {
  if (m.round?.trim()) return /^(?:grande?\s+)?finale?$/i.test(m.round.trim());
  // La finale historique de Pointe-Noire n'a pas de libellé dans l'archive.
  return m.editionId === 1 && m.id === 26;
}

export function finalOf(t: Tournament, editionId: number) {
  return t.matches.find((m) => m.editionId === editionId && isFinal(m)) ?? null;
}

export function winnerOf(m: Match): number | null {
  if (m.status !== 'finished' || m.scoreA === m.scoreB) return null;
  return m.scoreA > m.scoreB ? m.teamA : m.teamB;
}

export function championOf(t: Tournament, editionId: number): Team | null {
  const f = finalOf(t, editionId);
  const w = f ? winnerOf(f) : null;
  return w ? t.teams.get(w) ?? null : null;
}

export interface TeamRecord { team: Team; w: number; l: number; pf: number; pa: number; games: Match[] }

export function teamRecords(t: Tournament, editionId?: number): TeamRecord[] {
  const map = new Map<number, TeamRecord>();
  for (const m of matchesOf(t, editionId)) {
    if (m.status !== 'finished' || !m.teamA || !m.teamB) continue;
    for (const [id, pf, pa] of [[m.teamA, m.scoreA, m.scoreB], [m.teamB, m.scoreB, m.scoreA]] as const) {
      const team = t.teams.get(id);
      if (!team) continue;
      if (!map.has(id)) map.set(id, { team, w: 0, l: 0, pf: 0, pa: 0, games: [] });
      const r = map.get(id)!;
      r.games.push(m);
      r.pf += pf;
      r.pa += pa;
      if (pf > pa) r.w++;
      else if (pa > pf) r.l++;
    }
  }
  return [...map.values()].sort((a, b) => b.w - a.w || (b.pf - b.pa) - (a.pf - a.pa));
}

export function editionNumbers(t: Tournament, editionId: number) {
  const ms = matchesOf(t, editionId).filter((m) => m.status === 'finished');
  const lines = linesOf(t, editionId);
  const players = new Set(lines.map((l) => l.playerId));
  const teams = new Set(ms.flatMap((m) => [m.teamA, m.teamB]).filter(Boolean));
  const biggest = [...ms].sort((a, b) => Math.abs(b.scoreA - b.scoreB) - Math.abs(a.scoreA - a.scoreB))[0];
  const closest = [...ms].sort((a, b) => Math.abs(a.scoreA - a.scoreB) - Math.abs(b.scoreA - b.scoreB))[0];
  return {
    matches: ms.length,
    points: ms.reduce((a, m) => a + m.scoreA + m.scoreB, 0),
    players: players.size,
    teams: teams.size,
    threes: lines.reduce((a, l) => a + l.fg3m, 0),
    rebounds: lines.reduce((a, l) => a + l.reb, 0),
    steals: lines.reduce((a, l) => a + l.stl, 0),
    blocks: lines.reduce((a, l) => a + l.blk, 0),
    biggest,
    closest,
  };
}

/** Ligne de stats d'un joueur dans un match (ou ligne vide). */
export function lineFor(t: Tournament, matchId: number, playerId: number): StatLine | null {
  return t.stats.find((s) => s.matchId === matchId && s.playerId === playerId) ?? null;
}

export function gameScore(l: StatLine) {
  return Math.round(impactOf(l) * 10) / 10;
}

/** MVP "statistique" d'un match : meilleur impact parmi l'équipe gagnante (bonus). */
export function matchMvp(t: Tournament, m: Match): StatLine | null {
  const lines = t.stats.filter((s) => s.matchId === m.id);
  if (!lines.length) return null;
  const w = winnerOf(m);
  return [...lines].sort((a, b) => impactOf(b) + (b.teamId === w ? 6 : 0) - (impactOf(a) + (a.teamId === w ? 6 : 0)))[0];
}

export interface GameRecord { key: StatKey; value: number; line: StatLine; match: Match }

/** Records sur un seul match (le plus de points en un match, etc.) pour une édition. */
export function singleGameRecords(t: Tournament, editionId: number, keys: StatKey[] = ['pts', 'reb', 'fg3m', 'ast', 'stl', 'blk']): GameRecord[] {
  const ms = new Map(matchesOf(t, editionId).map((m) => [m.id, m]));
  const out: GameRecord[] = [];
  for (const key of keys) {
    let best: GameRecord | null = null;
    for (const l of t.stats) {
      const m = ms.get(l.matchId);
      if (!m) continue;
      const v = l[key as keyof StatLine] as number;
      if (v > 0 && (!best || v > best.value || (v === best.value && gameScore(l) > gameScore(best.line)))) best = { key, value: v, line: l, match: m };
    }
    if (best) out.push(best);
  }
  return out;
}
