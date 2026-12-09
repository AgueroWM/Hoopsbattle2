import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion, useInView, useScroll, useTransform } from 'motion/react';
import { ArrowRight, CalendarDays, MapPin, Play, Radio, MonitorPlay, Trophy, Tv, type LucideIcon } from 'lucide-react';
import { useTournament } from '../data/store';
import { EVENT } from '../config/event';
import { currentLive, currentUpcoming, edition, editionTeamIds } from '../lib/edition';
import { championOf, editionNumbers, finalOf, leaders, singleGameRecords } from '../lib/stats';
import { Avatar, LiveBadge, Reveal, TeamLogo } from '../components/ui';
import { ActionMosaic, Chapter } from '../components/Story';
import { ScoreBug } from '../components/Broadcast';
import HoloCard from '../components/HoloCard';
import { fmtDay, fmtShortDay, fmtTime } from '../lib/format';
import type { Match } from '../data/types';
import { MatchRow } from '../components/MatchRow';
import { useCountdown } from '../lib/hooks';
import { IntroTitle } from '../intros/IntroTitle';
import { INTRO_DONE, introWillShow } from '../components/Intro';
import HeroBall from '../components/HeroBall';
import HeroAffiche from '../components/HeroAffiche';
import Teaser from '../components/Teaser';
import { FeedStrip } from '../components/FeedStrip';
import { on } from '../config/features';


export default function Home() {
  const { t, totalsByEdition, ratingsByEdition } = useTournament();
  const tt = t!;
  const CUR = EVENT.currentEdition;
  const PREV = CUR - 1;
  const ed = edition(tt, CUR);
  const prev = edition(tt, PREV);
  // tant que le film d'intro joue par-dessus, l'image reste figée sur la même image que la fin du film
  const [filmDone, setFilmDone] = useState(() => !introWillShow());
  useEffect(() => {
    if (filmDone) return;
    const on = () => setFilmDone(true);
    window.addEventListener(INTRO_DONE, on);
    return () => window.removeEventListener(INTRO_DONE, on);
  }, [filmDone]);
  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] });
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '18%']);
  const titleOpacity = useTransform(scrollYProgress, [0, 0.5], [1, 0]);
  const doors = useDoors();

  const live = currentLive(tt);
  const latest = [...tt.matches].reverse().find((m) => m.editionId === CUR && m.status === 'finished');
  const upcoming = currentUpcoming(tt);

  const teamsII = editionTeamIds(tt, CUR).map((id) => tt.teams.get(id)!);
  const champion = championOf(tt, PREV);
  const final = finalOf(tt, PREV);
  const nums = useMemo(() => editionNumbers(tt, PREV), [tt, PREV]);
  const totals = totalsByEdition(PREV);
  const ratings = ratingsByEdition(PREV);
  const top = useMemo(() => leaders(totals, 'pts')[0], [totals]);
  const records = useMemo(() => singleGameRecords(tt, PREV, ['pts', 'fg3m']), [tt, PREV]);
  const ptsRecord = records.find((r) => r.key === 'pts');

  const cta = (
    <div className="flex flex-wrap justify-center gap-2">
      {live ? (
        <Link to={`/live/${live.id}`} className="btn btn-primary btn-shine"><Radio size={17} /> Suivre le match</Link>
      ) : upcoming.length ? (
        <Link to="/matchs" className="btn btn-primary btn-shine"><CalendarDays size={17} /> Programme</Link>
      ) : latest ? (
        <Link to={`/match/${latest.id}`} className="btn btn-primary btn-shine">Dernier résultat</Link>
      ) : (
        <a href="#tournoi" className="btn btn-primary btn-shine">Infos du tournoi</a>
      )}
      <Link to="/joueurs" className="btn btn-ghost backdrop-blur">Joueurs</Link>
    </div>
  );

  return (
    <div className="overflow-x-clip">
      {/* ============ HERO : l'affiche officielle, animée (ou, option coupée, la suite directe du film d'intro) ============ */}
      {on('heroAffiche') ? (
        <HeroAffiche
          ready={filmDone}
          actions={
            <div className="flex flex-wrap justify-center gap-2 lg:justify-start">
              {live ? (
                <Link to={`/live/${live.id}`} className="btn btn-shine bg-[#0b1636] text-white shadow-[0_12px_30px_-10px_rgba(11,22,54,0.9)] hover:bg-[#13214a]"><Radio size={17} /> Suivre le match</Link>
              ) : (
                <Link to="/matchs" className="btn btn-shine bg-[#0b1636] text-white shadow-[0_12px_30px_-10px_rgba(11,22,54,0.9)] hover:bg-[#13214a]"><CalendarDays size={17} /> Le programme</Link>
              )}
              <Link to="/joueurs" className="btn bg-white text-[#0b1636] shadow-[0_12px_30px_-12px_rgba(90,30,0,0.6)] hover:bg-[#fff4e0]">Les joueurs</Link>
            </div>
          }
        />
      ) : (
      <section ref={heroRef} className="@container relative h-[100svh] min-h-[560px] overflow-hidden bg-[#04060f]">
        <motion.div className="absolute inset-0" style={{ y: bgY }}>
          <div className={`absolute inset-0 origin-[50%_72%] ${filmDone ? 'animate-push-in' : ''}`}>
            <picture>
              <source media="(orientation: portrait)" srcSet="/intro/hero-9x16.webp" />
              <img src="/intro/hero-16x9.webp" alt="" fetchPriority="high" className="hb-plan absolute inset-0 h-full w-full" />
            </picture>
            {/* le ballon du film devient un vrai ballon 3D : on le fait tourner, on le lance */}
            {on('ballon3d') && <HeroBall start={filmDone} />}
          </div>
        </motion.div>
        {/* les projecteurs respirent, de la poussière flotte dans la lumière */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1/2 animate-breathe bg-[radial-gradient(ellipse_at_50%_8%,rgba(255,225,180,0.16),transparent_60%)]" />
        <Dust />
        <div className="grain pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,transparent_45%,rgba(0,0,0,0.55)_100%)]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[40%] bg-gradient-to-t from-ink via-ink/55 to-transparent" />
        {/* sous le menu : un voile pour qu'il reste lisible devant les projecteurs */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 to-transparent" />

        <motion.div style={{ opacity: titleOpacity }} className="hb-titre absolute inset-x-0 -translate-y-1/2 px-[4cqw]">
          {/* pendant un tir du ballon, le titre s'efface pour laisser voir le panier */}
          <div className="hb-hero-copy">
          <IntroTitle show />
          {/* téléphone : le prochain match se place sous le titre, le ballon 3D garde toute la place en bas */}
          <motion.div
            className="absolute left-1/2 top-full mt-5 w-max max-w-[94vw] -translate-x-1/2 md:hidden"
            initial={{ opacity: 0, y: 10 }}
            animate={filmDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
            transition={{ duration: 0.9, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
          >
            <HeroStatus />
          </motion.div>
          </div>
        </motion.div>

        {/* bas du plan : où en est le tournoi + les deux portes principales */}
        <motion.div
          className="pointer-events-none absolute inset-x-0 bottom-[5.75rem] mx-auto flex max-w-7xl flex-col items-center gap-3 px-5 md:bottom-12 md:flex-row md:items-end md:justify-between md:gap-4 md:px-8 [&>*]:pointer-events-auto"
          initial={{ opacity: 0, y: 24 }}
          animate={filmDone ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
          transition={{ duration: 0.9, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className="flex flex-col items-center gap-3 md:items-start md:gap-4">
            <div className="hidden md:block">
              <HeroStatus />
            </div>
            {cta}
          </div>
          {on('introFilm') && (
            <a href="/?intro" className="hidden items-center gap-2 font-cond text-xs font-bold uppercase tracking-[0.3em] text-chalk/50 transition hover:text-amber md:inline-flex">
              <Play size={13} className="fill-current" /> Revoir le film
            </a>
          )}
        </motion.div>
      </section>
      )}

      {/* ============ LES PORTES : tout le site en un coup d'œil ============ */}
      {on('accueilPortes') && (
      <section className="relative z-10 mx-auto max-w-7xl px-4 md:px-8">
        <Reveal>
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="font-display text-3xl md:text-5xl">Le tournoi, en un geste</h2>
            <span className="hidden font-cond text-xs font-bold uppercase tracking-[0.25em] text-chalk/45 md:block">Live · matchs · joueurs · équipes</span>
            <a href="/?intro" className="inline-flex shrink-0 items-center gap-1.5 pb-1 font-cond text-[11px] font-bold uppercase tracking-[0.25em] text-chalk/50 md:hidden">
              <Play size={11} className="fill-current" /> Revoir le film
            </a>
          </div>
        </Reveal>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {doors.map((d, i) => (
            <Reveal key={d.to} delay={i * 0.06} className={d.wide ? 'col-span-2 md:col-span-1' : ''}>
              <Door {...d} />
            </Reveal>
          ))}
        </div>
      </section>
      )}

      {/* ============ LE FEED : les dernières photos et vidéos ============ */}
      <FeedStrip />

      {/* ============ LA BANDE-ANNONCE : les visuels officiels du tournoi ============ */}
      {on('accueilTeaser') && (
        <section className="relative mx-auto max-w-7xl px-4 pt-16 md:px-8 md:pt-24">
          <Teaser affiche={!on('heroAffiche')} />
        </section>
      )}

      {/* ============ 01 — LA SAISON ============ */}
      {on('accueilSaison') && (
      <section id="tournoi" className="relative mx-auto max-w-7xl scroll-mt-16 px-5 py-16 md:px-8 md:py-24">
        <Chapter n="01" label={ed.label} />
        <Reveal>
          <h2 className="max-w-5xl font-display text-6xl md:text-8xl">
            Nouvelle saison. <span className="text-stroke">Nouvelles</span> équipes. <span className="text-blaze">Même</span> couronne.
          </h2>
        </Reveal>

        <div className="mt-12 grid gap-3 md:grid-cols-3">
          {[
            { icon: CalendarDays, label: 'Dates', value: ed.dates, ok: ed.datesKnown },
            { icon: MapPin, label: 'Lieu', value: ed.venue ?? `${EVENT.venue} · ${EVENT.venueDetail}`, ok: true },
            { icon: MonitorPlay, label: 'Diffusion', value: 'En direct sur YouTube', ok: true, href: EVENT.youtube.url || undefined },
          ].map((x, i) => (
            <Reveal key={x.label} delay={i * 0.06}>
              <a href={x.href} target={x.href ? '_blank' : undefined} rel="noreferrer" className={`panel flex h-full items-center gap-4 p-5 ${x.href ? 'transition hover:bg-white/[0.07]' : 'pointer-events-none'}`}>
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${x.ok ? 'bg-amber/15 text-amber' : 'bg-white/5 text-chalk/40'}`}>
                  <x.icon size={22} />
                </span>
                <div className="min-w-0">
                  <div className="eyebrow !text-[10px] !text-chalk/50">{x.label}</div>
                  <div className={`mt-0.5 font-cond text-lg font-bold uppercase leading-tight ${x.ok ? 'text-chalk' : 'text-chalk/55'}`}>{x.value}</div>
                </div>
              </a>
            </Reveal>
          ))}
        </div>

        {/* le casting */}
        <div className="mt-16">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <div className="eyebrow mb-2">Les équipes</div>
              <div className="font-display text-4xl md:text-5xl">{teamsII.length ? `${teamsII.length} équipe${teamsII.length > 1 ? 's' : ''} annoncée${teamsII.length > 1 ? 's' : ''}` : 'Équipes à venir'}</div>
            </div>
            <Link to="/equipes" className="shrink-0 font-cond text-sm font-bold uppercase tracking-widest text-amber">
              {teamsII.length ? 'Tout voir →' : 'Les équipes →'}
            </Link>
          </div>
          {teamsII.length ? (
            <div className="grid grid-cols-3 gap-4 sm:grid-cols-5 lg:grid-cols-8">
              {teamsII.map((team, i) => (
                <Reveal key={team.id} delay={(i % 8) * 0.03}>
                  <Link to={`/equipe/${team.id}`} className="group flex flex-col items-center gap-2">
                    <TeamLogo team={team} size={76} ring={champion?.id === team.id} className="transition-transform duration-300 group-hover:-translate-y-1 group-hover:scale-105" />
                    <span className="line-clamp-1 text-center font-cond text-xs font-bold uppercase tracking-wide text-chalk/70">{team.name}</span>
                  </Link>
                </Reveal>
              ))}
            </div>
          ) : (
            <p className="max-w-xl text-chalk/75">Les effectifs seront publiés à mesure que les équipes seront confirmées.</p>
          )}
        </div>

        {upcoming.length > 0 && (
          <div className="mt-16">
            <div className="mb-4 flex items-end justify-between">
              <div className="font-display text-4xl">Au programme</div>
              <Link to="/matchs" className="font-cond text-sm font-bold uppercase tracking-widest text-amber">
                Calendrier →
              </Link>
            </div>
            <div className="flex flex-col gap-2">
              {upcoming.slice(0, 4).map((m) => (
                <MatchRow key={m.id} t={tt} m={m} />
              ))}
            </div>
          </div>
        )}
      </section>
      )}

      {/* ============ 02 — VIVRE CHAQUE MATCH ============ */}
      {on('accueilVivreMatch') && (
      <section className="relative overflow-hidden py-24 md:py-36">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-navy/25 to-transparent" />
        <div className="relative mx-auto max-w-7xl px-5 md:px-8">
          <Chapter n="02" label="Vivre chaque match" />
          <Reveal>
            <h2 className="max-w-4xl font-display text-6xl md:text-8xl">
              Où que tu sois, <span className="text-blaze">tu es dans la salle.</span>
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mt-6 max-w-2xl text-lg text-chalk/70">
              Chaque panier est saisi au bord du terrain, à la seconde. Le même score s’affiche partout en même temps : sur ton téléphone, sur l’écran géant et sur le direct YouTube.
            </p>
          </Reveal>

          <ScreenPreview />

          {/* la carte joueur */}
          {top && (
            <Reveal>
              <div className="panel mt-6 grid items-center gap-8 overflow-hidden p-6 md:grid-cols-[300px_1fr] md:p-10">
                <Link to={`/joueur/${top.player.id}?edition=${PREV}`} className="mx-auto block w-full max-w-[300px]">
                  <HoloCard player={top.player} team={top.team} ratings={ratings.get(top.player.id)} edition={prev.label} />
                </Link>
                <div>
                  <div className="eyebrow mb-3">Après le match</div>
                  <div className="font-display text-5xl md:text-6xl">
                    Ta carte. <span className="text-fire">Ta story.</span>
                  </div>
                  <p className="mt-4 max-w-lg text-chalk/70">
                    Chaque joueur reçoit sa carte avec sa note, ses stats et ses distinctions calculées automatiquement (« Meilleur marqueur du match », « Record du tournoi »). Elle est prête à partager en story Instagram en un tap.
                  </p>
                  <Link to={`/joueur/${top.player.id}?edition=${PREV}`} className="btn btn-primary mt-6">
                    Voir une carte <ArrowRight size={16} />
                  </Link>
                </div>
              </div>
            </Reveal>
          )}
        </div>
      </section>
      )}

      {/* ============ 03 — STANDING OVATION ============ */}
      {on('accueilOvation') && (
      <section className="relative overflow-hidden py-24 md:py-36">
        {champion && <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 30% 50%, ${champion.color}33, transparent 60%)` }} />}
        <div className="relative mx-auto max-w-7xl px-5 md:px-8">
          <Chapter n="03" label={`Standing ovation · ${prev.label}`} />
          <div className="grid items-center gap-10 md:grid-cols-[auto_1fr]">
            {champion && (
              <Reveal>
                <Link to="/edition-2" className="group flex flex-col items-center text-center">
                  <TeamLogo team={champion} size={190} ring className="shadow-[0_0_100px_-10px_rgba(247,168,35,0.55)] transition-transform duration-700 group-hover:scale-105" />
                  <div className="mt-5 font-display text-5xl">{champion.name}</div>
                  <div className="mt-1 font-cond text-sm font-bold uppercase tracking-[0.3em] text-amber">Champion {prev.label}</div>
                </Link>
              </Reveal>
            )}
            <div>
              <Reveal>
                <h2 className="font-display text-5xl md:text-7xl">
                  L’an dernier, ils ont <span className="text-fire">écrit l’histoire.</span>
                </h2>
              </Reveal>
              <Reveal delay={0.08}>
                <p className="mt-5 max-w-xl text-lg text-chalk/70">
                  {prev.dates} : {nums.teams} équipes, {nums.players} joueurs, {nums.points.toLocaleString('fr-FR')} points.
                  {final && ` Une finale gagnée ${Math.max(final.scoreA, final.scoreB)}–${Math.min(final.scoreA, final.scoreB)}.`} On se lève pour eux.
                </p>
              </Reveal>
              <Reveal delay={0.14}>
                <div className="mt-8 grid gap-3 sm:grid-cols-2">
                  {top && (
                    <Link to={`/joueur/${top.player.id}?edition=${PREV}`} className="panel flex items-center gap-4 p-4 transition hover:bg-white/[0.07]">
                      <Avatar src={top.player.avatar} name={top.player.name} size={56} />
                      <div className="min-w-0 flex-1">
                        <div className="eyebrow !text-[10px]">Meilleur marqueur</div>
                        <div className="truncate font-cond text-xl font-extrabold uppercase">{top.player.name}</div>
                      </div>
                      <div className="stat-num text-4xl text-amber">{top.pts}</div>
                    </Link>
                  )}
                  {ptsRecord && (
                    <Link to={`/joueur/${ptsRecord.line.playerId}?match=${ptsRecord.match.id}`} className="panel flex items-center gap-4 p-4 transition hover:bg-white/[0.07]">
                      <Avatar src={tt.players.get(ptsRecord.line.playerId)?.avatar} name={tt.players.get(ptsRecord.line.playerId)?.name ?? ''} size={56} />
                      <div className="min-w-0 flex-1">
                        <div className="eyebrow !text-[10px]">Record en un match</div>
                        <div className="truncate font-cond text-xl font-extrabold uppercase">{tt.players.get(ptsRecord.line.playerId)?.name}</div>
                      </div>
                      <div className="stat-num text-4xl text-amber">{ptsRecord.value}</div>
                    </Link>
                  )}
                </div>
              </Reveal>
              <Reveal delay={0.2}>
                <Link to="/edition-2" className="btn btn-amber mt-8">
                  <Trophy size={17} /> Revivre l’{prev.label}
                </Link>
              </Reveal>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* ============ PARTENAIRES ============ */}
      {on('accueilPartenaires') && (
      <section className="border-t border-white/5">
        <div className="mx-auto flex max-w-7xl flex-col items-center gap-6 px-5 py-14 md:flex-row md:justify-between md:px-8">
          <div className="eyebrow !text-chalk/50">Ils font le tournoi</div>
          <div className="flex items-center gap-8">
            {EVENT.partners.map((p) => (
              <div key={p.name} className="flex items-center gap-3">
                <img src={p.logo} alt={p.name} className="h-14 w-14 rounded-full bg-white object-contain" />
                <span className="font-cond text-lg font-bold uppercase tracking-wide text-chalk/80">{p.name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
      )}
    </div>
  );
}

/** Aperçu réel de la diffusion : la photo du terrain + le vrai bandeau de score (données de la finale). */
function ScreenPreview() {
  const { t } = useTournament();
  const tt = t!;
  const final = finalOf(tt, EVENT.currentEdition - 1);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '200px' });
  if (!final) return null;
  return (
    <Reveal>
      <div ref={ref} className="relative mt-12 aspect-video overflow-hidden rounded-3xl bg-black ring-1 ring-white/10" style={{ fontSize: 'min(1.15vw, 14px)' }}>
        <ActionMosaic count={4} className="saturate-[0.85]" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/30" />
        <div className="absolute inset-0 shadow-[inset_0_0_120px_rgba(0,0,0,0.7)]" />
        <div className="absolute left-[3%] top-[5%] flex items-center gap-2 rounded-full bg-[#ff0033] px-3 py-1 font-cond text-[1.1em] font-bold uppercase tracking-widest">
          Archive · Finale de l’Édition II
        </div>
        {inView && (
          <motion.div className="absolute bottom-[6%] left-[3%] origin-bottom-left" initial={{ x: -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.3, type: 'spring', damping: 20 }}>
            <ScoreBug t={tt} m={final} className="text-[2.2em]" />
          </motion.div>
        )}
        <Link to={`/match/${final.id}`} className="absolute bottom-[6%] right-[3%] hidden items-center gap-2 rounded-full bg-white/15 px-4 py-2 font-cond text-sm font-bold uppercase tracking-widest backdrop-blur transition hover:bg-white/25 md:flex">
          <Play size={14} fill="currentColor" /> Feuille de la finale
        </Link>
      </div>
    </Reveal>
  );
}

/* ------------------------------------------------------------------
   Accueil : pièces du nouveau plan d'ouverture
------------------------------------------------------------------- */

/** Où en est le tournoi : direct > compte à rebours réel > dates à venir. Jamais de date inventée. */
function HeroStatus() {
  const { t } = useTournament();
  const tt = t!;
  const ed = edition(tt, EVENT.currentEdition);
  const live = currentLive(tt);
  const next = currentUpcoming(tt)[0];
  const cd = useCountdown(next?.start ?? ed.kickoff);
  if (live)
    return (
      <Link to="/live" className="hb-ring hb-ring-fast flex items-center gap-4 rounded-full bg-black/45 px-5 py-2.5 ring-1 ring-white/15 backdrop-blur">
        <LiveBadge />
        <TeamLogo team={tt.teams.get(live.teamA!)} size={30} />
        <span className="stat-num text-3xl">{live.scoreA}</span>
        <span className="text-chalk/40">–</span>
        <span className="stat-num text-3xl">{live.scoreB}</span>
        <TeamLogo team={tt.teams.get(live.teamB!)} size={30} />
      </Link>
    );
  if (cd)
    return (
      <div className="hb-ring flex items-center gap-5 rounded-full bg-black/45 px-5 py-2 ring-1 ring-white/15 backdrop-blur">
        <div className="font-cond text-[11px] font-bold uppercase leading-tight tracking-widest text-chalk/60">
          <span className="mr-1.5 inline-block h-1.5 w-1.5 animate-pulse-live rounded-full bg-amber align-middle" />
          {next ? 'Prochain match' : 'Coup d’envoi'}
          <br />
          <span className="whitespace-nowrap text-amber">
            {next ? (
              <>
                <span className="sm:hidden">{fmtShortDay(next.start)}</span>
                <span className="hidden sm:inline">{fmtDay(next.start)}</span> · {fmtTime(next.start)}
              </>
            ) : (
              ed.dates
            )}
          </span>
        </div>
        <div className="flex gap-3">
          {(
            [
              ['j', cd.d],
              ['h', cd.h],
              ['min', cd.m],
              ['s', cd.s],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="text-center">
              <div className="stat-num text-2xl tabular-nums md:text-3xl">
                <Roll v={String(v).padStart(2, '0')} />
              </div>
              <div className="font-cond text-[9px] font-bold uppercase tracking-widest text-chalk/40">{k}</div>
            </div>
          ))}
        </div>
      </div>
    );
  return (
    <div className="flex items-center gap-3 rounded-full bg-black/45 px-4 py-2 ring-1 ring-white/15 backdrop-blur">
      <CalendarDays size={18} className="text-amber" />
      <span className="font-cond text-sm font-bold uppercase tracking-widest">
        <span className="text-chalk/55">{ed.label} · </span>
        {ed.dates}
      </span>
    </div>
  );
}

/** Un chiffre du compte à rebours : l'ancien descend, le nouveau tombe à sa place. */
function Roll({ v }: { v: string }) {
  return (
    <span className="relative inline-flex overflow-hidden">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={v}
          className="inline-block"
          initial={{ y: '-75%', opacity: 0 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={{ y: '75%', opacity: 0 }}
          transition={{ duration: 0.38, ease: [0.2, 0.9, 0.1, 1] }}
        >
          {v}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** Poussière dans la lumière des projecteurs (quelques points en CSS, rien à télécharger). */
function Dust() {
  const motes = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => ({
        left: (i * 37) % 100,
        top: 8 + ((i * 53) % 55),
        size: 1 + ((i * 7) % 3),
        dur: 9 + ((i * 11) % 9),
        delay: -((i * 13) % 17),
      })),
    [],
  );
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {motes.map((m, i) => (
        <span
          key={i}
          className="absolute animate-dust rounded-full bg-[#ffe6c4]"
          style={{ left: `${m.left}%`, top: `${m.top}%`, width: m.size, height: m.size, animationDuration: `${m.dur}s`, animationDelay: `${m.delay}s`, opacity: 0 }}
        />
      ))}
    </div>
  );
}

interface DoorProps {
  to: string;
  title: string;
  sub: string;
  img?: string;
  /** à la place de l'image : un petit écran (porte « Le live ») */
  screen?: ReactNode;
  /** sur téléphone : la porte prend toute la largeur */
  wide?: boolean;
  icon: LucideIcon;
  badge?: ReactNode;
  pos?: string;
}

/** Les photos d'action de l'Édition II, par groupes de 3, comme une régie qui change de caméra. */
const LIVE_SHOTS = [
  [22, 18, 26],
  [20, 15, 25],
  [19, 21, 22],
];

/** Porte « Le live » : un écran de retransmission. Vrai score si un match est en cours, sinon la finale de l'Édition II, dite comme telle. */
function LiveDoorScreen({ shown, label }: { shown: Match | undefined; label: string }) {
  const { t } = useTournament();
  const tt = t!;
  const live = shown?.status === 'live';
  const [k, setK] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setK((x) => (x + 1) % LIVE_SHOTS.length), 3200);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="absolute right-3 top-3 w-[56%] md:left-4 md:right-4 md:top-16 md:w-auto">
      <div className="relative aspect-video overflow-hidden rounded-xl bg-black shadow-[0_18px_40px_-12px_rgba(0,0,0,0.9)] ring-1 ring-white/15">
        {LIVE_SHOTS.map((ids, i) => (
          <div key={i} className={`absolute inset-0 grid grid-cols-3 transition-opacity duration-700 ${i === k ? 'opacity-100' : 'opacity-0'}`}>
            {ids.map((id) => (
              <img key={id} src={`/archive/action-${id}.webp`} alt="" loading="lazy" className="h-full w-full object-cover saturate-[0.9]" />
            ))}
          </div>
        ))}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35" />
        <div className="absolute left-[4%] top-[6%] flex items-center gap-1 rounded-full bg-[#ff0033] px-[0.6em] py-[0.25em] font-cond text-[9px] font-bold uppercase tracking-widest md:text-[10px]">
          <span className={`h-1.5 w-1.5 rounded-full bg-white ${live ? 'animate-pulse' : ''}`} /> {label}
        </div>
        {shown && shown.editionId < EVENT.currentEdition && <div className="absolute right-[4%] top-[7%] rounded bg-black/55 px-[0.5em] py-[0.15em] font-cond text-[8px] font-bold uppercase tracking-wider text-chalk/75 md:text-[9px]">Finale Édition II</div>}
        {shown && shown.status !== 'scheduled' && (
          <div className="absolute bottom-[7%] left-[4%] origin-bottom-left" style={{ fontSize: 'clamp(5.5px, 0.75vw, 9px)' }}>
            <ScoreBug t={tt} m={shown} className="text-[1.3em]" />
          </div>
        )}
      </div>
    </div>
  );
}

function useDoors(): DoorProps[] {
  const { t } = useTournament();
  const tt = t!;
  const live = currentLive(tt);
  const champion = championOf(tt, EVENT.currentEdition - 1);
  const final = finalOf(tt, EVENT.currentEdition - 1);
  const next = currentUpcoming(tt)[0];
  const last = [...tt.matches].reverse().find((m) => m.editionId === EVENT.currentEdition && m.status === 'finished');
  const archive = !live && !next && !last ? final : undefined;
  const shown = live ?? next ?? last ?? archive;
  const label = live ? 'En direct' : next ? 'Au programme' : archive ? 'Archive' : last ? 'Résultat' : 'YouTube';
  return [
    { to: archive ? `/match/${archive.id}` : '/live', title: live ? 'Le live' : next ? 'Prochain match' : last ? 'Dernier résultat' : archive ? 'Revivre la finale' : 'Le live', sub: archive ? 'Édition II · Feuille de match et statistiques' : live ? 'Score et actions en direct' : next ? fmtDay(next.start) : last ? 'Feuille de match et statistiques' : 'Suivre la prochaine rencontre', screen: <LiveDoorScreen shown={shown ?? undefined} label={label} />, wide: true, icon: Radio, badge: live ? <LiveBadge /> : undefined },
    { to: '/matchs', title: 'Matchs et stats', sub: 'Calendrier, résultats, feuilles de match', img: '/intro/door-matchs.webp', icon: CalendarDays },
    { to: '/joueurs', title: 'Les joueurs', sub: 'Effectifs, classements, cartes à partager', img: '/archive/joueur-36.webp', icon: Trophy, pos: '50% 22%' },
    { to: '/equipes', title: 'Les équipes', sub: 'Les effectifs de l’Édition III', img: champion?.logo || '/archive/equipe-1.webp', icon: Tv, pos: '50% 35%', wide: true },
  ];
}

/** Une porte : une grande image étalonnée comme le film, un titre, une phrase. */
function Door({ to, title, sub, img, screen, wide, icon: Icon, badge, pos = 'center' }: DoorProps) {
  return (
    <Link to={to} className={`group relative block overflow-hidden rounded-3xl bg-night ring-1 ring-white/10 transition duration-500 hover:ring-amber/50 md:aspect-[3/4] ${wide ? 'aspect-[16/10]' : 'aspect-[4/5]'}`}>
      {screen ? (
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,rgba(145,70,255,0.28),transparent_65%),linear-gradient(180deg,#141a33,#070a14)]" />
      ) : (
        <img src={img} alt="" loading="lazy" className="absolute inset-0 h-full w-full scale-105 object-cover brightness-[0.62] contrast-[1.12] saturate-[0.85] transition duration-700 ease-out group-hover:scale-110 group-hover:brightness-[0.75]" style={{ objectPosition: pos }} />
      )}
      {screen && <div className="transition duration-500 group-hover:-translate-y-0.5">{screen}</div>}
      <div className={`pointer-events-none absolute inset-0 ${screen ? 'bg-[linear-gradient(180deg,transparent_55%,rgba(5,7,15,0.9))]' : 'bg-[linear-gradient(180deg,rgba(5,7,15,0.1)_20%,rgba(5,7,15,0.95))]'}`} />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(255,215,160,0.18),transparent_60%)] mix-blend-screen" />
      <div className="absolute left-4 top-4 flex items-center gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-black/45 text-amber ring-1 ring-white/15 backdrop-blur">
          <Icon size={17} />
        </span>
        {badge}
      </div>
      <div className="absolute inset-x-0 bottom-0 p-4 md:p-5">
        <div className="font-display text-[1.7rem] leading-[0.95] md:text-4xl">{title}</div>
        <p className="mt-1.5 text-xs text-chalk/70 md:text-sm">{sub}</p>
        <span className="mt-3 inline-flex items-center gap-1.5 font-cond text-xs font-bold uppercase tracking-widest text-amber">
          Entrer <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  );
}

