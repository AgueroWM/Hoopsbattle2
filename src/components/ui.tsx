import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useInView, animate } from 'motion/react';
import type { Team } from '../data/types';
import { initials } from '../lib/format';

/** `size` en pixels ; ou `em` (écran géant, affiches) : le cercle ET les initiales suivent la taille du texte parent. */
export function TeamLogo({ team, size = 48, em, className = '', ring = false }: { team: Team | null | undefined; size?: number; em?: number; className?: string; ring?: boolean }) {
  const [broken, setBroken] = useState(false);
  const name = team?.name ?? 'À déterminer';
  const color = team?.color ?? '#334155';
  const dim = em ? `${em}em` : size || undefined;
  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full bg-night ${className}`}
      style={{ width: dim, height: dim, boxShadow: ring ? `0 0 0 2px ${color}, 0 8px 30px -8px ${color}` : undefined }}
      title={name}
    >
      {team?.logo && !broken ? (
        <img src={team.logo} alt={name} loading="lazy" className="h-full w-full object-cover" onError={() => setBroken(true)} />
      ) : (
        <div className="flex h-full w-full items-center justify-center font-display text-chalk" style={{ background: `linear-gradient(135deg, ${color}, #0a0f1f 85%)`, fontSize: em ? `${em * 0.36}em` : size ? size * 0.36 : '0.5em' }}>
          {team ? initials(name) : '?'}
        </div>
      )}
    </div>
  );
}

export function Avatar({ src, name, size = 48, em, color = '#123c8c', className = '' }: { src: string | null | undefined; name: string; size?: number; em?: number; color?: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  const dim = em ? `${em}em` : size || undefined;
  return (
    <div className={`relative shrink-0 overflow-hidden rounded-full bg-night ${className}`} style={{ width: dim, height: dim }}>
      {src && !broken ? (
        <img src={src} alt={name} loading="lazy" className="h-full w-full object-cover object-top" onError={() => setBroken(true)} />
      ) : (
        <div className="flex h-full w-full items-center justify-center font-display text-chalk/90" style={{ background: `linear-gradient(140deg, ${color}, #05070f 90%)`, fontSize: em ? `${em * 0.38}em` : size ? size * 0.38 : '0.5em' }}>
          {initials(name)}
        </div>
      )}
    </div>
  );
}

export function LiveBadge({ label = 'Live', className = '' }: { label?: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 rounded-full bg-crimson/15 px-3 py-1 font-cond text-xs font-extrabold uppercase tracking-[0.2em] text-crimson-hot ring-1 ring-crimson/40 ${className}`}>
      <span className="live-dot" /> {label}
    </span>
  );
}

export function Reveal({ children, delay = 0, y = 28, className = '' }: { children: ReactNode; delay?: number; y?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-10% 0px' }}
      transition={{ duration: 0.8, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function CountUp({ to, duration = 1.6, decimals = 0, className = '' }: { to: number; duration?: number; decimals?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-5% 0px' });
  useEffect(() => {
    if (!inView || !ref.current) return;
    const el = ref.current;
    const c = animate(0, to, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => (el.textContent = v.toLocaleString('fr-FR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })),
    });
    return () => c.stop();
  }, [inView, to, duration, decimals]);
  return (
    <span ref={ref} className={className}>
      0
    </span>
  );
}

export function SectionTitle({ eyebrow, title, accent, right }: { eyebrow?: string; title: string; accent?: string; right?: ReactNode }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
        <h2 className="font-display text-4xl md:text-6xl">
          {title} {accent && <span className="text-blaze">{accent}</span>}
        </h2>
      </div>
      {right}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-muted">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/10 border-t-amber" />
      {label && <p className="font-cond text-sm uppercase tracking-widest">{label}</p>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="panel flex items-center justify-center p-10 text-center text-sm text-muted">{children}</div>;
}

export function Pill({ children, active, onClick }: { children: ReactNode; active?: boolean; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`whitespace-nowrap rounded-full px-4 py-2 font-cond text-sm font-bold uppercase tracking-wider transition-colors ${active ? 'bg-chalk text-ink' : 'bg-white/5 text-chalk/70 ring-1 ring-white/10 hover:bg-white/10'}`}
    >
      {children}
    </button>
  );
}

export function Marquee({ items }: { items: ReactNode[] }) {
  return (
    <div className="relative overflow-hidden border-y border-white/10 bg-ink/60 py-3 [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
      <div className="flex w-max animate-marquee gap-10">
        {[...items, ...items].map((it, i) => (
          <div key={i} className="flex items-center gap-10 font-cond text-sm font-bold uppercase tracking-[0.25em] text-chalk/70">
            {it}
            <span className="text-crimson">✦</span>
          </div>
        ))}
      </div>
    </div>
  );
}
