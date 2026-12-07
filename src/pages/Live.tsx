import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, FastForward, Pause, Play as PlayIcon, Share2, Trophy, RotateCcw } from 'lucide-react';
import { useMatchPlays, useTournament } from '../data/store';
import { EVENT } from '../config/event';
import type { Tournament } from '../data/types';
import { useBigPlay, useReplay } from '../lib/live';
import { currentLive, currentUpcoming, edition } from '../lib/edition';
import { BigPlayBanner } from '../components/Broadcast';
import { gameScore, winnerOf } from '../lib/stats';
import { fmtDay, fmtTime, periodLabel } from '../lib/format';
import { matchResultCard } from '../lib/cards';
import { vibrate } from '../lib/perf';
import { Avatar, LiveBadge, TeamLogo } from '../components/ui';
import { PlayByPlay } from '../components/GameViz';
import { HypeBar, MvpVote, PredictionCard } from '../components/FanZone';
import ShareSheet from '../components/ShareSheet';
import { ScoreConnection } from '../components/ScoreConnection';
import Stream from '../components/Stream';
import { DunkCta } from '../components/DunkAlert';
import { PhotoSend, PhotoWall } from '../components/Photos';
import { photosOpen } from '../lib/photos';
import { MatchRow } from '../components/MatchRow';
import { on } from '../config/features';
import Teaser from '../components/Teaser';

export default function Live() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const { t } = useTournament();
  const tt = t!;
  const demo = params.has('demo');

  const realLive = id ? tt.matches.find((m) => m.id === Number(id)) : currentLive(tt);
  if (demo) return <DemoLive t={tt} onExit={() => setParams({})} />;
  if (realLive) return <LiveBoard t={tt} matchId={realLive.id} />;
  return <NoLive t={tt} />;
}

/* ------------------------------------------------------------------
   Pas de match en cours
------------------------------------------------------------------- */
function NoLive({ t }: { t: Tournament }) {
  const ed = edition(t, EVENT.currentEdition);
  const next = currentUpcoming(t)[0];
  const last = [...t.matches].reverse().find((m) => m.status === 'finished' && m.editionId === EVENT.currentEdition);
  const featured = next ?? last;
  const after = currentUpcoming(t).slice(1, 4);
  return (
    <div className="mx-auto max-w-6xl px-4 pb-10 pt-24 md:px-8 md:pt-32">
      <div className="eyebrow mb-3">Live Center · {ed.label}</div>
      <h1 className="font-display text-6xl md:text-8xl">
        {next ? (
          <>
            Prochain direct <span className="text-fire">{fmtDay(next.start)}</span>
          </>
        ) : last ? (
          <>Dernier <span className="text-fire">résultat</span></>
        ) : (
          <>
            Le direct <span className="text-stroke">se prépare</span>
          </>
        )}
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-chalk/70">
        {next
          ? `Coup d’envoi prévu à ${fmtTime(next.start)}, heure de Pointe-Noire. Le score, chaque action et la vidéo s’afficheront ici en direct.`
          : last ? `Match du ${fmtDay(last.start)}. La feuille de match rassemble le score et les statistiques.`
          : `Retrouve ici le score et les actions dès le premier match de l’${ed.label}.`}
      </p>

      <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-6">
          {featured && <MatchRow t={t} m={featured} />}
          {/* avant le tournoi : un vrai direct YouTube de test, pour montrer que la diffusion est branchée */}
          <Stream source={null} live={false} demo={on('directTest')} archiveTeaser />
        </div>
        <aside className="flex flex-col gap-4">
          <DunkCta />
          {next && on('pronostics') && <PredictionCard t={t} match={next} />}
          {/* à quoi ressemblera le direct : la finale de l'an dernier, rejouée action par action */}
          <Link to="/live?demo" className="panel group flex items-center gap-3 p-4 ring-1 ring-white/10 transition hover:bg-white/[0.06]">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-crimson to-ember">
              <PlayIcon size={18} fill="currentColor" />
            </span>
            <div className="min-w-0">
              <div className="font-display text-2xl leading-none">Voir le direct en démo</div>
              <div className="mt-0.5 font-cond text-xs font-bold uppercase tracking-wider text-chalk/60">La finale {edition(t, EVENT.currentEdition - 1).label}, rejouée</div>
            </div>
          </Link>
          {after.length > 0 && (
            <div>
              <div className="eyebrow mb-3">Ensuite au programme</div>
              <div className="flex flex-col gap-2">
                {after.map((m) => (
                  <MatchRow key={m.id} t={t} m={m} compact />
                ))}
              </div>
              <Link to="/matchs" className="mt-3 inline-flex items-center gap-1.5 font-cond text-xs font-bold uppercase tracking-widest text-amber hover:text-chalk">
                Tout le programme <ArrowRight size={13} />
              </Link>
            </div>
          )}
          {last && next && (
            <div>
              <div className="eyebrow mb-3">Dernier résultat</div>
              <MatchRow t={t} m={last} />
            </div>
          )}
        </aside>
      </div>
      {/* en attendant le coup d'envoi : les visuels officiels du tournoi */}
      {next && on('accueilTeaser') && (
        <div className="mt-16">
          <Teaser />
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------
   Démo : rejoue la finale de l'édition précédente
------------------------------------------------------------------- */
function DemoLive({ t, onExit }: { t: Tournament; onExit: () => void }) {
  const r = useReplay(t, true);
  if (!r.match) return <NoLive t={t} />;
  const done = r.step >= r.total;
  return (
    <LiveBoard
      t={r.view}
      matchId={r.match.id}
      demo
      demoDone={done}
      topSlot={
        <div className="flex justify-center">
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-full bg-amber px-2 py-1 pl-4 font-cond text-xs font-extrabold uppercase tracking-widest text-ink shadow-xl">
            Démo · finale {edition(t, EVENT.currentEdition - 1).label} rejouée
            <span className="tabular-nums opacity-60">{Math.round((r.step / Math.max(1, r.total)) * 100)}%</span>
            <button onClick={() => r.setPaused((p) => !p)} disabled={done} className="grid h-7 w-7 place-items-center rounded-full bg-ink/15 disabled:opacity-40" aria-label={r.paused ? 'Reprendre' : 'Pause'}>
              {r.paused ? <PlayIcon size={14} /> : <Pause size={14} />}
            </button>
            <button onClick={() => r.setSpeed((x) => (x >= 8 ? 1 : x * 2))} className="flex h-7 items-center gap-1 rounded-full bg-ink/15 px-2" aria-label="Vitesse">
              <FastForward size={14} /> x{r.speed}
            </button>
            <button onClick={r.restart} className="grid h-7 w-7 place-items-center rounded-full bg-ink/15" aria-label="Recommencer">
              <RotateCcw size={14} />
            </button>
            <button onClick={onExit} className="rounded-full bg-ink px-3 py-1 text-amber">
              Quitter
            </button>
          </div>
        </div>
      }
    />
  );
}

/* ------------------------------------------------------------------
   Le tableau de bord live
------------------------------------------------------------------- */
function LiveBoard({ t, matchId, demo = false, demoDone = false, topSlot }: { t: Tournament; matchId: number; demo?: boolean; demoDone?: boolean; topSlot?: ReactNode }) {
  const m = t.matches.find((x) => x.id === matchId)!;
  const a = t.teams.get(m.teamA ?? -1);
  const b = t.teams.get(m.teamB ?? -1);
  useMatchPlays(demo ? null : matchId);
  const plays = useMemo(() => t.plays.filter((p) => p.matchId === matchId), [t, matchId]);
  const lines = useMemo(() => t.stats.filter((s) => s.matchId === matchId), [t, matchId]);
  const bigPlay = useBigPlay(plays, demo);
  const [shareOpen, setShareOpen] = useState(false);
  const [finalDismissed, setFinalDismissed] = useState(false);
  const wasLive = useRef(m.status === 'live' || demo);
  useEffect(() => {
    if (bigPlay) vibrate(bigPlay.kind === 'fg3' ? [30, 50, 30] : 25);
  }, [bigPlay]);

  useEffect(() => {
    if (m.status === 'live') wasLive.current = true;
  }, [m.status]);

  const leadersBy = (teamId: number | null) => [...lines].filter((l) => l.teamId === teamId).sort((x, y) => y.pts - x.pts || gameScore(y) - gameScore(x))[0];
  const showFinal = (demo ? demoDone : m.status === 'finished' && wasLive.current) && !finalDismissed;
  const result = useMemo(() => matchResultCard(t, matchId), [t, matchId]);

  return (
    <div className="relative overflow-x-clip pb-10 pt-20 md:pt-28">
      <div className="absolute inset-x-0 top-0 h-[60vh]" style={{ background: `radial-gradient(ellipse at 10% 0%, ${a?.color}50, transparent 55%), radial-gradient(ellipse at 90% 0%, ${b?.color}50, transparent 55%)` }} />

      {topSlot && <div className="relative z-10 mx-auto mt-2 max-w-6xl px-3 md:px-8">{topSlot}</div>}
      {/* scorebug */}
      <div className="sticky top-16 z-30 -mt-2 md:top-20">
        {!demo && <ScoreConnection />}
        <div className="mx-auto max-w-6xl px-3 md:px-8">
          <div className="panel grain relative mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 overflow-hidden !bg-ink/80 p-3 md:p-5">
            {[a, b].map((team, i) => {
              const score = i === 0 ? m.scoreA : m.scoreB;
              const fouls = i === 0 ? m.foulsA : m.foulsB;
              return (
                <div key={i} className={`flex min-w-0 flex-col items-center gap-1 text-center sm:flex-row sm:text-left md:gap-3 ${i === 1 ? 'order-3 sm:flex-row-reverse sm:text-right' : ''}`}>
                  <TeamLogo team={team} size={36} className="hidden sm:block md:!h-16 md:!w-16" />
                  <div className="min-w-0 max-w-full sm:flex-1">
                    <div className="break-words font-cond text-base font-extrabold uppercase leading-tight md:text-2xl">{team?.name ?? 'À déterminer'}</div>
                    <div className={`mt-1 flex justify-center gap-0.5 ${i === 1 ? 'sm:justify-end' : 'sm:justify-start'}`} aria-label={`${fouls} fautes`}>
                      {Array.from({ length: 5 }).map((_, k) => (
                        <span key={k} className={`h-1.5 w-3 rounded-full ${k < fouls ? (fouls >= 5 ? 'bg-crimson-hot' : 'bg-amber') : 'bg-white/10'}`} />
                      ))}
                    </div>
                  </div>
                  <AnimatePresence mode="popLayout">
                    <motion.span key={score} initial={{ y: -30, opacity: 0, scale: 1.4 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 30, opacity: 0 }} transition={{ type: 'spring', damping: 14 }} className="stat-num shrink-0 text-center text-4xl sm:text-5xl md:text-7xl">
                      {score}
                    </motion.span>
                  </AnimatePresence>
                </div>
              );
            })}
            <div className="order-2 flex flex-col items-center gap-1 px-1">
              {m.status === 'live' ? <LiveBadge label={periodLabel(m.period, m.regulationPeriods)} className="!px-2 !text-[10px]" /> : <span className="font-cond text-xs font-bold uppercase tracking-widest text-chalk/50">{m.status === 'finished' ? 'Final' : fmtTime(m.start)}</span>}
            </div>
          </div>
        </div>
      </div>

      {/* action marquante */}
      <AnimatePresence>
        {bigPlay && <BigPlayBanner t={t} p={bigPlay} />}
      </AnimatePresence>

      <div className="relative mx-auto mt-6 max-w-6xl px-3 md:px-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="flex min-w-0 flex-col gap-4">
            {/* pas encore de lien YouTube pour ce match : un vrai direct de test, marqué « Test », plutôt qu'un cadre vide */}
            <Stream source={m.stream} live={m.status === 'live'} demo={demo || (!m.stream && on('directTest'))} />
            {/* leaders en direct */}
            <div className="grid grid-cols-2 gap-3">
              {[a, b].map((team) => {
                const l = team ? leadersBy(team.id) : null;
                const p = l ? t.players.get(l.playerId) : null;
                return (
                  <div key={team?.id} className="panel flex items-center gap-3 p-3">
                    {p ? (
                      <>
                        <Avatar src={p.avatar} name={p.name} size={44} color={team?.color} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-cond text-sm font-extrabold uppercase">{p.name}</div>
                          <div className="text-xs text-muted">
                            <b className="text-amber">{l!.pts}</b> pts · {l!.reb} reb · {l!.ast} pd
                          </div>
                        </div>
                      </>
                    ) : (
                      <span className="text-xs text-muted">Meilleur joueur {team?.name}</span>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="eyebrow mt-2">Le fil du match</div>
            <PlayByPlay t={t} plays={plays} match={m} limit={30} />
            {!demo && on('photosPublic') && (
              <div className="mt-6">
                <PhotoWall matchId={m.id} />
              </div>
            )}
          </div>
          <aside className="flex flex-col gap-4">
            {!demo && <DunkCta />}
            {!demo && on('photosPublic') && photosOpen(m, EVENT.currentEdition) && <PhotoSend matchId={m.id} />}
            {on('reactions') && !demo && <HypeBar matchId={m.id} demo={false} />}
            {m.status === 'scheduled' ? on('pronostics') && <PredictionCard t={t} match={m} /> : on('voteMvp') && <MvpVote t={t} match={m} />}
            <Link to={`/match/${m.id}`} className="btn btn-ghost">
              Feuille de match complète
            </Link>
          </aside>
        </div>
      </div>

      {/* coup de sifflet final */}
      <AnimatePresence>
        {showFinal && (
          <motion.div className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/90 p-6 backdrop-blur-lg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="w-full max-w-lg text-center" initial={{ scale: 0.8, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', damping: 16 }}>
              <Trophy className="mx-auto h-16 w-16 text-amber" />
              <div className="eyebrow mt-4">Coup de sifflet final</div>
              <div className="mt-4 flex items-center justify-center gap-5">
                <TeamLogo team={a} size={72} ring={winnerOf(m) === a?.id} />
                <span className="stat-num text-7xl">{m.scoreA}</span>
                <span className="font-display text-4xl text-crimson">–</span>
                <span className="stat-num text-7xl">{m.scoreB}</span>
                <TeamLogo team={b} size={72} ring={winnerOf(m) === b?.id} />
              </div>
              <div className="mt-4 font-display text-4xl">{t.teams.get(winnerOf(m) ?? -1)?.name ?? 'Égalité'} l’emporte</div>
              <p className="mt-3 text-sm text-chalk/60">Joueurs : vos fiches de match sont prêtes. Partagez-les en story !</p>
              <div className="mt-8 flex flex-col gap-3">
                {on('partage') && (
                  <button onClick={() => setShareOpen(true)} className="btn btn-primary">
                    <Share2 size={18} /> Partager le résultat
                  </button>
                )}
                <Link to={`/match/${m.id}`} className="btn btn-amber">
                  Voir les fiches joueurs
                </Link>
                <button onClick={() => setFinalDismissed(true)} className="font-cond text-sm font-bold uppercase tracking-widest text-chalk/50">
                  Fermer
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <ShareSheet open={shareOpen} onClose={() => setShareOpen(false)} title="Résultat" filename={`hoops-match-${m.id}`} render={result.render} text={result.text} url={result.url} />
    </div>
  );
}
