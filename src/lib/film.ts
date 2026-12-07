import type { Match, Player, StatLine, Team, Tournament } from '../data/types';
import { isFinal, matchMvp, winnerOf, type StatKey } from './stats';

/* ------------------------------------------------------------------
   « Le Film du match » : un match terminé devient une story verticale.
   Chaque plan n'existe que si la donnée réelle existe : pas de stats → pas
   de duel ; pas de journal d'actions → pas de « tournant ». Rien d'inventé.
------------------------------------------------------------------- */

export type Slide =
  | { kind: 'cover'; title: string }
  | { kind: 'score'; margin: number; context: string }
  | { kind: 'duel'; a: Perf; b: Perf }
  | { kind: 'mvp'; perf: Perf; by: 'votes' | 'stats'; votes: number; backdrop: string | null; backdropTitle: string | null }
  | { kind: 'number'; value: number; label: string; context: string }
  | { kind: 'road'; a: RoadStep[]; b: RoadStep[]; title: string }
  | { kind: 'run'; team: Team; pts: number; against: number; period: number; from: [number, number]; to: [number, number] }
  | { kind: 'champion'; team: Team }
  | { kind: 'outro' };

export interface Perf {
  line: StatLine;
  player: Player;
  team: Team | null;
  /** la stat qui raconte le mieux sa partie, ex. « 3 tirs à 3 points » */
  signature: string;
}
export interface RoadStep {
  match: Match;
  opponent: Team | null;
  pf: number;
  pa: number;
  won: boolean;
}

export const SLIDE_MS: Record<Slide['kind'], number> = { cover: 4500, score: 5200, duel: 6500, mvp: 6500, number: 5200, road: 6500, run: 6000, champion: 6500, outro: 0 };

const NUM: Record<string, (n: number) => string> = {
  fg3m: (n) => `${n} tir${n > 1 ? 's' : ''} à 3 points`,
  ftm: (n) => `${n} lancer${n > 1 ? 's' : ''} franc${n > 1 ? 's' : ''}`,
  reb: (n) => `${n} rebond${n > 1 ? 's' : ''}`,
  ast: (n) => `${n} passe${n > 1 ? 's' : ''} décisive${n > 1 ? 's' : ''}`,
  blk: (n) => `${n} contre${n > 1 ? 's' : ''}`,
  stl: (n) => `${n} interception${n > 1 ? 's' : ''}`,
};

/** La stat la plus parlante d'une ligne (hors points), pondérée par sa rareté. */
function signatureOf(l: StatLine): string {
  const weight: Partial<Record<StatKey, number>> = { fg3m: 3, blk: 3, stl: 2.5, ast: 2, reb: 1, ftm: 0.8 };
  let best: { k: StatKey; v: number; s: number } | null = null;
  for (const [k, w] of Object.entries(weight) as [StatKey, number][]) {
    const v = l[k as keyof StatLine] as number;
    if (v >= 2 && (!best || v * w > best.s)) best = { k, v, s: v * w };
  }
  return best ? NUM[best.k](best.v) : `${l.pts} point${l.pts > 1 ? 's' : ''}`;
}

function perf(t: Tournament, l: StatLine): Perf | null {
  const player = t.players.get(l.playerId);
  if (!player) return null;
  return { line: l, player, team: t.teams.get(l.teamId ?? player.teamId ?? -1) ?? null, signature: signatureOf(l) };
}

/** Plus grande série de points sans réponse, d'après le journal d'actions (matchs V3). */
function biggestRun(t: Tournament, m: Match): Extract<Slide, { kind: 'run' }> | null {
  const plays = t.plays.filter((p) => p.matchId === m.id && p.points > 0).sort((a, b) => a.id - b.id);
  if (plays.length < 6) return null;
  let best: { team: number; pts: number; start: number; end: number } | null = null;
  let cur: { team: number; pts: number; start: number; end: number } | null = null;
  plays.forEach((p, i) => {
    if (p.teamId === null) return;
    if (cur && cur.team === p.teamId) {
      cur.pts += p.points;
      cur.end = i;
    } else cur = { team: p.teamId, pts: p.points, start: i, end: i };
    if (!best || cur.pts > best.pts) best = { ...cur };
  });
  const b = best as { team: number; pts: number; start: number; end: number } | null;
  if (!b || b.pts < 7) return null;
  const team = t.teams.get(b.team);
  if (!team) return null;
  const first = plays[b.start];
  const last = plays[b.end];
  const before: [number, number] = [first.scoreA - (first.teamId === m.teamA ? first.points : 0), first.scoreB - (first.teamId === m.teamB ? first.points : 0)];
  return { kind: 'run', team, pts: b.pts, against: 0, period: first.period, from: before, to: [last.scoreA, last.scoreB] };
}

export function filmOf(t: Tournament, matchId: number): { match: Match; a: Team; b: Team; slides: Slide[]; final: boolean } | null {
  const m = t.matches.find((x) => x.id === matchId);
  if (!m || m.status !== 'finished' || m.teamA === null || m.teamB === null) return null;
  const a = t.teams.get(m.teamA);
  const b = t.teams.get(m.teamB);
  if (!a || !b) return null;
  const final = isFinal(m);
  const w = winnerOf(m);
  const ed = t.matches.filter((x) => x.editionId === m.editionId && x.status === 'finished' && x.teamA !== null && x.teamB !== null && x.scoreA + x.scoreB > 0);
  const slides: Slide[] = [{ kind: 'cover', title: final ? 'Le film de la finale' : 'Le film du match' }];

  // le score, et ce qu'il dit
  const margin = Math.abs(m.scoreA - m.scoreB);
  const minMargin = Math.min(...ed.map((x) => Math.abs(x.scoreA - x.scoreB)));
  const maxMargin = Math.max(...ed.map((x) => Math.abs(x.scoreA - x.scoreB)));
  // « le plus serré » seulement si c'est vrai ; à égalité avec d'autres matchs, on le dit autrement
  const sameMin = ed.filter((x) => Math.abs(x.scoreA - x.scoreB) === minMargin).length;
  const tightest = sameMin === 1 ? 'le match le plus serré de l’édition' : 'aucun match de l’édition n’a été plus serré';
  const context =
    margin === minMargin && ed.length > 3
      ? final
        ? `Une finale au panier près : ${tightest}`
        : tightest.charAt(0).toUpperCase() + tightest.slice(1)
      : margin === maxMargin && ed.length > 3
        ? 'Le plus gros écart de l’édition'
        : margin <= 4
          ? 'Décidé dans les dernières possessions'
          : `${w === a.id ? a.name : b.name} s’impose`;
  slides.push({ kind: 'score', margin, context });

  const lines = t.stats.filter((s) => s.matchId === m.id);
  if (lines.length >= 2) {
    // le duel : meilleur marqueur de chaque équipe
    const top = (id: number) => [...lines].filter((l) => l.teamId === id).sort((x, y) => y.pts - x.pts || y.reb - x.reb)[0];
    const pa = top(a.id) && perf(t, top(a.id));
    const pb = top(b.id) && perf(t, top(b.id));
    if (pa && pb && pa.line.pts + pb.line.pts > 0) slides.push({ kind: 'duel', a: pa, b: pb });

    // l'homme du match : le public d'abord (s'il a clairement tranché), sinon les stats
    const votes = t.votes.filter((v) => v.matchId === m.id && v.category === 'mvp').sort((x, y) => y.total - x.total);
    const clear = votes.length > 0 && votes[0].total >= 3 && (votes.length === 1 || votes[0].total > votes[1].total);
    const mvpLine = clear ? lines.find((l) => l.playerId === votes[0].playerId) ?? matchMvp(t, m) : matchMvp(t, m);
    const mvp = mvpLine && perf(t, mvpLine);
    if (mvp) {
      const clip = t.highlights.find((h) => h.playerId === mvp.player.id && h.poster);
      slides.push({ kind: 'mvp', perf: mvp, by: clear ? 'votes' : 'stats', votes: clear ? votes[0].total : 0, backdrop: clip?.poster ?? null, backdropTitle: clip?.title.trim() ?? null });
    }

    // le chiffre : la stat du match la plus au-dessus de la moyenne de l'édition
    const keys: StatKey[] = ['fg3m', 'blk', 'stl', 'ast', 'reb', 'ftm'];
    const edLines = t.stats.filter((s) => ed.some((x) => x.id === s.matchId));
    const nMatches = new Set(edLines.map((l) => l.matchId)).size || 1;
    let pick: { k: StatKey; v: number; ratio: number; record: boolean } | null = null;
    for (const k of keys) {
      const v = lines.reduce((s, l) => s + (l[k as keyof StatLine] as number), 0);
      if (v < 3) continue;
      const avg = edLines.reduce((s, l) => s + (l[k as keyof StatLine] as number), 0) / nMatches;
      const perMatch = new Map<number, number>();
      edLines.forEach((l) => perMatch.set(l.matchId, (perMatch.get(l.matchId) || 0) + (l[k as keyof StatLine] as number)));
      const record = v >= Math.max(...perMatch.values());
      const ratio = avg > 0 ? v / avg : 1;
      if (!pick || ratio > pick.ratio) pick = { k, v, ratio, record };
    }
    if (pick && pick.ratio >= 1.15) {
      slides.push({
        kind: 'number',
        value: pick.v,
        label: NUM[pick.k](pick.v).replace(/^\d+\s/, ''),
        context: pick.record ? 'Record de l’édition sur un match' : `${pick.ratio.toFixed(1).replace('.', ',')} fois la moyenne d’un match de l’édition`,
      });
    }
  }

  const run = biggestRun(t, m);
  if (run) slides.push(run);

  // le chemin : les matchs précédents de chaque équipe dans l'édition
  const road = (team: Team): RoadStep[] =>
    ed
      .filter((x) => x.id !== m.id && +new Date(x.start) < +new Date(m.start) && (x.teamA === team.id || x.teamB === team.id))
      .sort((x, y) => +new Date(x.start) - +new Date(y.start))
      .slice(-3)
      .map((x) => {
        const home = x.teamA === team.id;
        const pf = home ? x.scoreA : x.scoreB;
        const pa = home ? x.scoreB : x.scoreA;
        return { match: x, opponent: t.teams.get((home ? x.teamB : x.teamA) ?? -1) ?? null, pf, pa, won: pf > pa };
      });
  const ra = road(a);
  const rb = road(b);
  if (ra.length + rb.length >= 2) slides.push({ kind: 'road', a: ra, b: rb, title: final ? 'Le chemin jusqu’à la finale' : 'Leur parcours avant ce match' });

  if (final && w !== null) slides.push({ kind: 'champion', team: t.teams.get(w)! });
  slides.push({ kind: 'outro' });
  return { match: m, a, b, slides, final };
}
