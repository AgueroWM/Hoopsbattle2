import { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ArrowLeft, Trophy } from 'lucide-react';
import { useTournament } from '../data/store';
import { editionTeamIds } from '../lib/edition';
import { editionLabel } from '../config/event';
import { championOf, teamRecords } from '../lib/stats';
import { Avatar, Reveal, TeamLogo } from '../components/ui';
import { MatchRow } from '../components/MatchRow';
import NotFound from './NotFound';
import { on } from '../config/features';

export default function TeamPage() {
  const { id } = useParams();
  const { t, statsEdition, totalsByEdition, ratingsByEdition } = useTournament();
  const tt = t!;
  const team = tt.teams.get(Number(id));
  const [params] = useSearchParams();
  const idTeam = Number(id);
  const editions = [...new Set([...tt.editionTeams.keys(), ...tt.matches.map((m) => m.editionId)])]
    .filter((ed) => editionTeamIds(tt, ed).includes(idTeam)).sort((a, b) => b - a);
  const requested = Number(params.get('edition'));
  const edition = editions.includes(requested) ? requested : editions[0] ?? statsEdition;
  const totals = totalsByEdition(edition);
  const ratings = ratingsByEdition(edition);
  const rec = useMemo(() => teamRecords(tt, edition).find((r) => r.team.id === team?.id), [tt, edition, team]);
  const roster = useMemo(() => {
    if (!team) return [];
    const withStats = totals.filter((p) => p.team?.id === team.id).sort((a, b) => b.pts - a.pts);
    const ids = new Set(withStats.map((p) => p.player.id));
    const extra = [...tt.players.values()].filter((p) => p.teamId === team.id && !ids.has(p.id));
    return [...withStats.map((p) => ({ player: p.player, tot: p })), ...extra.map((p) => ({ player: p, tot: null }))];
  }, [team, totals, tt]);
  if (!team) return <NotFound />;
  const champ = championOf(tt, edition)?.id === team.id;
  const games = tt.matches.filter((m) => m.editionId === edition && (m.teamA === team.id || m.teamB === team.id));

  return (
    <div className="relative overflow-x-clip pb-10 pt-20 md:pt-28">
      <div className="absolute inset-x-0 top-0 h-[70vh]" style={{ background: `radial-gradient(ellipse at 50% 0%, ${team.color}55, transparent 65%)` }} />
      <div className="relative mx-auto max-w-6xl px-4 md:px-8">
        <Link to={`/equipes?edition=${edition}`} className="mb-6 inline-flex items-center gap-2 font-cond text-sm font-bold uppercase tracking-widest text-chalk/50 hover:text-chalk">
          <ArrowLeft size={16} /> Équipes
        </Link>
        <div className="flex flex-col items-center text-center">
          <div className="eyebrow mb-3">{editionLabel(edition)}</div>
          <TeamLogo team={team} size={150} ring className="shadow-[0_0_100px_-20px]" />
          {champ && (
            <div className="mt-6 flex items-center gap-2 rounded-full bg-amber px-4 py-1.5 font-cond text-sm font-extrabold uppercase tracking-widest text-ink">
              <Trophy size={16} /> Champion · {editionLabel(edition)}
            </div>
          )}
          <h1 className="mt-4 font-display text-7xl md:text-9xl">{team.name}</h1>
          {rec && (
            <div className="mt-6 flex gap-8">
              {([
                ['Victoires', rec.w],
                ['Défaites', rec.l],
                ['Pts marqués', rec.pf],
                ['Écart', `${rec.pf - rec.pa >= 0 ? '+' : ''}${rec.pf - rec.pa}`],
              ] as const).map(([l, v]) => (
                <div key={l}>
                  <div className="stat-num text-4xl md:text-6xl">{v}</div>
                  <div className="font-cond text-xs font-bold uppercase tracking-widest text-chalk/50">{l}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <section className="mt-16">
          <div className="eyebrow mb-4">L’effectif</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {roster.map(({ player, tot }, i) => (
              <Reveal key={player.id} delay={(i % 8) * 0.04}>
                <Link to={`/joueur/${player.id}?edition=${edition}`} className="panel group flex flex-col items-center gap-3 p-4 text-center transition hover:-translate-y-1">
                  <div className="relative">
                    <Avatar src={player.avatar} name={player.name} size={84} color={team.color} className="ring-2 ring-white/10 transition group-hover:ring-amber" />
                    {on('noteOvr') && ratings.get(player.id) && <span className="absolute -right-2 -top-1 rounded-lg bg-amber px-1.5 font-display text-lg text-ink">{ratings.get(player.id)!.ovr}</span>}
                  </div>
                  <div className="line-clamp-2 font-cond text-base font-extrabold uppercase leading-tight">{player.name}{player.captain && <span className="block font-cond text-xs text-amber">Capitaine</span>}</div>
                  {(tot || player.number !== null) && <div className="font-cond text-xs font-bold uppercase tracking-widest text-chalk/50">{tot ? `${tot.avg.pts.toFixed(1)} pts · ${tot.avg.reb.toFixed(1)} reb` : `#${player.number}`}</div>}
                </Link>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="mt-16">
          <div className="eyebrow mb-4">Ses matchs</div>
          <div className="flex flex-col gap-3">
            {games.map((m) => (
              <MatchRow key={m.id} t={tt} m={m} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
