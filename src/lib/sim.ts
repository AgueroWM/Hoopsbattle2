import type { Match, Play, PlayKind, StatLine, Tournament } from '../data/types';

/**
 * Simulateur de live pour la démo : reconstruit une suite d'actions plausible
 * à partir des stats finales d'un match de l'Édition II, puis la rejoue.
 * ⚠️ L'ordre des actions est inventé — affiché comme « simulation ».
 */
export interface SimScript {
  match: Match;
  events: Omit<Play, 'id' | 'scoreA' | 'scoreB' | 'createdAt' | 'period'>[];
}

function shuffle<T>(arr: T[], seed: number) {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildScript(t: Tournament, matchId: number): SimScript | null {
  const match = t.matches.find((m) => m.id === matchId);
  if (!match) return null;
  const lines = t.stats.filter((s) => s.matchId === matchId);
  const events: SimScript['events'] = [];
  for (const l of lines) {
    const push = (kind: PlayKind, n: number, points = 0) => {
      for (let i = 0; i < n; i++) events.push({ matchId, teamId: l.teamId, playerId: l.playerId, kind, points, note: null });
    };
    // les points sont la source de vérité : on reconstitue les paniers
    const threes = Math.min(l.fg3m, Math.floor(l.pts / 3));
    let rest = l.pts - threes * 3;
    const fts = Math.min(l.ftm, rest);
    rest -= fts;
    const twos = Math.floor(rest / 2);
    const extraFt = rest - twos * 2;
    push('fg3', threes, 3);
    push('ft', fts + extraFt, 1);
    push('fg2', twos, 2);
    push('reb', Math.min(l.reb, 14));
    push('ast', l.ast);
    push('stl', l.stl);
    push('blk', l.blk);
    push('foul', l.fouls);
  }
  shuffle(events, matchId * 7919);
  return { match, events };
}

/** État du match simulé après `step` actions. */
export function simState(t: Tournament, script: SimScript, step: number): Tournament {
  const { match } = script;
  const played = script.events.slice(0, step);
  let a = 0;
  let b = 0;
  const half = Math.floor(script.events.length / 2);
  const plays: Play[] = played.map((e, i) => {
    if (e.teamId === match.teamA) a += e.points;
    else b += e.points;
    return { ...e, id: 900000 + i, period: i < half ? 1 : 2, scoreA: a, scoreB: b, createdAt: new Date().toISOString() };
  });
  const lines = new Map<number, StatLine>();
  for (const e of played) {
    if (!e.playerId) continue;
    const l = lines.get(e.playerId) ?? { matchId: match.id, teamId: e.teamId, playerId: e.playerId, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, fouls: 0, ftm: 0, fg2m: 0, fg3m: 0, ftx: 0, fg2x: 0, fg3x: 0 };
    l.pts += e.points;
    if (e.kind === 'ft') l.ftm++;
    if (e.kind === 'fg2') l.fg2m++;
    if (e.kind === 'fg3') l.fg3m++;
    if (e.kind === 'reb') l.reb++;
    if (e.kind === 'ast') l.ast++;
    if (e.kind === 'stl') l.stl++;
    if (e.kind === 'blk') l.blk++;
    if (e.kind === 'foul') l.fouls++;
    lines.set(e.playerId, l);
  }
  const done = step >= script.events.length;
  const simMatch: Match = {
    ...match,
    scoreA: a,
    scoreB: b,
    status: done ? 'finished' : step === 0 ? 'scheduled' : 'live',
    period: step < half ? 1 : 2,
    foulsA: played.filter((e) => e.kind === 'foul' && e.teamId === match.teamA).length,
    foulsB: played.filter((e) => e.kind === 'foul' && e.teamId === match.teamB).length,
  };
  return {
    ...t,
    matches: t.matches.map((m) => (m.id === match.id ? simMatch : m)),
    stats: [...t.stats.filter((s) => s.matchId !== match.id), ...lines.values()],
    plays: [...t.plays.filter((p) => p.matchId !== match.id), ...plays],
  };
}
