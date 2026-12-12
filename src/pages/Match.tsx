import { useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, Share2, Crown, Play } from 'lucide-react';
import { useMatchPlays, useTournament } from '../data/store';
import { editionLabel } from '../config/event';
import { fmtDay, fmtTime, matchTag, periodLabel, sourceLabel } from '../lib/format';
import { gameScore, matchBadges, matchMvp, winnerOf } from '../lib/stats';
import { matchResultCard, playerMatchCard } from '../lib/cards';
import type { StatLine, Team } from '../data/types';
import { Avatar, LiveBadge, Pill, TeamLogo } from '../components/ui';
import { PlayByPlay, TeamDuel } from '../components/GameViz';
import { MvpVote, PredictionCard } from '../components/FanZone';
import ShareSheet from '../components/ShareSheet';
import { ScoreConnection } from '../components/ScoreConnection';
import Stream from '../components/Stream';
import { PhotoSend, PhotoWall } from '../components/Photos';
import { photosOpen } from '../lib/photos';
import { testStreamOn } from '../lib/edition';
import { EVENT } from '../config/event';
import NotFound from './NotFound';
import { on } from '../config/features';

export default function MatchPage() {
  const { id } = useParams();
  const matchesSearch = useLocation().state?.matchesSearch;
  const { t, totalsByEdition, ratingsByEdition, refresh } = useTournament();
  const tt = t!;
  const m = tt.matches.find((x) => x.id === Number(id));
  const [tab, setTab] = useState<'box' | 'duel' | 'pbp'>('box');
  const [share, setShare] = useState<{ kind: 'match' } | { kind: 'player'; pid: number } | null>(null);

  const lines = useMemo(() => (m ? tt.stats.filter((s) => s.matchId === m.id) : []), [tt, m]);
  useMatchPlays(m?.id);
  const plays = useMemo(() => (m ? tt.plays.filter((p) => p.matchId === m.id) : []), [tt, m]);
  const totals = m ? totalsByEdition(m.editionId) : [];
  const ratings = m ? ratingsByEdition(m.editionId) : new Map();

  const shareCfg = useMemo(() => {
    if (!share || !m) return null;
    if (share.kind === 'match') return { title: 'Résultat du match', filename: `hoops-match-${m.id}`, ...matchResultCard(tt, m.id) };
    return { title: 'Fiche de match', filename: `hoops-${share.pid}-match-${m.id}`, ...playerMatchCard(tt, share.pid, m.id, totals, ratings) };
  }, [share, tt, m, totals, ratings]);

  if (!m) return <NotFound />;
  const a = tt.teams.get(m.teamA ?? -1);
  const b = tt.teams.get(m.teamB ?? -1);
  const w = winnerOf(m);
  const mvp = matchMvp(tt, m);

  return (
    <div className="relative overflow-x-clip pb-10 pt-20 md:pt-28">
      <div className="absolute inset-x-0 top-0 h-[70vh]" style={{ background: `radial-gradient(ellipse at 15% 10%, ${a?.color}40, transparent 55%), radial-gradient(ellipse at 85% 10%, ${b?.color}40, transparent 55%)` }} />
      <div className="relative mx-auto max-w-6xl px-4 md:px-8">
        <Link to={{ pathname: '/matchs', search: typeof matchesSearch === 'string' ? matchesSearch : `?edition=${m.editionId}` }} className="mb-6 inline-flex items-center gap-2 font-cond text-sm font-bold uppercase tracking-widest text-chalk/50 hover:text-chalk">
          <ArrowLeft size={16} /> Matchs
        </Link>

        {/* tableau d'affichage */}
        {m.status === 'live' && <ScoreConnection />}
        <div className="panel grain relative overflow-hidden p-5 md:p-10">
          <div className="mb-6 flex flex-wrap items-center justify-center gap-3 text-center font-cond text-xs font-bold uppercase tracking-[0.25em] text-chalk/50">
            {m.status === 'live' ? <LiveBadge label={`Live · ${periodLabel(m.period, m.regulationPeriods)}`} /> : <span>{m.status === 'finished' ? 'Score final' : `${fmtDay(m.start)} · ${fmtTime(m.start)}`}</span>}
            <span>·</span>
            <span>{matchTag(m) || editionLabel(m.editionId)}</span>
          </div>
          <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center md:gap-8">
            {[a, b].map((team, i) => (
              <Link key={i} to={team ? `/equipe/${team.id}?edition=${m.editionId}` : '/matchs?vue=tableau'} className={`flex min-w-0 flex-col items-center gap-2 text-center ${i === 1 ? 'order-2 sm:order-3' : 'order-1'}`}>
                <TeamLogo team={team} size={84} ring={w === team?.id} className="!h-14 !w-14 sm:!h-[84px] sm:!w-[84px] md:!h-32 md:!w-32" />
                <span className={`max-w-full break-words font-display text-xl leading-tight md:text-4xl ${m.status === 'finished' && w !== team?.id ? 'text-chalk/65' : ''}`}>{team?.name ?? sourceLabel(i ? m.sourceB : m.sourceA) ?? 'À déterminer'}</span>
              </Link>
            ))}
            <div className="order-3 col-span-2 flex items-center justify-center gap-2 sm:order-2 sm:col-span-1 md:gap-5">
              {m.status === 'scheduled' ? (
                <span className="font-display text-5xl text-chalk/30 md:text-8xl">VS</span>
              ) : (
                <>
                  <motion.span key={`a${m.scoreA}`} initial={{ scale: 1.3, color: '#f7a823' }} animate={{ scale: 1, color: w === m.teamB ? 'rgba(244,241,234,0.4)' : '#f4f1ea' }} className="stat-num text-6xl md:text-[9rem]">
                    {m.scoreA}
                  </motion.span>
                  <span className="font-display text-3xl text-flame md:text-6xl">–</span>
                  <motion.span key={`b${m.scoreB}`} initial={{ scale: 1.3, color: '#f7a823' }} animate={{ scale: 1, color: w === m.teamA ? 'rgba(244,241,234,0.4)' : '#f4f1ea' }} className="stat-num text-6xl md:text-[9rem]">
                    {m.scoreB}
                  </motion.span>
                </>
              )}
            </div>
          </div>
          {m.status !== 'scheduled' && (
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {m.status === 'live' && (
                <Link to={`/live/${m.id}`} className="btn btn-primary">
                  Live Center
                </Link>
              )}
              {on('filmMatch') && m.status === 'finished' && m.teamA !== null && m.teamB !== null && (
                <Link to={`/match/${m.id}/film`} className="btn btn-primary">
                  <Play size={16} className="fill-current" /> Le film du match
                </Link>
              )}
              {on('partage') && (
                <button onClick={() => setShare({ kind: 'match' })} className="btn btn-amber">
                  <Share2 size={16} /> Partager le résultat
                </button>
              )}
            </div>
          )}
        </div>

        {/* le direct du match ; avant le tournoi seulement, le direct de test sur un match à venir */}
        {(m.stream || (m.status === 'live' && m.editionId === EVENT.currentEdition) || (m.status === 'scheduled' && m.editionId === EVENT.currentEdition && testStreamOn(t!))) && (
          <div className="mt-6">
            <Stream source={m.stream} live={m.status === 'live'} demo={!m.stream && m.status === 'scheduled'} />
          </div>
        )}

        {mvp && m.status === 'finished' && (
          <Link to={`/joueur/${mvp.playerId}?match=${m.id}`} className="panel mt-6 flex items-center gap-4 p-4 ring-1 ring-amber/30">
            <Crown className="h-8 w-8 shrink-0 text-amber" />
            <Avatar src={tt.players.get(mvp.playerId)?.avatar} name={tt.players.get(mvp.playerId)?.name ?? ''} size={52} />
            <div className="min-w-0 flex-1">
              <div className="eyebrow">Homme du match (stats)</div>
              <div className="truncate font-cond text-xl font-extrabold uppercase">{tt.players.get(mvp.playerId)?.name}</div>
            </div>
            <div className="text-right font-cond text-sm font-bold uppercase text-chalk/70">
              <span className="stat-num text-3xl text-amber">{mvp.pts}</span> pts · {mvp.reb} reb · {mvp.ast} pd
            </div>
          </Link>
        )}

        <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <div className="no-scrollbar mb-5 flex gap-2 overflow-x-auto">
              <Pill active={tab === 'box'} onClick={() => setTab('box')}>
                Feuille de match
              </Pill>
              <Pill active={tab === 'duel'} onClick={() => setTab('duel')}>
                Duel d’équipes
              </Pill>
              {plays.length > 0 && (
                <Pill active={tab === 'pbp'} onClick={() => setTab('pbp')}>
                  Fil du match
                </Pill>
              )}
            </div>
            {tab === 'box' && (
              <div className="flex flex-col gap-6">
                {lines.length > 0 && <p className="text-sm text-muted sm:hidden">Fais glisser le tableau pour voir toutes les statistiques.</p>}
                {lines.length > 0 && [a, b].map((team) => team && <BoxScore key={team.id} team={team} lines={lines.filter((l) => l.teamId === team.id)} onShare={(pid) => setShare({ kind: 'player', pid })} tt={tt} matchId={m.id} totals={totals} />)}
                {tt.statsUnavailable && <p role="status" className="panel p-4 text-center text-sm text-amber">{lines.length ? 'Actualisation des statistiques interrompue. La dernière feuille reçue reste affichée.' : 'La feuille de statistiques est momentanément indisponible.'} <button className="underline" onClick={refresh}>Réessayer</button></p>}
                {!tt.statsUnavailable && !lines.length && <p className="panel p-6 text-center text-sm text-muted">{m.status === 'finished' ? 'Aucune statistique individuelle publiée pour ce match.' : 'Les statistiques apparaîtront dès la première saisie.'}</p>}
              </div>
            )}
            {tab === 'duel' && (tt.statsUnavailable && !lines.length
              ? <p className="panel p-4 text-center text-sm text-amber">Le comparatif sera disponible au retour des statistiques.</p>
              : <TeamDuel lines={lines} match={m} a={a} b={b} />)}
            {tab === 'pbp' && (
              <div className="flex flex-col gap-4">
                <PlayByPlay t={tt} plays={plays} match={m} />
              </div>
            )}
            {on('photosPublic') && (
              <div className="mt-10">
                <PhotoWall matchId={m.id} />
              </div>
            )}
          </div>
          <aside className="flex flex-col gap-4">
            {on('photosPublic') && photosOpen(m, EVENT.currentEdition) && <PhotoSend matchId={m.id} />}
            {on('voteMvp') && <MvpVote t={tt} match={m} />}
            {on('pronostics') && m.status !== 'finished' && <PredictionCard t={tt} match={m} />}
          </aside>
        </div>
      </div>

      {shareCfg && <ShareSheet open={!!share} onClose={() => setShare(null)} title={shareCfg.title} render={shareCfg.render} filename={shareCfg.filename} text={shareCfg.text} url={shareCfg.url} />}
    </div>
  );
}

function BoxScore({ team, lines, onShare, tt, matchId, totals }: { team: Team; lines: StatLine[]; onShare: (pid: number) => void; tt: NonNullable<ReturnType<typeof useTournament>['t']>; matchId: number; totals: ReturnType<ReturnType<typeof useTournament>['totalsByEdition']> }) {
  const sorted = [...lines].sort((x, y) => y.pts - x.pts || gameScore(y) - gameScore(x));
  const tot = (k: keyof StatLine) => lines.reduce((s, l) => s + (l[k] as number), 0);
  // tirs ratés saisis pour ce match : les tirs s'affichent en « réussis/tentés »
  const shots = lines.some((l) => l.ftx || l.fg2x || l.fg3x);
  const SHOT = [['fg2m', 'fg2x'], ['fg3m', 'fg3x'], ['ftm', 'ftx']] as const;
  const shotTxt = (made: number, missed: number) => (shots ? `${made}/${made + missed}` : String(made));
  return (
    <div className="panel overflow-hidden">
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3" style={{ background: `linear-gradient(90deg, ${team.color}30, transparent)` }}>
        <TeamLogo team={team} size={28} />
        <span className="font-cond text-lg font-extrabold uppercase">{team.name}</span>
      </div>
      {sorted.length === 0 ? <p className="px-4 py-3 text-sm text-muted">Aucune statistique individuelle publiée pour cette équipe.</p> : (
      <div tabIndex={0} role="region" aria-label={`Statistiques de ${team.name}`} className="overflow-x-auto overscroll-x-contain focus-visible:outline-amber">
        <table aria-label={`Feuille de match de ${team.name}`} className={`w-full text-sm ${shots ? 'min-w-[640px]' : 'min-w-[600px]'}`}>
          <thead>
            <tr className="font-cond text-[11px] font-bold uppercase tracking-widest text-chalk/65">
              <th scope="col" className="sticky left-0 z-10 bg-night px-3 py-2 text-left">Joueur</th>
              {['PTS', 'REB', 'PD', 'INT', 'CTR', '2PTS', '3PTS', 'LF', 'FTE'].map((h) => (
                <th key={h} scope="col" className="whitespace-nowrap px-2 py-2 text-right" title={shots && ['2PTS', '3PTS', 'LF'].includes(h) ? 'Réussis / tentés' : undefined}>
                  {h}
                </th>
              ))}
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {sorted.map((l) => {
              const p = tt.players.get(l.playerId);
              if (!p) return null;
              const top = matchBadges(tt, matchId, p.id, totals)[0];
              return (
                <tr key={l.playerId} className="border-t border-white/5 transition-colors hover:bg-white/[0.04]">
                  <th scope="row" className="sticky left-0 z-10 w-36 max-w-36 bg-night px-3 py-2.5 text-left sm:w-auto sm:max-w-64">
                    <Link to={`/joueur/${p.id}?match=${matchId}`} className="flex items-center gap-2">
                      <Avatar src={p.avatar} name={p.name} size={32} color={team.color} />
                      <div className="min-w-0">
                        <div className="truncate font-cond text-[15px] font-extrabold uppercase">
                          {p.number !== null && <span className="mr-1.5 text-chalk/40">#{p.number}</span>}
                          {p.name}
                        </div>
                        {top && top.weight >= 60 && <div className="truncate text-[11px] text-amber">{top.icon} {top.label}</div>}
                      </div>
                    </Link>
                  </th>
                  <td className="stat-num px-2 text-right text-xl text-chalk">{l.pts}</td>
                  {(['reb', 'ast', 'stl', 'blk'] as const).map((k) => (
                    <td key={k} className={`px-2 text-right font-cond text-base font-bold ${l[k] ? 'text-chalk/90' : 'text-chalk/60'}`}>
                      {l[k]}
                    </td>
                  ))}
                  {SHOT.map(([m, x]) => (
                    <td key={m} className={`whitespace-nowrap px-2 text-right font-cond text-base font-bold ${l[m] || l[x] ? 'text-chalk/90' : 'text-chalk/60'}`}>
                      {shotTxt(l[m], l[x])}
                    </td>
                  ))}
                  <td className={`px-2 text-right font-cond text-base font-bold ${l.fouls ? 'text-chalk/90' : 'text-chalk/60'}`}>{l.fouls}</td>
                  <td className="px-3 text-right">
                    {on('partage') && <button onClick={() => onShare(p.id)} className="grid h-8 w-8 place-items-center rounded-full bg-white/5 text-chalk/60 hover:bg-flame hover:text-white" aria-label={`Partager la fiche de ${p.name}`}>
                      <Share2 size={14} />
                    </button>}
                  </td>
                </tr>
              );
            })}
            <tr className="border-t border-white/15 bg-white/[0.03] font-cond font-extrabold uppercase">
              <th scope="row" className="sticky left-0 z-10 bg-night px-3 py-2.5 text-left text-xs tracking-widest text-chalk/65">Total</th>
              <td className="stat-num px-2 text-right text-xl">{tot('pts')}</td>
              {(['reb', 'ast', 'stl', 'blk'] as const).map((k) => (
                <td key={k} className="px-2 text-right">
                  {tot(k)}
                </td>
              ))}
              {SHOT.map(([m, x]) => (
                <td key={m} className="whitespace-nowrap px-2 text-right">
                  {shotTxt(tot(m), tot(x))}
                </td>
              ))}
              <td className="px-2 text-right">{tot('fouls')}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>)}
      {shots && <p className="border-t border-white/5 px-4 py-2 text-[11px] text-chalk/55">2PTS, 3PTS, LF : tirs réussis / tirs tentés.</p>}
    </div>
  );
}
