import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { AnimatePresence, motion, useScroll, useTransform } from 'motion/react';
import { Link } from 'react-router';
import { createPortal } from 'react-dom';
import { CalendarDays, Clock, Maximize2, Play, X } from 'lucide-react';
import { useTournament } from '../data/store';
import { EVENT } from '../config/event';
import { currentLive, currentUpcoming, edition } from '../lib/edition';
import { fmtShortDay, fmtTime } from '../lib/format';
import { useCountdown } from '../lib/hooks';
import { LiveBadge, TeamLogo } from './ui';
import { AFFICHE_ALT } from './Teaser';

/* ------------------------------------------------------------------
   OUVERTURE DE L'ACCUEIL : L'AFFICHE OFFICIELLE, REFAITE EN VRAI SITE
   Plus une image posée sur la page : le soleil orange devient le fond de l'écran, le titre en relief,
   le programme et les horaires sont du vrai texte (cliquable, lisible, traduisible), le dunkeur est
   détouré de l'affiche. Tout vit un peu : les rayons tournent, le titre flotte, le dunkeur reste en l'air,
   les étoiles scintillent. Le programme et les horaires se modifient dans src/config/event.ts (affiche).
   « Voir l'affiche » ouvre l'image d'origine (pour la partager telle quelle).
------------------------------------------------------------------- */

const EASE = [0.16, 1, 0.3, 1] as const;

/** Contour déchiré (papier) ou coup de pinceau (bandeau bleu), toujours le même pour un même `seed`. */
function torn(seed: number, jag: number, steps: number, edge = 7) {
  let s = seed * 7919 + 17;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const p: string[] = [];
  const f = (n: number) => n.toFixed(1);
  for (let i = 0; i <= steps; i++) p.push(`${f(jag + ((100 - 2 * jag) * i) / steps)}% ${f(r() * edge)}%`);
  for (let i = 1; i < steps; i++) p.push(`${f(100 - r() * jag)}% ${f((100 * i) / steps)}%`);
  for (let i = steps; i >= 0; i--) p.push(`${f(jag + ((100 - 2 * jag) * i) / steps)}% ${f(100 - r() * edge)}%`);
  for (let i = steps - 1; i > 0; i--) p.push(`${f(r() * jag)}% ${f((100 * i) / steps)}%`);
  return `polygon(${p.join(',')})`;
}

const Paper = ({ children, seed, className = '' }: { children: ReactNode; seed: number; className?: string }) => (
  <span className={`hb-paper-wrap ${className}`}>
    <span className="hb-paper" style={{ clipPath: torn(seed, 2.2, 6, 9) }}>
      {children}
    </span>
  </span>
);

const Brush = ({ children, seed, className = '', style }: { children: ReactNode; seed: number; className?: string; style?: CSSProperties }) => (
  <span className={`hb-brush-wrap ${className}`} style={style}>
    <span className="hb-brush" style={{ clipPath: torn(seed, 4.5, 11, 6) }}>
      {children}
    </span>
  </span>
);

/** Les étincelles blanches de l'affiche (en % de l'écran). */
const FLARES = [
  { x: 52, y: 14, d: 0.4, s: 1 },
  { x: 91, y: 20, d: 1.6, s: 0.8 },
  { x: 33, y: 47, d: 2.4, s: 0.7 },
  { x: 74, y: 58, d: 0.9, s: 0.9 },
  { x: 12, y: 86, d: 3.1, s: 0.6 },
];

export default function HeroAffiche({ ready, actions }: { ready: boolean; actions: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const [zoom, setZoom] = useState(false);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const raysY = useTransform(scrollYProgress, [0, 1], ['0%', '12%']);
  const dunkY = useTransform(scrollYProgress, [0, 1], ['0%', '-8%']);
  const A = EVENT.affiche;

  useEffect(() => {
    if (!zoom) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setZoom(false);
    window.addEventListener('keydown', k);
    // la page ne défile pas derrière l'affiche ouverte
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', k);
      document.body.style.overflow = before;
    };
  }, [zoom]);

  const show = (delay: number, from: Record<string, number> = { opacity: 0, y: 24 }) => ({
    initial: from,
    animate: ready ? { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 } : from,
    transition: { duration: 0.9, delay, ease: EASE },
  });

  return (
    <section ref={ref} className="hb-poster relative isolate overflow-hidden" aria-label="Affiche du tournoi">
      {/* le soleil de l'affiche : il tourne doucement derrière tout */}
      <motion.div className="pointer-events-none absolute inset-0 -z-20" style={{ y: raysY }} aria-hidden>
        <picture>
          <source media="(max-width: 767px)" srcSet="/hero/rayons-small.webp" />
          <img src="/hero/rayons.webp" alt="" className="hb-sun" />
        </picture>
        <div className="hb-sun-core" />
      </motion.div>
      <div className="grain pointer-events-none absolute inset-0 -z-10" aria-hidden />
      {/* haut : un voile pour le menu ; bas : l'affiche se fond dans le site */}
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-32 bg-gradient-to-b from-[#3a1503]/75 to-transparent" aria-hidden />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-[22%] bg-gradient-to-t from-ink via-ink/70 to-transparent lg:h-[18%]" aria-hidden />
      {FLARES.map((f) => (
        <span key={f.x} className="hb-flare" style={{ left: `${f.x}%`, top: `${f.y}%`, animationDelay: `${f.d}s`, scale: String(f.s) }} aria-hidden />
      ))}

      {/* le dunkeur de l'affiche, détouré : il reste en l'air */}
      <motion.div
        className="hb-dunker pointer-events-none absolute -z-10"
        style={{ y: dunkY }}
        initial={{ opacity: 0, x: 80, y: 40 }}
        animate={ready ? { opacity: 1, x: 0, y: 0 } : { opacity: 0, x: 80, y: 40 }}
        transition={{ duration: 1.1, delay: 0.25, ease: EASE }}
        aria-hidden
      >
        <div className="hb-hang relative">
          <img src="/hero/dunker.webp" srcSet="/hero/dunker-small.webp 451w, /hero/dunker.webp 902w" sizes="(max-width: 767px) 80vw, 45vw" alt="" width={902} height={1155} className="block h-auto w-full" />
          <span className="hb-dunk-ball" />
        </div>
      </motion.div>

      <div className="hb-poster-grid relative z-[2] mx-auto max-w-7xl px-5 pb-28 pt-[4.6rem] lg:px-8 lg:pb-16 lg:pt-24">
        {/* LE TITRE, en relief comme sur l'affiche */}
        <div className="[grid-area:title] relative">
          <div className="hb-title-box relative">
          <motion.h1
            className="hb-title"
            initial={{ opacity: 0, scale: 1.25, filter: 'blur(10px)' }}
            animate={ready ? { opacity: 1, scale: 1, filter: 'blur(0px)' } : { opacity: 0, scale: 1.25, filter: 'blur(10px)' }}
            transition={{ duration: 0.8, ease: [0.2, 0.9, 0.1, 1] }}
          >
            <span className="sr-only">HOOPS BATTLE · Édition III · {EVENT.city}</span>
            <span className="hb-title-float" aria-hidden>
              <span className="hb-title-line text-[0.84em]" data-text="HOOPS">HOOPS</span>
              <span className="hb-title-line" data-text="BATTLE">BATTLE</span>
              <span className="hb-title-line text-[0.74em]" data-text="GAMES">GAMES</span>
            </span>
          </motion.h1>
          {/* les trois étoiles et leur traînée */}
          <motion.div className="hb-stars" {...show(0.7, { opacity: 0, scale: 0.6 })} aria-hidden>
            <svg viewBox="0 0 160 70" className="absolute inset-0 h-full w-full overflow-visible">
              <path className="hb-swoosh" d="M4 66 C 40 40, 90 26, 156 30" fill="none" stroke="url(#hbsw)" strokeWidth="3" strokeLinecap="round" />
              <defs>
                <linearGradient id="hbsw" x1="0" x2="1">
                  <stop offset="0" stopColor="#fff" stopOpacity="0" />
                  <stop offset="1" stopColor="#fff" />
                </linearGradient>
              </defs>
            </svg>
            {[0, 1, 2].map((i) => (
              <span key={i} className="hb-star" style={{ animationDelay: `${i * 0.45}s` }}>
                ★
              </span>
            ))}
          </motion.div>
          <motion.div className="hb-edition" {...show(0.85, { opacity: 0, scale: 0.5, rotate: -20 })}>
            <span className="block">{A.numero}</span>
            <span className="block text-[0.78em]">édition</span>
          </motion.div>
          </div>
        </div>

        {/* LE PROGRAMME */}
        <nav className="[grid-area:prog] relative flex flex-col items-start gap-[0.5em] text-[length:var(--hb-prog)]" aria-label="Programme du tournoi">
          <motion.div {...show(0.35, { opacity: 0, x: -40 })}>
            <Paper seed={1} className="text-[1.05em]">
              Programme
            </Paper>
          </motion.div>
          {A.programme.map((p, i) => (
            <motion.div key={p.date} className="flex flex-col items-start" {...show(0.45 + i * 0.12, { opacity: 0, x: -60 })}>
              <Paper seed={i + 2} className="relative z-[1] -mb-[0.2em] ml-[0.6em]">
                {p.label}
              </Paper>
              <Link to="/matchs" className="group block transition-transform duration-300 hover:-translate-y-0.5 hover:rotate-[-1deg]">
                <Brush seed={i + 9} className="text-[1.9em]">
                  {p.date}
                </Brush>
              </Link>
            </motion.div>
          ))}
        </nav>

        {/* OÙ EN EST LE TOURNOI + LES BOUTONS */}
        <motion.div className="[grid-area:status] relative flex flex-col items-center gap-4 lg:items-start lg:self-end lg:pl-[6%]" {...show(0.8)}>
          <PosterStatus />
          {actions}
          <button type="button" onClick={() => setZoom(true)} className="inline-flex items-center gap-1.5 font-cond text-[11px] font-bold uppercase tracking-[0.25em] text-white/80 transition hover:text-white">
            <Maximize2 size={12} /> Voir l’affiche officielle
          </button>
        </motion.div>

        {/* LES HORAIRES ET LE LIEU */}
        <motion.div className="[grid-area:info] relative mt-2 flex flex-col gap-3 text-white lg:mt-6" {...show(0.95)}>
          <div className="flex items-center gap-2 font-cond text-[13px] font-extrabold uppercase tracking-wide lg:text-[15px]">
            <Play size={12} className="fill-[#ffe14d] text-[#ffe14d]" /> {A.accroche}
          </div>
          <div className="flex flex-wrap items-stretch gap-x-5 gap-y-3">
            {A.horaires.map((h, i) => (
              <div key={h.jours} className={`flex flex-col gap-1.5 ${i ? 'border-l-2 border-[#ffe14d]/80 pl-5' : ''}`}>
                <span className="flex items-center gap-2 font-display text-[1.45rem] leading-none lg:text-[1.7rem]">
                  <CalendarDays size={20} strokeWidth={2.4} /> {h.jours}
                </span>
                {h.note && <span className="-mt-0.5 font-cond text-xs font-bold uppercase tracking-wide text-white/85">({h.note})</span>}
                <span className="hb-marker inline-flex w-fit items-center gap-1.5 font-display text-[1.2rem] leading-none text-[#2a1400] lg:text-[1.35rem]">
                  <Clock size={16} strokeWidth={2.6} /> {h.heures}
                </span>
              </div>
            ))}
          </div>
          <div className="border-l-4 border-[#ffe14d] pl-3">
            <div className="font-display text-2xl leading-none lg:text-[1.9rem]">{EVENT.venue}</div>
            <div className="mt-1 text-sm text-white/90">{EVENT.venueDetail}</div>
          </div>
        </motion.div>
      </div>

      {/* l'affiche en grand : rendue à la racine de la page (hors du bloc de l'affiche, qui forme sa propre couche),
          pour passer au-dessus du menu et de tout le reste */}
      {createPortal(
        <AnimatePresence>
          {zoom && (
            <motion.div
              className="fixed inset-0 z-[200] grid place-items-center bg-black/90 p-4 backdrop-blur"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setZoom(false)}
              role="dialog"
              aria-modal="true"
              aria-label="L’affiche du tournoi"
            >
              <motion.img src="/teaser/affiche.webp" alt={AFFICHE_ALT} initial={{ scale: 0.92 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="max-h-[88vh] w-auto max-w-full rounded-2xl" />
              <button onClick={() => setZoom(false)} aria-label="Fermer" className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-chalk ring-1 ring-white/20">
                <X size={20} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </section>
  );
}

/** Où en est le tournoi, dans le style de l'affiche : direct > compte à rebours > dates. Jamais de date inventée. */
function PosterStatus() {
  const { t } = useTournament();
  const tt = t!;
  const ed = edition(tt, EVENT.currentEdition);
  const live = currentLive(tt);
  const next = currentUpcoming(tt)[0];
  const cd = useCountdown(next?.start ?? ed.kickoff);
  if (live)
    return (
      <Link to="/live" className="flex flex-col items-center gap-0 lg:items-start">
        <Paper seed={31} className="relative z-[1] -mb-[0.25em] ml-[0.6em] text-[length:var(--hb-prog)]">
          <span className="inline-flex items-center gap-2">
            <LiveBadge className="!px-2 !py-0 !text-[0.7em]" /> En direct
          </span>
        </Paper>
        <Brush seed={33} className="text-[length:calc(var(--hb-prog)*1.7)]">
          <span className="flex items-center gap-[0.35em]">
            <TeamLogo team={tt.teams.get(live.teamA!)} size={34} />
            {live.scoreA} – {live.scoreB}
            <TeamLogo team={tt.teams.get(live.teamB!)} size={34} />
          </span>
        </Brush>
      </Link>
    );
  if (cd)
    return (
      <div className="flex flex-col items-center lg:items-start">
        <Paper seed={21} className="relative z-[1] -mb-[0.25em] ml-[0.6em] text-[length:var(--hb-prog)]">
          {next ? `Prochain match · ${fmtShortDay(next.start)} · ${fmtTime(next.start)}` : 'Coup d’envoi'}
        </Paper>
        <Brush seed={23} className="text-[length:calc(var(--hb-prog)*1.7)]">
          <span className="flex items-baseline gap-[0.35em] tabular-nums">
            {(
              [
                ['j', cd.d],
                ['h', cd.h],
                ['min', cd.m],
                ['s', cd.s],
              ] as const
            ).map(([k, v]) => (
              <span key={k} className="flex items-baseline">
                <Roll v={String(v).padStart(2, '0')} />
                <span className="ml-[0.08em] text-[0.42em] opacity-80">{k}</span>
              </span>
            ))}
          </span>
        </Brush>
      </div>
    );
  return (
    <Paper seed={41} className="text-[length:var(--hb-prog)]">
      {ed.label} · {ed.dates}
    </Paper>
  );
}

/** Un chiffre du compte à rebours : l'ancien descend, le nouveau tombe à sa place. */
function Roll({ v }: { v: string }) {
  return (
    <span className="relative inline-flex overflow-hidden">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={v} className="inline-block" initial={{ y: '-75%', opacity: 0 }} animate={{ y: '0%', opacity: 1 }} exit={{ y: '75%', opacity: 0 }} transition={{ duration: 0.38, ease: [0.2, 0.9, 0.1, 1] }}>
          {v}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
