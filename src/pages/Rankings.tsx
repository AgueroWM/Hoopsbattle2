import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Crown } from 'lucide-react';
import { useTournament } from '../data/store';
import { EVENT, editionLabel } from '../config/event';
import { currentUpcoming } from '../lib/edition';
import { fmtDay, fmtTime } from '../lib/format';
import { useCountdown } from '../lib/hooks';
import { leaders, STAT_LABEL, type PlayerTotals, type StatKey } from '../lib/stats';
import { Avatar, CountUp, Pill, TeamLogo } from '../components/ui';
import { PlayersTabs } from '../components/PlayersTabs';
import { useEditions } from './Players';
import { on } from '../config/features';

/* ------------------------------------------------------------------
   /classements — les rois de chaque statistique.
   Le meilleur marqueur sur une grande scène, une « couronne » par statistique (top 5, barres),
   puis, pour une statistique, un podium sous les projecteurs et le classement complet.
   Avant le premier match de l'édition : les couronnes de l'édition précédente (archives, dit comme tel).
------------------------------------------------------------------- */

const CATS: StatKey[] = ['pts', 'reb', 'ast', 'stl', 'blk', 'fg3m', 'ftm'];
type Cat = StatKey | 'ovr';
const isCat = (v: string | null): v is Cat => (v === 'ovr' && on('noteOvr')) || CATS.includes(v as StatKey);
const EASE = [0.16, 1, 0.3, 1] as const;
// or, argent, bronze (le bronze tire sur l'orange du site)
const MEDAL = ['#f7a823', '#cfd6e1', '#e07a3a'];

const num = (s: string) => {
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
/** un nombre qui monte quand il entre à l'écran (texte tel quel s'il n'est pas numérique) */
function Value({ v, className = '' }: { v: string; className?: string }) {
  const n = num(v);
  if (n === null) return <span className={className}>{v}</span>;
  const decimals = v.includes('.') ? v.split('.')[1].length : 0;
  return <CountUp to={n} decimals={decimals} duration={1.4} className={className} />;
}

/** portrait cerclé d'or (ou de la couleur de la médaille), avec un halo */
function Portrait({ p, size, medal = 0, glow = false }: { p: PlayerTotals; size: number; medal?: number; glow?: boolean }) {
  return (
    <span
      className="relative inline-grid shrink-0 place-items-center rounded-full p-[3px]"
      style={{
        background: medal === 0 ? 'conic-gradient(from 210deg, #ffd27a, #f7a823, #ff7a1f, #ffd27a)' : `linear-gradient(160deg, ${MEDAL[medal]}, rgba(255,255,255,0.15))`,
        boxShadow: glow ? `0 0 0 6px rgba(247,168,35,0.08), 0 18px 60px -12px ${medal === 0 ? 'rgba(255,122,31,0.65)' : 'rgba(0,0,0,0.6)'}` : undefined,
      }}
    >
      <Avatar src={p.player.avatar} name={p.player.name} size={size} color={p.team?.color} className="ring-2 ring-ink" />
    </span>
  );
}

export default function Rankings() {
  const { t, totalsByEdition, ratingsByEdition, refresh } = useTournament();
  const tt = t!;
  const [params, setParams] = useSearchParams();
  const { editions, edition } = useEditions();
  const statParam = params.get('stat');
  const cat: Cat | null = isCat(statParam) ? statParam : null;
  const [mode, setMode] = useState<'total' | 'avg'>('total');
  const changeParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: key !== 'stat', preventScrollReset: key !== 'stat' });
  };
  const totals = totalsByEdition(edition);
  const ratings = ratingsByEdition(edition);
  const rank = (c: Cat, m: 'total' | 'avg', from = totals) =>
    c === 'ovr'
      ? [...from].filter((p) => ratings.has(p.player.id)).sort((a, b) => ratings.get(b.player.id)!.ovr - ratings.get(a.player.id)!.ovr || b.impact - a.impact)
      : leaders(from, c, m, m === 'avg' ? 2 : 1);
  const value = (p: PlayerTotals, c: Cat, m: 'total' | 'avg') => (c === 'ovr' ? `${ratings.get(p.player.id)?.ovr}` : m === 'avg' ? p.avg[c].toFixed(1) : `${p[c]}`);
  const list = useMemo(() => (cat ? rank(cat, mode) : []), [cat, mode, totals, ratings]); // eslint-disable-line react-hooks/exhaustive-deps
  const search = params.toString();
  const next = currentUpcoming(tt)[0];
  const title = (c: Cat) => (c === 'ovr' ? 'Note OVR' : STAT_LABEL[c].long);
  const unit = (c: Cat) => (c === 'ovr' ? 'OVR' : STAT_LABEL[c].short);
  const prev = edition - 1;
  const prevTotals = editions.includes(prev) ? totalsByEdition(prev) : [];
  const state = { playersSearch: search, from: '/classements' };
  const profile = (p: PlayerTotals, ed = edition) => `/joueur/${p.player.id}?edition=${ed}`;

  return (
    <div className="relative overflow-x-clip">
      {/* la scène : des faisceaux de projecteurs derrière le titre */}
      <div aria-hidden className="rk-rays pointer-events-none absolute inset-x-0 top-0 h-[70vh]" />
      <div className="relative mx-auto max-w-6xl px-4 pb-10 pt-24 md:px-8 md:pt-32">
        <div className="eyebrow mb-3">
          {editionLabel(edition)} · {edition < EVENT.currentEdition ? 'Archives' : 'Stats officielles'}
        </div>
        <h1 className="font-display text-[clamp(3rem,15vw,4.5rem)] leading-[0.95] md:text-9xl">
          Les <span className="text-fire">classements</span>
        </h1>
        <PlayersTabs active="classements" edition={edition} />

        <div role="group" aria-label="Édition du tournoi" className="mt-6 flex flex-wrap gap-2">
          {editions.map((e) => (
            <Pill key={e} active={e === edition} onClick={() => changeParam('edition', e === EVENT.currentEdition ? '' : String(e))}>
              {editionLabel(e)}
              {e < EVENT.currentEdition ? ' · Archives' : ''}
            </Pill>
          ))}
        </div>
        {tt.statsUnavailable && (
          <p role="status" className="mt-4 text-sm text-amber">
            Statistiques momentanément indisponibles.{' '}
            <button onClick={refresh} className="underline">
              Réessayer
            </button>
          </p>
        )}

        {!totals.length ? (
          /* pas encore de statistiques : on le dit, et on montre les couronnes à reprendre (archives) */
          <Empty
            edition={edition}
            next={edition === EVENT.currentEdition ? next?.start ?? null : null}
            onPrev={prevTotals.length ? () => changeParam('edition', String(prev)) : undefined}
            prevLabel={editionLabel(prev)}
          >
            {prevTotals.length > 0 && (
              <div className="mt-12">
                <div className="eyebrow mb-2">Tenants du titre · {editionLabel(prev)}</div>
                <h2 className="font-display text-4xl leading-none md:text-6xl">
                  Leurs couronnes sont <span className="text-fire">à prendre</span>
                </h2>
                <p className="mt-3 max-w-xl text-sm text-chalk/60">Les meilleurs de l’{editionLabel(prev)}. Au premier panier de l’{editionLabel(edition)}, la course repart de zéro.</p>
                <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
                  {(['pts', 'reb', 'ast', 'stl', 'blk', 'fg3m'] as StatKey[]).map((c, i) => {
                    const king = leaders(prevTotals, c, 'total', 1)[0];
                    if (!king) return null;
                    return (
                      <motion.div key={c} initial={{ opacity: 0, y: 22 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-30px' }} transition={{ delay: (i % 3) * 0.08, duration: 0.7, ease: EASE }}>
                        <Link to={profile(king, prev)} state={state} className="rk-card group relative flex h-full flex-col overflow-hidden rounded-[1.4rem] p-3 md:p-5">
                          {/* le record à battre, en filigrane */}
                          <span aria-hidden className="rk-ghost pointer-events-none absolute -right-1 -top-3 font-display text-[6.5rem] leading-none md:-top-5 md:text-[9rem]">
                            {king[c]}
                          </span>
                          <span className="relative flex items-center gap-1.5 font-display text-lg leading-none md:text-2xl">
                            <Crown size={15} className="shrink-0 text-amber" /> {STAT_LABEL[c].long}
                          </span>
                          <span className="relative mb-4 mt-4 flex flex-col items-center gap-2 text-center md:mb-0 md:flex-row md:items-center md:gap-4 md:text-left">
                            <span className="grayscale-[0.7] transition duration-500 group-hover:grayscale-0">
                              <Portrait p={king} size={56} />
                            </span>
                            <span className="min-w-0">
                              <span className="block font-cond text-[10px] font-bold uppercase tracking-widest text-chalk/45">Tenant du titre</span>
                              <span className="line-clamp-2 font-cond text-sm font-extrabold uppercase leading-tight md:text-base">{king.player.name}</span>
                              <span className="mt-0.5 flex items-baseline justify-center gap-1 md:justify-start">
                                <span className="stat-num text-3xl text-chalk/85 md:text-4xl">{king[c]}</span>
                                <span className="font-cond text-[10px] font-bold uppercase tracking-widest text-chalk/40">{STAT_LABEL[c].short}</span>
                              </span>
                            </span>
                          </span>
                          <span className="rk-open relative mt-auto flex items-center justify-center gap-2 rounded-lg px-3 py-2 md:mt-4 md:justify-between">
                            <span className="hidden font-cond text-[10px] font-bold uppercase tracking-widest text-chalk/55 md:inline">{editionLabel(edition)}</span>
                            <span className="flex items-center gap-1.5 whitespace-nowrap font-display text-base leading-none text-amber md:text-lg">
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber" /> À prendre
                            </span>
                          </span>
                        </Link>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            )}
          </Empty>
        ) : !cat ? (
          <>
            {/* le roi des marqueurs, sur la grande scène (son total en filigrane) */}
            <King list={rank('pts', 'total')} edition={edition} state={state} onAll={() => changeParam('stat', 'pts')} />
            {/* une couronne par statistique */}
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(['reb', 'ast', 'ovr', 'stl', 'blk', 'fg3m'] as Cat[])
                .filter((c) => c !== 'ovr' || on('noteOvr'))
                .map((c, i) => {
                  const top = rank(c, 'total').slice(0, 5);
                  if (!top.length) return null;
                  const max = num(value(top[0], c, 'total')) || 1;
                  return (
                    <motion.section
                      key={c}
                      initial={{ opacity: 0, y: 24 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, margin: '-40px' }}
                      transition={{ delay: (i % 3) * 0.07, duration: 0.7, ease: EASE }}
                      className="rk-card relative overflow-hidden rounded-[1.4rem]"
                    >
                      <span aria-hidden className="rk-ghost pointer-events-none absolute -right-2 -top-6 font-display text-[8.5rem] leading-none">
                        {value(top[0], c, 'total')}
                      </span>
                      <button onClick={() => changeParam('stat', c)} className="relative flex w-full items-center justify-between gap-3 px-5 pb-1 pt-4 text-left">
                        <span className="flex items-center gap-2 font-display text-2xl leading-none">
                          <Crown size={17} className="text-amber" /> {title(c)}
                        </span>
                        <span className="flex items-center gap-1 font-cond text-[11px] font-bold uppercase tracking-widest text-amber">
                          Tout <ArrowRight size={13} />
                        </span>
                      </button>
                      <Link to={profile(top[0])} state={state} className="relative flex items-center gap-4 px-5 py-3 transition-colors hover:bg-white/[0.03]">
                        <Portrait p={top[0]} size={60} glow />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-cond text-lg font-extrabold uppercase leading-tight">{top[0].player.name}</span>
                          <span className="flex items-center gap-1.5 truncate text-xs text-muted">
                            <TeamLogo team={top[0].team} size={14} /> {top[0].team?.name}
                          </span>
                        </span>
                        <span className="text-right">
                          <Value v={value(top[0], c, 'total')} className="stat-num block text-5xl text-fire" />
                          <span className="font-cond text-[10px] font-bold uppercase tracking-widest text-chalk/40">{unit(c)}</span>
                        </span>
                      </Link>
                      <ol className="relative border-t border-white/5 px-2 py-1.5">
                        {top.slice(1).map((p, k) => (
                          <li key={p.player.id}>
                            <Link to={profile(p)} state={state} className="relative flex items-center gap-3 overflow-hidden rounded-lg px-3 py-1.5 transition-colors hover:bg-white/5">
                              <Bar pct={((num(value(p, c, 'total')) ?? 0) / max) * 100} delay={0.15 + k * 0.06} />
                              <span className="relative w-4 text-center font-display text-sm text-chalk/35">{k + 2}</span>
                              <Avatar src={p.player.avatar} name={p.player.name} size={26} color={p.team?.color} className="relative" />
                              <span className="relative min-w-0 flex-1 truncate text-sm font-semibold">{p.player.name}</span>
                              <span className="stat-num relative text-lg text-chalk/80">{value(p, c, 'total')}</span>
                            </Link>
                          </li>
                        ))}
                      </ol>
                    </motion.section>
                  );
                })}
            </div>
          </>
        ) : (
          /* une statistique : podium + classement complet */
          <>
            <div className="mt-6 flex flex-col gap-3">
              <button onClick={() => changeParam('stat', '')} className="inline-flex w-fit items-center gap-2 font-cond text-xs font-bold uppercase tracking-widest text-chalk/55 hover:text-chalk">
                <ArrowLeft size={14} /> Tous les leaders
              </button>
              <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1">
                {((on('noteOvr') ? ['ovr', ...CATS] : CATS) as Cat[]).map((k) => (
                  <Pill key={k} active={cat === k} onClick={() => changeParam('stat', k)}>
                    {title(k)}
                  </Pill>
                ))}
              </div>
              {cat !== 'ovr' && (
                <div className="flex w-fit rounded-full bg-white/5 p-1 ring-1 ring-white/10">
                  {(['total', 'avg'] as const).map((m) => (
                    <button key={m} onClick={() => setMode(m)} className={`rounded-full px-4 py-1.5 font-cond text-xs font-bold uppercase tracking-widest ${mode === m ? 'bg-amber text-ink' : 'text-chalk/60'}`}>
                      {m === 'total' ? 'Total' : 'Par match'}
                    </button>
                  ))}
                </div>
              )}
              {(cat === 'ovr' || mode === 'avg') && (
                <p className="max-w-2xl text-xs leading-relaxed text-chalk/55">
                  {cat === 'ovr'
                    ? 'La note tient compte de tout le tournoi : chaque match est ramené à la même durée et pèse plus quand il est plus dur (finale de poule, demi-finale, finale), un seul gros match compte moins que la régularité sur plusieurs matchs.'
                    : 'Minimum 2 matchs. Le chiffre affiché est la vraie moyenne ; l’ordre, lui, ramène chaque match à la même durée, donne plus de poids aux tours les plus durs et récompense la régularité sur plusieurs matchs.'}
                </p>
              )}
            </div>
            <Ranking
              list={list}
              value={(p) => value(p, cat, mode)}
              unit={mode === 'avg' && cat !== 'ovr' ? `${unit(cat)} / match` : unit(cat)}
              edition={edition}
              search={search}
              ovr={(id) => (cat !== 'ovr' && on('noteOvr') ? ratings.get(id)?.ovr : undefined)}
              k={`${cat}-${mode}`}
            />
            {!list.length && !tt.statsUnavailable && <p className="py-10 text-center text-muted">Aucun classement disponible pour ce critère.</p>}
          </>
        )}
      </div>
    </div>
  );
}

/** la barre d'un classement : la part de la valeur du n°1, qui se remplit à l'arrivée */
function Bar({ pct, delay = 0 }: { pct: number; delay?: number }) {
  return (
    <motion.span
      aria-hidden
      className="absolute inset-y-0.5 left-0 rounded-lg bg-gradient-to-r from-amber/[0.13] via-ember/[0.08] to-transparent"
      initial={{ width: 0 }}
      whileInView={{ width: `${Math.max(4, Math.min(100, pct))}%` }}
      viewport={{ once: true }}
      transition={{ delay, duration: 1.1, ease: EASE }}
    />
  );
}

/** la grande scène : le meilleur marqueur de l'édition */
function King({ list, edition, state, onAll }: { list: PlayerTotals[]; edition: number; state: object; onAll: () => void }) {
  const king = list[0];
  if (!king) return null;
  const color = king.team?.color || '#f7a823';
  const record = king.best ? king.best.line.pts : null;
  return (
    <motion.section
      initial={{ opacity: 0, y: 30, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.9, ease: EASE }}
      className="rk-stage relative mt-8 overflow-hidden rounded-[2rem] ring-1 ring-white/10"
      style={{ ['--team' as string]: color }}
    >
      <div aria-hidden className="rk-beam pointer-events-none absolute left-[8%] top-0 h-full w-[44%] md:left-[2%] md:w-[30%]" />
      <div aria-hidden className="grain pointer-events-none absolute inset-0" />
      <span aria-hidden className="rk-ghost-hot pointer-events-none absolute -bottom-10 right-[-2%] font-display text-[15rem] leading-none md:-bottom-16 md:text-[26rem]">
        {king.pts}
      </span>
      <div className="relative grid items-center gap-6 p-6 md:grid-cols-[auto_1fr_auto] md:gap-10 md:p-10">
        <Link to={`/joueur/${king.player.id}?edition=${edition}`} state={state} className="group relative mx-auto block w-fit md:mx-0">
          <motion.span initial={{ y: -18, opacity: 0, rotate: -12 }} animate={{ y: 0, opacity: 1, rotate: -8 }} transition={{ delay: 0.5, duration: 0.8, ease: EASE }} className="absolute -top-7 left-1/2 z-10 -translate-x-1/2 text-amber drop-shadow-[0_6px_18px_rgba(255,122,31,0.6)]">
            <Crown size={40} strokeWidth={2.2} className="fill-amber/30" />
          </motion.span>
          <span className="block transition-transform duration-500 group-hover:scale-[1.03]">
            <Portrait p={king} size={176} glow />
          </span>
        </Link>
        <div className="min-w-0 text-center md:text-left">
          <div className="eyebrow">Meilleur marqueur · {editionLabel(edition)}</div>
          <Link to={`/joueur/${king.player.id}?edition=${edition}`} state={state} className="mt-2 block font-display text-5xl leading-[0.9] hover:text-amber-hot md:text-7xl">
            {king.player.name}
          </Link>
          <div className="mt-3 flex items-center justify-center gap-2 text-sm text-chalk/70 md:justify-start">
            <TeamLogo team={king.team} size={20} /> {king.team?.name}
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-2 md:justify-start">
            <Chip>{king.gp} match{king.gp > 1 ? 's' : ''}</Chip>
            <Chip>{king.avg.pts.toFixed(1)} pts / match</Chip>
            {record !== null && <Chip>Record : {record} pts</Chip>}
          </div>
        </div>
        <div className="text-center md:text-right">
          <Value v={`${king.pts}`} className="stat-num block text-[7rem] leading-none text-fire md:text-[9rem]" />
          <div className="font-cond text-sm font-extrabold uppercase tracking-[0.3em] text-chalk/55">points</div>
        </div>
      </div>
      {list.length > 1 && (
        <div className="relative flex flex-wrap items-center gap-2 border-t border-white/10 bg-black/20 px-6 py-3 md:px-10">
          <span className="mr-1 font-cond text-[11px] font-bold uppercase tracking-widest text-chalk/45">Derrière lui</span>
          {list.slice(1, 5).map((p, i) => (
            <Link key={p.player.id} to={`/joueur/${p.player.id}?edition=${edition}`} state={state} className="flex items-center gap-2 rounded-full bg-white/5 py-1 pl-1 pr-3 ring-1 ring-white/10 transition hover:bg-white/10">
              <Avatar src={p.player.avatar} name={p.player.name} size={24} color={p.team?.color} />
              <span className="font-cond text-xs font-bold uppercase">
                {i + 2}. {p.player.name.split(' ')[0]}
              </span>
              <span className="stat-num text-sm text-amber">{p.pts}</span>
              <span className="font-cond text-[10px] font-bold text-chalk/40">−{king.pts - p.pts}</span>
            </Link>
          ))}
          <button onClick={onAll} className="ml-auto flex items-center gap-1 font-cond text-xs font-bold uppercase tracking-widest text-amber">
            Classement complet <ArrowRight size={13} />
          </button>
        </div>
      )}
    </motion.section>
  );
}

const Chip = ({ children }: { children: ReactNode }) => <span className="rounded-full bg-white/[0.06] px-3 py-1 font-cond text-xs font-bold uppercase tracking-wider text-chalk/75 ring-1 ring-white/10">{children}</span>;

function Empty({ edition, next, onPrev, prevLabel, children }: { edition: number; next: string | null; onPrev?: () => void; prevLabel: string; children?: ReactNode }) {
  const cd = useCountdown(next);
  return (
    <>
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE }} className="rk-stage relative mt-8 overflow-hidden rounded-[2rem] ring-1 ring-white/10">
        <div aria-hidden className="rk-beam pointer-events-none absolute right-[4%] top-0 h-full w-[44%] md:right-[6%] md:w-[34%]" />
        <div aria-hidden className="grain pointer-events-none absolute inset-0" />
        <div className="relative grid items-center gap-6 p-6 md:grid-cols-[1fr_auto] md:gap-10 md:p-10">
          {/* le trône vide : la couronne attend son roi */}
          <div aria-hidden className="relative mx-auto grid h-40 w-40 place-items-center md:order-2 md:h-64 md:w-64">
            <span className="rk-throne-rays absolute inset-0 rounded-full" />
            <span className="rk-throne-glow absolute inset-[14%] rounded-full" />
            <Crown className="rk-throne-crown relative h-[46%] w-[46%] text-amber" strokeWidth={1.5} fill="rgba(247,168,35,0.28)" />
            <span className="absolute bottom-[16%] font-cond text-[10px] font-extrabold uppercase tracking-[0.35em] text-amber/80">Libre</span>
          </div>
          <div className="md:order-1">
            <div className="eyebrow">{editionLabel(edition)} · les trônes sont vides</div>
            <h2 className="mt-3 font-display text-[2.6rem] leading-[0.92] md:text-7xl">
              Les classements s’ouvrent <span className="text-fire">au premier match</span>
            </h2>
            <p className="mt-4 max-w-xl text-chalk/70">
              Points, rebonds, passes… chaque action saisie à la table de marque met les classements à jour en direct.
              {edition === EVENT.currentEdition && next ? ` Premier rendez-vous : ${fmtDay(next)} à ${fmtTime(next)}.` : ''}
            </p>
            {cd && (
              <div className="mt-6 flex gap-2 md:gap-3" role="timer" aria-label="Avant le premier match">
                {(
                  [
                    ['jours', cd.d],
                    ['heures', cd.h],
                    ['min', cd.m],
                    ['sec', cd.s],
                  ] as const
                ).map(([u, v]) => (
                  <div key={u} className="flex flex-col items-center gap-1.5">
                    <div className="rk-flip grid h-16 w-[3.6rem] place-items-center overflow-hidden rounded-xl md:h-20 md:w-[4.6rem]">
                      <span className="stat-num text-4xl tabular-nums md:text-5xl">{String(v).padStart(2, '0')}</span>
                    </div>
                    <span className="font-cond text-[10px] font-bold uppercase tracking-widest text-chalk/45">{u}</span>
                  </div>
                ))}
              </div>
            )}
            {onPrev && (
              <button onClick={onPrev} className="btn btn-ghost mt-6 max-w-full whitespace-normal text-left">
                Les classements de l’{prevLabel} <ArrowRight size={16} className="shrink-0" />
              </button>
            )}
          </div>
        </div>
      </motion.div>
      {children}
    </>
  );
}

function Ranking({ list, value, unit, edition, search, ovr, k }: { list: PlayerTotals[]; value: (p: PlayerTotals) => string; unit: string; edition: number; search: string; ovr: (id: number) => number | undefined; k: string }) {
  const podium = list.length >= 3 ? list.slice(0, 3) : [];
  const rest = list.slice(podium.length);
  const state = { playersSearch: search, from: '/classements' };
  const max = num(list[0] ? value(list[0]) : '1') || 1;
  return (
    <>
      {podium.length === 3 && (
        <div className="rk-podium relative mt-10 overflow-hidden rounded-[2rem] px-2 pt-10 md:px-8 md:pt-14">
          <div className="relative grid grid-cols-3 items-end gap-2 md:gap-6">
            {[podium[1], podium[0], podium[2]].map((p) => {
              const r = podium.indexOf(p);
              const h = r === 0 ? 'h-44 md:h-60' : r === 1 ? 'h-32 md:h-44' : 'h-24 md:h-32';
              return (
                <motion.div key={`${k}-${p.player.id}`} initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: [0.35, 0.15, 0.5][r], ease: EASE, duration: 0.9 }} className="relative">
                  {/* le projecteur de chaque marche */}
                  <div aria-hidden className={`rk-beam pointer-events-none absolute -top-40 left-1/2 h-[140%] w-[150%] -translate-x-1/2 ${r === 0 ? 'opacity-100' : 'opacity-50'}`} />
                  <Link to={`/joueur/${p.player.id}?edition=${edition}`} state={state} className="group relative flex flex-col items-center text-center">
                    {r === 0 && (
                      <motion.span initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.9, duration: 0.7, ease: EASE }} className="mb-1 text-amber drop-shadow-[0_6px_18px_rgba(255,122,31,0.6)]">
                        <Crown size={30} className="fill-amber/30" />
                      </motion.span>
                    )}
                    <span className="transition-transform duration-500 group-hover:scale-105">
                      <Portrait p={p} size={r === 0 ? 112 : 78} medal={r} glow={r === 0} />
                    </span>
                    <div className="mt-3 line-clamp-2 font-cond text-sm font-extrabold uppercase leading-tight md:text-lg">{p.player.name}</div>
                    <div className="flex items-center gap-1 truncate text-[11px] text-muted">
                      <TeamLogo team={p.team} size={12} /> {p.team?.name}
                    </div>
                    <div
                      className={`rk-step relative mt-3 flex w-full flex-col items-center justify-start overflow-hidden rounded-t-2xl pt-4 ${h} ${r === 0 ? 'rk-shine' : ''}`}
                      style={{ ['--medal' as string]: MEDAL[r] }}
                    >
                      <Value v={value(p)} className={`stat-num text-5xl md:text-7xl ${r === 0 ? 'text-fire' : ''}`} />
                      <div className="font-cond text-[10px] font-bold uppercase tracking-widest text-chalk/45">{unit}</div>
                      <div className="mt-auto pb-2 font-display text-4xl text-white/10 md:text-6xl">{r + 1}</div>
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
      <div className="mt-6 flex flex-col gap-1.5">
        <AnimatePresence mode="popLayout">
          {rest.map((p, i) => (
            <motion.div key={`${p.player.id}`} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ delay: Math.min(i, 15) * 0.02 }}>
              <Link to={`/joueur/${p.player.id}?edition=${edition}`} state={state} className="relative flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 transition-colors hover:bg-white/5">
                <Bar key={k} pct={((num(value(p)) ?? 0) / max) * 100} delay={Math.min(i, 12) * 0.03} />
                <span className="relative w-8 text-center font-display text-lg text-chalk/30">{i + podium.length + 1}</span>
                <Avatar src={p.player.avatar} name={p.player.name} size={40} color={p.team?.color} className="relative" />
                <div className="relative min-w-0 flex-1">
                  <div className="truncate font-cond text-base font-extrabold uppercase">{p.player.name}</div>
                  <div className="flex items-center gap-1.5 truncate text-xs text-muted">
                    <TeamLogo team={p.team} size={14} /> {p.team?.name} · {p.gp} m.
                  </div>
                </div>
                {ovr(p.player.id) !== undefined && <span className="relative hidden rounded-md bg-white/5 px-2 py-0.5 font-display text-sm text-chalk/60 sm:inline">{ovr(p.player.id)}</span>}
                <span className="stat-num relative w-16 text-right text-2xl">{value(p)}</span>
              </Link>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}
