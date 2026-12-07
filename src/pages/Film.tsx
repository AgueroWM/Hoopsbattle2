import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BarChart3, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Share2, X } from 'lucide-react';
import { useMatchPlays, useTournament } from '../data/store';
import type { Match, Team } from '../data/types';
import { filmOf, SLIDE_MS, type Perf, type Slide } from '../lib/film';
import { edition } from '../lib/edition';
import { fmtDay, periodLabel, splitName } from '../lib/format';
import { EVENT } from '../config/event';
import { matchResultCard } from '../lib/cards';
import { Avatar, CountUp, TeamLogo } from '../components/ui';
import ShareSheet from '../components/ShareSheet';

/* ------------------------------------------------------------------
   /match/:id/film — « Le Film du match »
   Une story verticale générée à partir de la feuille de match.
   Toucher à droite : plan suivant · à gauche : précédent · maintenir : pause.
   Tout est en em : 1em = 1 % de la largeur de l'écran du film.
------------------------------------------------------------------- */

const EASE = [0.16, 1, 0.3, 1] as const;

/** Couleur d'équipe lisible sur fond sombre */
function readable(hex?: string | null) {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return '#f4f1ea';
  const n = parseInt(hex.slice(1), 16);
  const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l < 0.45 ? `color-mix(in srgb, ${hex} 45%, white)` : hex;
}

export default function Film() {
  const { id } = useParams();
  const { t } = useTournament();
  const nav = useNavigate();
  useMatchPlays(Number(id));
  const film = useMemo(() => (t ? filmOf(t, Number(id)) : null), [t, id]);
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [run, setRun] = useState(0);
  const [share, setShare] = useState(false);
  const [hint, setHint] = useState(true);
  const prog = useRef(0);
  const bar = useRef<HTMLDivElement>(null);
  const held = useRef(false);
  held.current = paused || share;
  const n = film?.slides.length ?? 0;
  const go = useCallback((d: number) => setIdx((i) => Math.max(0, Math.min(n - 1, i + d))), [n]);

  // avance automatique (la barre est mise à jour directement, sans re-rendre les plans)
  useEffect(() => {
    if (!film) return;
    prog.current = 0;
    const dur = SLIDE_MS[film.slides[idx].kind];
    if (!dur) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      if (!held.current && !document.hidden) prog.current += dt / dur;
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, prog.current)})`;
      if (prog.current >= 1) return go(1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [film, idx, run, go]);

  useEffect(() => {
    const tm = window.setTimeout(() => setHint(false), 3500);
    return () => clearTimeout(tm);
  }, []);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (share) return;
      if (e.key === 'ArrowRight' || e.key === ' ') (e.preventDefault(), go(1));
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Escape') nav(`/match/${id}`);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [go, nav, id, share]);

  // précharge toutes les images du film
  useEffect(() => {
    if (!film) return;
    const srcs = new Set<string>();
    [film.a.logo, film.b.logo].forEach((s) => s && srcs.add(s));
    film.slides.forEach((s) => {
      if (s.kind === 'duel') [s.a, s.b].forEach((p) => p.player.avatar && srcs.add(p.player.avatar));
      if (s.kind === 'mvp') [s.backdrop, s.perf.player.avatar].forEach((x) => x && srcs.add(x));
    });
    srcs.forEach((src) => (new Image().src = src));
  }, [film]);

  // toucher / maintenir
  const down = useRef<{ t: number; timer: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-no-tap]')) return;
    down.current = { t: performance.now(), timer: window.setTimeout(() => setPaused(true), 230) };
  };
  const onUp = (e: React.PointerEvent) => {
    const d = down.current;
    down.current = null;
    if (!d) return;
    clearTimeout(d.timer);
    setHint(false);
    if (performance.now() - d.t > 230) return setPaused(false);
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    go(e.clientX - r.left < r.width * 0.3 ? -1 : 1);
  };
  const onCancel = () => {
    if (down.current) clearTimeout(down.current.timer);
    down.current = null;
    setPaused(false);
  };

  if (!t) return <Shell>Chargement…</Shell>;
  if (!film)
    return (
      <Shell>
        <div className="font-display text-4xl">Pas encore de film</div>
        <p className="mt-2 max-w-sm text-sm text-chalk/60">Le film d’un match se crée automatiquement dès qu’il est terminé, à partir de sa feuille de match.</p>
        <Link to={id ? `/match/${id}` : '/matchs'} className="btn btn-ghost mt-6">
          Retour au match
        </Link>
      </Shell>
    );

  const { match: m, a, b, slides, final } = film;
  const ed = edition(t, m.editionId);
  const s = slides[idx];
  const shareCfg = matchResultCard(t, m.id);
  const replay = () => {
    setRun((r) => r + 1);
    setIdx(0);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-hidden bg-ink text-chalk">
      {a.logo && <img src={a.logo} alt="" className="absolute inset-0 hidden h-full w-full scale-110 object-cover opacity-30 blur-3xl sm:block" />}
      <div className="absolute inset-0 hidden bg-ink/50 sm:block" />

      <button data-no-tap onClick={() => go(-1)} disabled={idx === 0} className="relative mr-6 hidden h-12 w-12 place-items-center rounded-full bg-white/10 text-chalk ring-1 ring-white/15 transition hover:bg-white/20 disabled:opacity-30 sm:grid" aria-label="Plan précédent">
        <ChevronLeft size={22} />
      </button>

      <div
        className="@container relative h-dvh w-screen touch-manipulation select-none overflow-hidden bg-ink sm:aspect-[9/16] sm:h-[min(92vh,960px)] sm:w-auto sm:rounded-[2rem] sm:shadow-[0_40px_120px_-30px_black] sm:ring-1 sm:ring-white/10"
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        onPointerLeave={onCancel}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="absolute inset-0" style={{ fontSize: '1cqw' }}>
          <AnimatePresence initial={false}>
            <motion.div key={`${run}-${idx}`} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>
              <SlideView s={s} a={a} b={b} m={m} final={final} edLabel={ed.label} onShare={() => setShare(true)} onReplay={replay} />
            </motion.div>
          </AnimatePresence>

          {/* barres de progression + en-tête */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/70 via-black/25 to-transparent px-[3.5em] pb-[10em] pt-[3.5em]">
            <div className="flex gap-[1em]">
              {slides.map((x, i) => (
                <div key={`${run}-${i}`} className="h-[0.7em] flex-1 overflow-hidden rounded-full bg-white/25">
                  <div ref={i === idx ? bar : undefined} className="h-full origin-left rounded-full bg-white" style={{ transform: `scaleX(${i < idx || (i === idx && !SLIDE_MS[x.kind]) ? 1 : 0})` }} />
                </div>
              ))}
            </div>
            <div className="mt-[3em] flex items-center gap-[2.5em]">
              <img src="/brand/logo-badge.webp" alt="" className="h-[9em] w-[9em] rounded-full bg-white object-contain" />
              <div className="min-w-0 flex-1 leading-none">
                <div className="font-display text-[4.6em]">
                  HOOPS <span className="text-crimson">BATTLE</span>
                </div>
                <div className="mt-[0.4em] truncate font-cond text-[3.3em] font-bold uppercase tracking-wider text-chalk/65">
                  {a.short} {m.scoreA}–{m.scoreB} {b.short} · {ed.label}
                </div>
              </div>
              <button data-no-tap onClick={() => setPaused((p) => !p)} className="pointer-events-auto grid h-[10em] w-[10em] place-items-center rounded-full text-chalk/85 hover:bg-white/10" aria-label={paused ? 'Lecture' : 'Pause'}>
                {paused ? <Play className="h-[5em] w-[5em]" /> : <Pause className="h-[5em] w-[5em]" />}
              </button>
              <Link data-no-tap to={`/match/${m.id}`} className="pointer-events-auto grid h-[10em] w-[10em] place-items-center rounded-full text-chalk/85 hover:bg-white/10" aria-label="Fermer le film">
                <X className="h-[5.5em] w-[5.5em]" />
              </Link>
            </div>
          </div>

          <AnimatePresence>
            {hint && idx === 0 && (
              <motion.div className="pointer-events-none absolute inset-x-0 bottom-[2.5em] z-20 text-center font-cond text-[2.9em] font-bold uppercase tracking-[0.18em] text-chalk/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ delay: 0.8 }}>
                Touche pour avancer · maintiens pour mettre en pause
              </motion.div>
            )}
            {paused && (
              <motion.div className="pointer-events-none absolute left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/60 px-[5em] py-[2em] font-cond text-[3.6em] font-extrabold uppercase tracking-[0.3em] backdrop-blur" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
                Pause
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <button data-no-tap onClick={() => go(1)} disabled={idx === n - 1} className="relative ml-6 hidden h-12 w-12 place-items-center rounded-full bg-white/10 text-chalk ring-1 ring-white/15 transition hover:bg-white/20 disabled:opacity-30 sm:grid" aria-label="Plan suivant">
        <ChevronRight size={22} />
      </button>

      <ShareSheet open={share} onClose={() => setShare(false)} title="Partager le résultat" filename={`hoops-match-${m.id}`} render={shareCfg.render} text={shareCfg.text} url={shareCfg.url} />
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-ink px-6 text-center text-chalk">{children}</div>;
}

/* ============================== LES PLANS ============================== */

interface Ctx {
  s: Slide;
  a: Team;
  b: Team;
  m: Match;
  final: boolean;
  edLabel: string;
  onShare: () => void;
  onReplay: () => void;
}

function SlideView(c: Ctx) {
  const s = c.s;
  switch (s.kind) {
    case 'cover':
      return <Cover {...c} title={s.title} />;
    case 'score':
      return <ScoreSlide {...c} margin={s.margin} context={s.context} />;
    case 'duel':
      return <DuelSlide pa={s.a} pb={s.b} />;
    case 'mvp':
      return <MvpSlide s={s} />;
    case 'number':
      return <NumberSlide s={s} />;
    case 'road':
      return <RoadSlide s={s} a={c.a} b={c.b} />;
    case 'run':
      return <RunSlide s={s} periods={c.m.regulationPeriods} />;
    case 'champion':
      return <ChampionSlide team={s.team} edLabel={c.edLabel} />;
    case 'outro':
      return <Outro {...c} />;
  }
}

function Eyebrow({ children, delay = 0.15, className = '' }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={`font-cond text-[3.6em] font-extrabold uppercase tracking-[0.35em] text-amber ${className}`} initial={{ opacity: 0, y: '0.6em' }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.6, ease: EASE }}>
      {children}
    </motion.div>
  );
}

/** Titre qui « claque » lettre par lettre (les mots restent entiers au retour à la ligne). */
function Slam({ text, className = '', delay = 0.2 }: { text: string; className?: string; delay?: number }) {
  let k = 0;
  return (
    <div className={className} aria-label={text}>
      {text.split(' ').map((w, wi) => (
        <span key={wi} className="inline-block whitespace-nowrap" aria-hidden>
          {[...w].map((ch) => {
            const i = k++;
            return (
              <motion.span key={i} className="inline-block" initial={{ opacity: 0, y: '0.3em', scale: 1.35, filter: 'blur(0.06em)' }} animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0em)' }} transition={{ delay: delay + i * 0.028, duration: 0.45, ease: EASE }}>
                {ch}
              </motion.span>
            );
          })}
          {wi < text.split(' ').length - 1 && ' '}
        </span>
      ))}
    </div>
  );
}

/** Photo plein cadre (léger travelling) ou dégradé couleur d'équipe. */
function Backdrop({ src, color, dim = 0.55, blur = false }: { src?: string | null; color: string; dim?: number; blur?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: `radial-gradient(ellipse at 50% 30%, ${color}77, #05070f 72%)` }}>
      {src && (
        <motion.img
          src={src}
          alt=""
          className={`absolute inset-0 h-full w-full object-cover ${blur ? 'blur-2xl' : ''}`}
          initial={{ scale: reduce ? 1.06 : 1.2 }}
          animate={{ scale: 1.06 }}
          transition={{ duration: 7.5, ease: 'linear' }}
        />
      )}
      <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, rgba(5,7,15,${dim * 0.7}) 0%, rgba(5,7,15,${dim}) 45%, rgba(5,7,15,0.97) 100%)` }} />
    </div>
  );
}

/* ---------- 1. l'affiche ---------- */
function Cover({ a, b, m, final, edLabel, title }: Ctx & { title: string }) {
  const reduce = useReducedMotion();
  // chaque moitié cadre SA photo (visages visibles) et prend la couleur de son équipe
  const half = (team: Team, top: boolean) => (
    <motion.div
      className="absolute inset-0 overflow-hidden"
      style={{ clipPath: top ? 'polygon(0 0, 100% 0, 100% 44%, 0 56%)' : 'polygon(0 58%, 100% 46%, 100% 100%, 0 100%)' }}
      initial={{ x: top ? '-15%' : '15%', opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      transition={{ duration: 1, ease: EASE, delay: top ? 0 : 0.15 }}
    >
      <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% ${top ? 25 : 75}%, ${team.color}aa, #05070f 75%)` }} />
      {team.logo && (
        <motion.img
          src={team.logo}
          alt=""
          className={`absolute inset-x-0 ${top ? 'top-0' : 'bottom-0'} h-[62%] w-full object-cover object-top grayscale contrast-125`}
          initial={{ scale: reduce ? 1.04 : 1.16 }}
          animate={{ scale: 1.04 }}
          transition={{ duration: 7.5, ease: 'linear' }}
        />
      )}
      <div className="absolute inset-0 opacity-80 mix-blend-color" style={{ background: team.color }} />
      <div className="absolute inset-0" style={{ background: top ? 'linear-gradient(180deg, rgba(5,7,15,0.55), rgba(5,7,15,0.1) 30%, rgba(5,7,15,0.7) 56%)' : 'linear-gradient(0deg, rgba(5,7,15,0.97) 8%, rgba(5,7,15,0.35) 40%, rgba(5,7,15,0.7) 58%)' }} />
    </motion.div>
  );
  return (
    <div className="absolute inset-0 bg-ink">
      {half(a, true)}
      {half(b, false)}
      {/* la couture */}
      <motion.div className="absolute left-[-10%] right-[-10%] top-[51%] h-[0.5em] origin-center bg-gradient-to-r from-transparent via-amber to-transparent" style={{ rotate: '-6.5deg' }} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.7, duration: 0.8, ease: EASE }} />
      <motion.div className="absolute left-1/2 top-[51%] grid h-[17em] w-[17em] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ink font-display text-[1em] ring-[0.6em] ring-amber" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1, type: 'spring', damping: 11, stiffness: 180 }}>
        <span className="text-[7em] text-amber">VS</span>
      </motion.div>

      <div className="absolute inset-x-0 top-[20%] flex items-center gap-[3.5em] px-[7em]">
        <TeamLogo team={a} em={17} className="ring-[0.5em] ring-white/80" />
        <Slam text={a.name} className="min-w-0 flex-1 font-display text-[10em] leading-[0.9]" delay={0.45} />
      </div>
      <div className="absolute inset-x-0 bottom-[27%] flex flex-row-reverse items-center gap-[3.5em] px-[7em] text-right">
        <TeamLogo team={b} em={17} className="ring-[0.5em] ring-white/80" />
        <Slam text={b.name} className="min-w-0 flex-1 font-display text-[10em] leading-[0.9]" delay={0.65} />
      </div>

      <div className="absolute inset-x-0 bottom-[9%] px-[7em]">
        <Eyebrow delay={1.2}>{title}</Eyebrow>
        <motion.div className="mt-[0.6em] font-cond text-[4em] font-bold uppercase tracking-wider text-chalk/80" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4 }}>
          {fmtDay(m.start)} · {final ? 'Finale' : m.round ?? edLabel} · {EVENT.city}
        </motion.div>
      </div>
    </div>
  );
}

/* ---------- 2. le score ---------- */
function ScoreSlide({ a, b, m, final, margin, context }: Ctx & { margin: number; context: string }) {
  const w = m.scoreA > m.scoreB ? a.id : m.scoreB > m.scoreA ? b.id : null;
  return (
    <div className="absolute inset-0 flex flex-col justify-center px-[7em] pt-[10em]" style={{ background: `radial-gradient(ellipse at 0% 28%, ${a.color}55, transparent 58%), radial-gradient(ellipse at 100% 72%, ${b.color}55, transparent 58%), #05070f` }}>
      <Eyebrow>{final ? 'Score final · la finale' : 'Score final'}</Eyebrow>
      {([
        [a, m.scoreA],
        [b, m.scoreB],
      ] as const).map(([team, score], i) => (
        <motion.div key={team.id} className="mt-[4.5em] flex items-center gap-[3.5em]" initial={{ opacity: 0, x: i ? '12em' : '-12em' }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.25, duration: 0.7, ease: EASE }}>
          <TeamLogo team={team} em={15} ring={w === team.id} />
          <div className="min-w-0 flex-1">
            <div className="break-words font-display text-[6.2em] leading-[0.95]">{team.name}</div>
            {w === team.id && (
              <motion.div className="mt-[0.5em] font-cond text-[3.2em] font-extrabold uppercase tracking-[0.2em] text-amber" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2 }}>
                Vainqueur
              </motion.div>
            )}
          </div>
          <motion.div className="stat-num text-[26em] leading-none" animate={{ opacity: w !== null && w !== team.id ? 0.35 : 1 }} transition={{ delay: 1.9, duration: 0.5 }}>
            <CountUp to={score} duration={1.7} />
          </motion.div>
        </motion.div>
      ))}
      <motion.div className="mt-[7em] border-t border-white/15 pt-[4em]" initial={{ opacity: 0, y: '2em' }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.1, duration: 0.6, ease: EASE }}>
        <div className="font-display text-[9em] leading-none text-crimson">{margin === 0 ? 'Égalité' : `${margin} point${margin > 1 ? 's' : ''} d’écart`}</div>
        <div className="mt-[0.8em] font-cond text-[4em] font-bold uppercase leading-tight tracking-wide text-chalk/75">{context}</div>
      </motion.div>
    </div>
  );
}

/* ---------- 3. le duel ---------- */
function PerfRow({ p, delay, right = false }: { p: Perf; delay: number; right?: boolean }) {
  return (
    <motion.div className={`relative flex items-center gap-[4em] ${right ? 'flex-row-reverse text-right' : ''}`} initial={{ opacity: 0, x: right ? '14em' : '-14em' }} animate={{ opacity: 1, x: 0 }} transition={{ delay, duration: 0.7, ease: EASE }}>
      <Avatar src={p.player.avatar} name={p.player.name} em={24} color={p.team?.color} className="ring-[0.5em] ring-white/20" />
      <div className="min-w-0 flex-1">
        <div className="break-words font-display text-[6.6em] leading-[0.95]">{p.player.name}</div>
        <div className="mt-[0.3em] font-cond text-[3.3em] font-bold uppercase tracking-wider" style={{ color: readable(p.team?.color) }}>
          {p.team?.name}
        </div>
        <div className="mt-[0.6em] font-cond text-[3.6em] font-bold text-chalk/75">{p.signature}</div>
      </div>
      <div className="text-center">
        <div className="stat-num text-[21em] leading-none">
          <CountUp to={p.line.pts} duration={1.3} />
        </div>
        <div className="font-cond text-[3.2em] font-extrabold tracking-[0.3em] text-chalk/50">PTS</div>
      </div>
    </motion.div>
  );
}

function DuelSlide({ pa, pb }: { pa: Perf; pb: Perf }) {
  const tie = pa.line.pts === pb.line.pts;
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-[5em] bg-ink px-[7em] pt-[14em]">
      <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, ${pa.team?.color ?? '#123c8c'}44, transparent 42%, transparent 58%, ${pb.team?.color ?? '#e0185a'}44)` }} />
      <div className="relative">
        <Eyebrow>Le duel</Eyebrow>
        <div className="mt-[0.3em] font-display text-[10em] leading-[0.9]">{tie ? `${pa.line.pts} partout` : 'Les deux meilleurs marqueurs'}</div>
        {tie && <div className="mt-[0.6em] font-cond text-[3.8em] font-bold uppercase tracking-wide text-chalk/70">Égalité parfaite entre les meilleurs marqueurs</div>}
      </div>
      <PerfRow p={pa} delay={0.45} />
      <motion.div className="relative flex items-center gap-[3em]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
        <div className="h-px flex-1 bg-white/20" />
        <span className="font-display text-[6em] text-crimson">VS</span>
        <div className="h-px flex-1 bg-white/20" />
      </motion.div>
      <PerfRow p={pb} delay={1} right />
    </div>
  );
}

/* ---------- 4. l'homme du match ---------- */
function MvpSlide({ s }: { s: Extract<Slide, { kind: 'mvp' }> }) {
  const p = s.perf;
  const { first, last } = splitName(p.player.name);
  const extra = (
    [
      ['blk', 'CTR'],
      ['ast', 'PD'],
      ['stl', 'INT'],
      ['fg3m', '3 PTS'],
    ] as const
  )
    .map(([k, label]) => ({ v: p.line[k], label }))
    .sort((x, y) => y.v - x.v)[0];
  const stats = [
    { v: p.line.pts, label: 'PTS' },
    { v: p.line.reb, label: 'REB' },
    extra,
  ];
  return (
    <div className="absolute inset-0">
      <Backdrop src={s.backdrop ?? p.player.avatar} color={p.team?.color ?? '#123c8c'} dim={0.72} blur={!s.backdrop} />
      <div className="absolute inset-x-0 bottom-0 px-[7em] pb-[10em]">
        <Eyebrow>L’homme du match</Eyebrow>
        <motion.div className="mt-[3em] w-max" initial={{ scale: 0.5, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: 'spring', damping: 12, stiffness: 140, delay: 0.3 }}>
          <Avatar src={p.player.avatar} name={p.player.name} em={26} color={p.team?.color} className="ring-[0.7em] ring-amber shadow-[0_3em_8em_-1em_rgba(0,0,0,0.9)]" />
        </motion.div>
        {first && (
          <motion.div className="mt-[3.5em] font-cond text-[5em] font-bold uppercase tracking-wide text-chalk/85" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
            {first}
          </motion.div>
        )}
        <Slam text={last} className={`${first ? '' : 'mt-[3.5em]'} break-words font-display text-[14em] leading-[0.88]`} delay={0.55} />
        <div className="mt-[0.6em] font-cond text-[3.6em] font-bold uppercase tracking-[0.2em]" style={{ color: readable(p.team?.color) }}>
          {p.team?.name}
        </div>
        <div className="mt-[4em] grid grid-cols-3 gap-[2.5em]">
          {stats.map((x, i) => (
            <motion.div key={x.label} className="rounded-[3em] bg-white/[0.07] py-[2.6em] text-center ring-1 ring-white/10 backdrop-blur" initial={{ opacity: 0, y: '3em' }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 + i * 0.15, duration: 0.6, ease: EASE }}>
              <div className="stat-num text-[12em] leading-none">
                <CountUp to={x.v} duration={1.2} />
              </div>
              <div className="mt-[0.3em] font-cond text-[3.2em] font-extrabold tracking-[0.25em] text-chalk/55">{x.label}</div>
            </motion.div>
          ))}
        </div>
        <motion.div className="mt-[3.5em] flex" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6 }}>
          <span className="rounded-full bg-white/10 px-[1em] py-[0.45em] font-cond text-[3.2em] font-bold uppercase tracking-wider text-chalk/85">{s.by === 'votes' ? `Élu par le public · ${s.votes} votes` : 'Choisi par les stats · le plus grand impact du match'}</span>
        </motion.div>
        {s.backdrop && s.backdropTitle && <div className="mt-[2em] font-cond text-[2.8em] text-chalk/45">Image : « {s.backdropTitle} »</div>}
      </div>
    </div>
  );
}

/* ---------- 5. le chiffre ---------- */
function NumberSlide({ s }: { s: Extract<Slide, { kind: 'number' }> }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-[8em] text-center" style={{ background: 'radial-gradient(ellipse at 50% 45%, rgba(247,168,35,0.22), #05070f 65%)' }}>
      <Eyebrow>Le chiffre du match</Eyebrow>
      <motion.div className="stat-num mt-[0.1em] bg-gradient-to-b from-amber-hot via-amber to-crimson bg-clip-text text-[62em] leading-[0.9] text-transparent" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 13, stiffness: 120, delay: 0.25 }}>
        <CountUp to={s.value} duration={1.3} />
      </motion.div>
      <Slam text={s.label.toUpperCase()} className="font-display text-[10.5em] leading-[0.92]" delay={0.9} />
      <motion.div className="mt-[3em] font-cond text-[4.4em] font-bold uppercase leading-tight tracking-wide text-chalk/75" initial={{ opacity: 0, y: '1em' }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.6 }}>
        {s.context}
      </motion.div>
    </div>
  );
}

/* ---------- 6. le parcours ---------- */
function RoadSlide({ s, a, b }: { s: Extract<Slide, { kind: 'road' }>; a: Team; b: Team }) {
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-[4.5em] bg-ink px-[7em] pt-[14em]">
      <div>
        <Eyebrow>Le parcours</Eyebrow>
        <div className="mt-[0.3em] font-display text-[9.5em] leading-[0.9]">{s.title}</div>
      </div>
      {(
        [
          [a, s.a],
          [b, s.b],
        ] as const
      ).map(([team, steps], i) => (
        <motion.div key={team.id} className="rounded-[4em] bg-white/[0.05] p-[4.5em] ring-1 ring-white/10" initial={{ opacity: 0, y: '4em' }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.5, duration: 0.6, ease: EASE }}>
          <div className="flex items-center gap-[3em]">
            <TeamLogo team={team} em={11} />
            <div className="min-w-0 flex-1 truncate font-display text-[6.4em]">{team.name}</div>
          </div>
          <div className="mt-[3em] space-y-[1.6em]">
            {steps.length ? (
              steps.map((st, j) => (
                <motion.div key={st.match.id} className="flex items-center gap-[0.9em] font-cond text-[4em] font-bold uppercase" initial={{ opacity: 0, x: '-1em' }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.6 + i * 0.5 + j * 0.15 }}>
                  <span className={`grid h-[1.55em] w-[1.55em] shrink-0 place-items-center rounded-full text-[0.8em] font-extrabold ${st.won ? 'bg-win text-ink' : 'bg-crimson text-white'}`}>{st.won ? 'V' : 'D'}</span>
                  <span className="min-w-0 flex-1 truncate text-chalk/80">contre {st.opponent?.name ?? '—'}</span>
                  <span className="stat-num text-[1.25em]">
                    {st.pf}-{st.pa}
                  </span>
                </motion.div>
              ))
            ) : (
              <div className="font-cond text-[3.8em] font-bold uppercase text-chalk/50">Premier match de l’édition</div>
            )}
          </div>
        </motion.div>
      ))}
    </div>
  );
}

/* ---------- 7. le tournant (matchs saisis avec la console V3) ---------- */
function RunSlide({ s, periods }: { s: Extract<Slide, { kind: 'run' }>; periods?: number }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-[8em] text-center" style={{ background: `radial-gradient(ellipse at 50% 45%, ${s.team.color}66, #05070f 65%)` }}>
      <Eyebrow>Le tournant</Eyebrow>
      <motion.div className="stat-num text-[46em] leading-[0.9]" style={{ color: readable(s.team.color) }} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 12, stiffness: 130, delay: 0.25 }}>
        {s.pts}-0
      </motion.div>
      <Slam text={s.team.name} className="font-display text-[9em] leading-[0.92]" delay={0.7} />
      <div className="mt-[2.5em] font-cond text-[4.4em] font-bold uppercase leading-tight text-chalk/80">
        {s.pts} points sans réponse · {periodLabel(s.period, periods)}
      </div>
      <div className="mt-[1.5em] font-cond text-[4em] font-bold text-chalk/50">
        De {s.from[0]}-{s.from[1]} à {s.to[0]}-{s.to[1]}
      </div>
    </div>
  );
}

/* ---------- 8. les champions ---------- */
const CONFETTI = Array.from({ length: 42 }, (_, i) => ({ x: (i * 37) % 100, d: (i * 0.13) % 2.4, r: (i * 47) % 360, c: ['#f7a823', '#e0185a', '#f4f1ea', '#ffc34d'][i % 4], w: 1.2 + ((i * 7) % 5) * 0.35 }));

function ChampionSlide({ team, edLabel }: { team: Team; edLabel: string }) {
  const reduce = useReducedMotion();
  return (
    <div className="absolute inset-0 overflow-hidden">
      <Backdrop src={team.logo} color={team.color} dim={0.62} />
      <motion.div
        className="absolute left-1/2 top-[40%] h-[230em] w-[230em] -translate-x-1/2 -translate-y-1/2 opacity-40"
        style={{ background: 'repeating-conic-gradient(from 0deg, rgba(247,168,35,0.55) 0deg 5deg, transparent 5deg 16deg)', WebkitMaskImage: 'radial-gradient(circle, black 12%, transparent 55%)', maskImage: 'radial-gradient(circle, black 12%, transparent 55%)' }}
        animate={reduce ? undefined : { rotate: 360 }}
        transition={{ duration: 60, repeat: Infinity, ease: 'linear' }}
      />
      {!reduce &&
        CONFETTI.map((p, i) => (
          <motion.span key={i} className="absolute top-[-4%] block rounded-[0.2em]" style={{ left: `${p.x}%`, width: `${p.w}em`, height: `${p.w * 2.2}em`, background: p.c }} initial={{ y: 0, rotate: p.r, opacity: 0 }} animate={{ y: '200em', rotate: p.r + 540, opacity: [0, 1, 1, 0.8] }} transition={{ delay: 0.9 + p.d, duration: 4.2, ease: 'easeIn' }} />
        ))}
      <div className="absolute inset-0 flex flex-col items-center justify-center px-[7em] pt-[10em] text-center">
        <motion.div initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 11, stiffness: 120, delay: 0.2 }}>
          <TeamLogo team={team} em={40} className="ring-[0.8em] ring-amber shadow-[0_0_14em_-2em_rgba(247,168,35,0.8)]" />
        </motion.div>
        <Eyebrow delay={0.8} className="mt-[6em]">
          {edLabel} · {EVENT.city}
        </Eyebrow>
        <Slam text="CHAMPIONS" className="mt-[0.2em] bg-gradient-to-b from-amber-hot to-amber bg-clip-text font-display text-[19em] leading-[0.9] text-transparent" delay={1} />
        <Slam text={team.name} className="mt-[0.6em] font-display text-[9em] leading-[0.92]" delay={1.4} />
      </div>
    </div>
  );
}

/* ---------- 9. la fin ---------- */
function Outro({ m, onShare, onReplay }: Ctx) {
  const btn = 'flex w-full items-center justify-center gap-[0.6em] rounded-full py-[0.95em] font-cond text-[4.2em] font-extrabold uppercase tracking-wider transition active:scale-[0.97]';
  return (
    <div className="absolute inset-0 flex flex-col justify-center px-[8em] pt-[10em]" style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(224,24,90,0.28), #05070f 62%)' }}>
      <Eyebrow>Fin du film</Eyebrow>
      <div className="mt-[0.4em] font-display text-[15em] leading-[0.88]">
        À toi
        <br />
        <span className="text-crimson">de jouer</span>
      </div>
      <div data-no-tap className="mt-[8em] grid gap-[3em]">
        <button onClick={onShare} className={`${btn} bg-gradient-to-r from-crimson to-[#ff5a3d] text-white shadow-[0_2em_6em_-2em_rgba(224,24,90,0.8)]`}>
          <Share2 className="h-[1em] w-[1em]" /> Partager le résultat
        </button>
        <button onClick={onReplay} className={`${btn} bg-white/[0.07] ring-1 ring-white/15`}>
          <RotateCcw className="h-[1em] w-[1em]" /> Revoir le film
        </button>
        <Link to={`/match/${m.id}`} className={`${btn} bg-white/[0.07] ring-1 ring-white/15`}>
          <BarChart3 className="h-[1em] w-[1em]" /> Toutes les stats
        </Link>
      </div>
      <p className="mt-[7em] font-cond text-[3.5em] leading-snug text-chalk/55">
        Ce film est généré automatiquement à partir de la feuille de match : aucune donnée inventée. Chaque match de l’Édition II aura le sien, dès le coup de sifflet final.
      </p>
    </div>
  );
}
