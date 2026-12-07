import { useMemo, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, Share2, Smartphone } from 'lucide-react';
import { useTournament } from '../data/store';
import { editionTeamIds } from '../lib/edition';
import { EVENT, editionLabel } from '../config/event';
import { matchBadges, rankOf, seasonBadges, gameScore, STAT_LABEL, type StatKey, type Badge } from '../lib/stats';
import { playerMatchCard, playerSeasonCard } from '../lib/cards';
import HoloCard from '../components/HoloCard';
import ShareSheet from '../components/ShareSheet';
import { Pill, Reveal, TeamLogo } from '../components/ui';
import { fmtShortDay, splitName } from '../lib/format';
import NotFound from './NotFound';
import { on } from '../config/features';

const TONE: Record<Badge['tone'], string> = {
  gold: 'from-[#ffcf4d]/25 ring-[#ffcf4d]/50 text-[#ffcf4d]',
  crimson: 'from-crimson/25 ring-crimson/50 text-crimson-hot',
  amber: 'from-amber/20 ring-amber/40 text-amber',
  blue: 'from-navy-bright/25 ring-navy-bright/40 text-[#8fb0ff]',
  green: 'from-win/20 ring-win/40 text-win',
};

export function BadgeChip({ b }: { b: Badge }) {
  return (
    <div className={`flex items-center gap-3 rounded-2xl bg-gradient-to-r to-transparent px-4 py-3 ring-1 ${TONE[b.tone]}`}>
      <span className="text-2xl">{b.icon}</span>
      <div className="min-w-0 flex-1">
        <div className="font-cond text-base font-extrabold uppercase leading-tight text-chalk">{b.label}</div>
      </div>
      {b.detail && <div className="font-cond text-sm font-extrabold uppercase">{b.detail}</div>}
    </div>
  );
}

export default function PlayerPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const listState = useLocation().state;
  const listSearch = listState?.playersSearch;
  const listPath = listState?.from === '/classements' ? '/classements' : '/joueurs';
  const { t, totalsByEdition, ratingsByEdition, statsEdition } = useTournament();
  const tt = t!;
  const pid = Number(id);
  const player = tt.players.get(pid);

  const editions = useMemo(() => {
    const eds = new Set<number>();
    tt.stats.filter((s) => s.playerId === pid).forEach((s) => {
      const m = tt.matches.find((x) => x.id === s.matchId);
      if (m) eds.add(m.editionId);
    });
    if (player?.teamId != null) {
      const ids = new Set([...tt.editionTeams.keys(), ...tt.matches.map((m) => m.editionId)]);
      for (const id of ids) if (editionTeamIds(tt, id).includes(player.teamId)) eds.add(id);
    }
    return [...eds].sort((a, b) => b - a);
  }, [tt, pid, player]);
  const requestedMatch = Number(params.get('match'));
  const match = requestedMatch && tt.stats.some((s) => s.matchId === requestedMatch && s.playerId === pid)
    ? tt.matches.find((m) => m.id === requestedMatch) : undefined;
  const requestedEdition = Number(params.get('edition'));
  const edition = match?.editionId ?? (editions.includes(requestedEdition) ? requestedEdition : editions[0] ?? statsEdition);
  function selectEdition(id: number) {
    const next = new URLSearchParams(params);
    next.delete('match');
    next.set('edition', String(id));
    setParams(next, { replace: true, preventScrollReset: true, state: { playersSearch: listSearch, from: listState?.from } });
  }
  const totals = totalsByEdition(edition);
  const ratings = ratingsByEdition(edition);
  const me = totals.find((p) => p.player.id === pid);
  const highlightMatch = match?.id;
  const [seasonOpen, setSeasonOpen] = useState(false);
  function openMatchCard(matchId: number) {
    const next = new URLSearchParams(params);
    next.set('match', String(matchId));
    setParams(next, { replace: true, preventScrollReset: true, state: { playersSearch: listSearch, from: listState?.from } });
  }
  function closeCard() {
    setSeasonOpen(false);
    if (highlightMatch) selectEdition(edition);
  }

  const shareCfg = useMemo(() => {
    if (!me) return null;
    if (highlightMatch) return { title: 'Ma fiche de match', filename: `hoops-${pid}-match-${highlightMatch}`, ...playerMatchCard(tt, pid, highlightMatch, totals, ratings) };
    if (seasonOpen) return { title: 'Ma carte saison', filename: `hoops-${pid}-edition-${edition}`, ...playerSeasonCard(tt, pid, edition, totals, ratings) };
    return null;
  }, [highlightMatch, seasonOpen, tt, pid, edition, totals, ratings, me]);

  if (!player) return <NotFound />;
  const team = me?.team ?? (player.teamId ? tt.teams.get(player.teamId) ?? null : null);
  const related = player.archivePlayerId ? tt.players.get(player.archivePlayerId) : pid < 1000 ? [...tt.players.values()].find((p) => p.archivePlayerId === pid) : undefined;
  const relatedEdition = player.archivePlayerId ? 1 : EVENT.currentEdition;
  const r = ratings.get(pid);
  const badges = me ? seasonBadges(tt, pid, edition, totals) : [];
  const { first, last } = splitName(player.name);
  const games = me ? [...me.lines].map((l) => ({ l, m: tt.matches.find((x) => x.id === l.matchId)! })).sort((a, b) => +new Date(b.m.start) - +new Date(a.m.start)) : [];

  const keys: StatKey[] = ['pts', 'reb', 'ast', 'stl', 'blk', 'fg3m'];

  return (
    <div className="relative overflow-x-clip pb-10 pt-20 md:pt-28">
      <div className="absolute inset-x-0 top-0 h-[80vh]" style={{ background: `radial-gradient(ellipse at 25% 20%, ${team?.color ?? '#123c8c'}55, transparent 60%)` }} />
      <div className="relative mx-auto max-w-7xl px-4 md:px-8">
        <Link to={{ pathname: listPath, search: typeof listSearch === 'string' ? listSearch : `?edition=${edition}` }} className="mb-6 inline-flex items-center gap-2 font-cond text-sm font-bold uppercase tracking-widest text-chalk/50 hover:text-chalk">
          <ArrowLeft size={16} /> {listPath === '/classements' ? 'Classements' : 'Joueurs'}
        </Link>

        <div className="grid gap-10 md:grid-cols-[minmax(0,380px)_1fr] md:gap-16">
          <motion.div initial={{ opacity: 0, y: 30, rotateY: -25 }} animate={{ opacity: 1, y: 0, rotateY: 0 }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }} className="mx-auto w-full max-w-[340px] md:max-w-none">
            <HoloCard player={player} team={team} ratings={r} edition={editionLabel(edition)} />
            {me && on('partage') && (
              <button onClick={() => setSeasonOpen(true)} className="btn btn-primary mt-5 w-full !py-4">
                <Smartphone size={18} /> Partager ma carte
              </button>
            )}
          </motion.div>

          <div>
            {related && <Link to={`/joueur/${related.id}?edition=${relatedEdition}`} className="btn btn-ghost mb-5">Sa fiche de l’{editionLabel(relatedEdition)}</Link>}
            {editions.length > 1 && (
              <div className="mb-5 flex gap-2">
                {editions.map((e) => (
                  <Pill key={e} active={e === edition} onClick={() => selectEdition(e)}>
                    {editionLabel(e)}
                  </Pill>
                ))}
              </div>
            )}
            <div className="eyebrow mb-2">{(on('noteOvr') && r?.archetype) || 'Joueur'} {player.number !== null && `· #${player.number}`}</div>
            {first && <div className="font-cond text-3xl font-bold uppercase text-amber md:text-4xl">{first}</div>}
            <h1 className="break-words font-display text-[clamp(3rem,11vw,8rem)]">{last}</h1>
            {team && (
              <Link to={`/equipe/${team.id}?edition=${edition}`} className="mt-4 inline-flex items-center gap-3 rounded-full bg-white/5 py-1.5 pl-1.5 pr-4 ring-1 ring-white/10 hover:bg-white/10">
                <TeamLogo team={team} size={32} />
                <span className="font-cond text-lg font-bold uppercase">{team.name}</span>
              </Link>
            )}

            {me ? (
              <>
                <div className="mt-10 grid grid-cols-3 gap-2 sm:gap-3">
                  {(['pts', 'reb', 'ast'] as StatKey[]).map((k) => {
                    const rank = rankOf(totals, k, pid, 'avg');
                    return (
                      <div key={k} className="panel min-w-0 px-2 py-3 sm:p-4 md:p-6">
                        <div className="stat-num text-4xl sm:text-5xl md:text-7xl">{me.avg[k].toFixed(1)}</div>
                        <div className="mt-1 font-cond text-xs font-bold uppercase tracking-widest text-chalk/50">{STAT_LABEL[k].short} / match</div>
                        {rank && rank <= 10 && <div className="mt-2 inline-block rounded-full bg-amber/15 px-2 py-0.5 font-cond text-[11px] font-extrabold uppercase text-amber">#{rank} du tournoi</div>}
                      </div>
                    );
                  })}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-3 md:grid-cols-6">
                  {keys.map((k) => (
                    <div key={k} className="rounded-xl bg-white/[0.03] p-3 ring-1 ring-white/5">
                      <div className="stat-num text-2xl">{me[k]}</div>
                      <div className="font-cond text-[11px] font-bold uppercase tracking-widest text-chalk/40">{STAT_LABEL[k].short} total</div>
                    </div>
                  ))}
                </div>

                {badges.length > 0 && (
                  <div className="mt-10">
                    <div className="eyebrow mb-3">Distinctions</div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {badges.slice(0, 6).map((b) => (
                        <BadgeChip key={b.label} b={b} />
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p className="mt-10 text-muted">{tt.statsUnavailable ? 'Statistiques momentanément indisponibles.' : `Pas encore de statistiques pour ${editionLabel(edition)}.`}</p>
            )}
          </div>
        </div>

        {/* journal des matchs */}
        {games.length > 0 && (
          <section className="mt-20">
            <div className="eyebrow mb-2">Match par match</div>
            <h2 className="mb-6 font-display text-5xl">Ses matchs</h2>
            <div className="flex flex-col gap-3">
              {games.map(({ l, m }, i) => {
                const isA = m.teamA === l.teamId;
                const opp = tt.teams.get((isA ? m.teamB : m.teamA) ?? -1);
                const my = isA ? m.scoreA : m.scoreB;
                const th = isA ? m.scoreB : m.scoreA;
                const result = m.status !== 'finished' ? 'En cours' : my === th ? 'Nul' : my > th ? 'Victoire' : 'Défaite';
                const top = matchBadges(tt, m.id, pid, totals)[0];
                return (
                  <Reveal key={m.id} delay={i * 0.04}>
                    <div className={`panel flex flex-wrap items-center gap-4 p-4 md:flex-nowrap ${highlightMatch === m.id ? 'ring-2 ring-amber' : ''}`}>
                      <Link to={`/match/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                        <span title={result} aria-label={result} className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-display text-lg ${result === 'Victoire' ? 'bg-win/20 text-win' : result === 'Défaite' ? 'bg-crimson/20 text-crimson-hot' : 'bg-white/10 text-chalk'}`}>{result === 'En cours' ? '•' : result[0]}</span>
                        <TeamLogo team={opp} size={36} />
                        <div className="min-w-0">
                          <div className="truncate font-cond text-lg font-extrabold uppercase">vs {opp?.name}</div>
                          <div className="text-xs text-muted">
                            {fmtShortDay(m.start)} · {my}–{th}
                            {top && <span className="ml-2 text-amber">{top.icon} {top.label}</span>}
                          </div>
                        </div>
                      </Link>
                      <div className="flex items-center gap-4 font-cond text-sm font-bold uppercase text-chalk/60">
                        <span>
                          <b className="stat-num text-2xl text-chalk">{l.pts}</b> pts
                        </span>
                        <span>
                          <b className="stat-num text-xl text-chalk">{l.reb}</b> reb
                        </span>
                        <span>
                          <b className="stat-num text-xl text-chalk">{l.ast}</b> pd
                        </span>
                        <span className="hidden md:inline">GS {gameScore(l)}</span>
                      </div>
                      {on('partage') && (
                        <button onClick={() => openMatchCard(m.id)} className="btn btn-ghost !px-3 !py-2 text-xs" aria-label="Partager cette fiche">
                          <Share2 size={14} /> Partager
                        </button>
                      )}
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {shareCfg && <ShareSheet open onClose={closeCard} title={shareCfg.title} render={shareCfg.render} filename={shareCfg.filename} text={shareCfg.text} url={shareCfg.url} />}
    </div>
  );
}
