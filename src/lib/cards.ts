import type { Tournament } from '../data/types';
import { EVENT, editionLabel } from '../config/event';
import { matchBadges, seasonBadges, type PlayerTotals, type Ratings } from './stats';
import { renderMatchCard, renderPlayerCard, type CardFormat } from './share';

/** Carte "fiche de match" d'un joueur. */
export function playerMatchCard(t: Tournament, playerId: number, matchId: number, totals: PlayerTotals[], ratings: Map<number, Ratings>) {
  const player = t.players.get(playerId)!;
  const match = t.matches.find((m) => m.id === matchId)!;
  const line = t.stats.find((s) => s.matchId === matchId && s.playerId === playerId)!;
  const myTeamId = line.teamId ?? player.teamId;
  const team = t.teams.get(myTeamId ?? -1) ?? null;
  const isA = match.teamA === myTeamId;
  const opp = t.teams.get((isA ? match.teamB : match.teamA) ?? -1);
  const my = isA ? match.scoreA : match.scoreB;
  const their = isA ? match.scoreB : match.scoreA;
  const path = `/joueur/${playerId}?match=${matchId}`;
  const result = match.status !== 'finished' ? 'En cours' : my > their ? 'Victoire' : my < their ? 'Défaite' : 'Nul';
  const badges = matchBadges(t, matchId, playerId, totals);
  return {
    badges,
    text: `🏀 Ma fiche de match HOOPS BATTLE : ${line.pts} pts, ${line.reb} reb, ${line.ast} pd vs ${opp?.name ?? '?'}`,
    url: location.origin + path,
    render: (format: CardFormat) =>
      renderPlayerCard({
        format,
        name: player.name,
        number: player.number,
        avatar: player.avatar,
        teamName: team?.name ?? '',
        teamColor: team?.color ?? '#123c8c',
        teamLogo: team?.logo ?? null,
        ovr: ratings.get(playerId)?.ovr,
        archetype: ratings.get(playerId)?.archetype,
        context: `vs ${opp?.name ?? '?'} · ${my}–${their} · ${result}`,
        sub: `Fiche de match · ${editionLabel(match.editionId)}`,
        primary: [
          { value: `${line.pts}`, label: 'POINTS', hot: true },
          { value: `${line.reb}`, label: 'REBONDS' },
          { value: `${line.ast}`, label: 'PASSES' },
        ],
        secondary: [
          { value: `${line.stl}`, label: 'INT' },
          { value: `${line.blk}`, label: 'CTR' },
          { value: `${line.fg3m}`, label: '3PTS' },
        ],
        badges,
        path,
      }),
  };
}

/** Carte "bilan d'édition" d'un joueur. */
export function playerSeasonCard(t: Tournament, playerId: number, editionId: number, totals: PlayerTotals[], ratings: Map<number, Ratings>) {
  const me = totals.find((p) => p.player.id === playerId)!;
  const team = me.team;
  const path = `/joueur/${playerId}?edition=${editionId}`;
  const badges = seasonBadges(t, playerId, editionId, totals);
  return {
    badges,
    text: `🏀 Mon bilan HOOPS BATTLE ${editionLabel(editionId)} : ${me.avg.pts.toFixed(1)} pts/match`,
    url: location.origin + path,
    render: (format: CardFormat) =>
      renderPlayerCard({
        format,
        name: me.player.name,
        number: me.player.number,
        avatar: me.player.avatar,
        teamName: team?.name ?? '',
        teamColor: team?.color ?? '#123c8c',
        teamLogo: team?.logo ?? null,
        ovr: ratings.get(playerId)?.ovr,
        archetype: ratings.get(playerId)?.archetype,
        context: `${me.gp} match${me.gp > 1 ? 's' : ''} · ${me.pts} points au total`,
        sub: `Bilan · ${editionLabel(editionId)}`,
        primary: [
          { value: me.avg.pts.toFixed(1), label: 'PTS / MATCH', hot: true },
          { value: me.avg.reb.toFixed(1), label: 'REB / MATCH' },
          { value: me.avg.ast.toFixed(1), label: 'PD / MATCH' },
        ],
        secondary: [
          { value: `${me.stl}`, label: 'INT' },
          { value: `${me.blk}`, label: 'CTR' },
          { value: `${me.fg3m}`, label: '3PTS' },
        ],
        badges,
        path,
      }),
  };
}

/** Carte résultat d'un match. */
export function matchResultCard(t: Tournament, matchId: number, title?: string) {
  const m = t.matches.find((x) => x.id === matchId)!;
  // équipe pas encore connue (tableau en cours de remplissage) : la carte reste partageable
  const tbd = { name: 'À définir', logo: null, color: '#3a3f55' };
  const a = t.teams.get(m.teamA ?? -1) ?? tbd;
  const b = t.teams.get(m.teamB ?? -1) ?? tbd;
  return {
    text: `🏀 HOOPS BATTLE · ${a.name} ${m.scoreA}–${m.scoreB} ${b.name}`,
    url: `${location.origin}/match/${matchId}`,
    render: (format: CardFormat) =>
      renderMatchCard({
        format,
        title: title ?? (m.status === 'finished' ? 'Score final' : 'Score en direct'),
        sub: `${editionLabel(m.editionId)} · ${EVENT.city}`,
        a: { name: a.name, logo: a.logo, color: a.color, score: m.scoreA },
        b: { name: b.name, logo: b.logo, color: b.color, score: m.scoreB },
        performers: t.stats
          .filter((s) => s.matchId === matchId)
          .sort((x, y) => y.pts - x.pts || y.reb - x.reb)
          .slice(0, 3)
          .map((s) => ({
            name: t.players.get(s.playerId)?.name ?? '',
            avatar: t.players.get(s.playerId)?.avatar ?? null,
            team: t.teams.get(s.teamId ?? -1)?.name ?? '',
            line: `${s.pts} PTS · ${s.reb} REB · ${s.ast} PD`,
          })),
        path: `/match/${matchId}`,
      }),
  };
}
