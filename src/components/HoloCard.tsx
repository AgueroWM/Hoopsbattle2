import { useEffect, useRef, useState } from 'react';
import type { Player, Team } from '../data/types';
import type { Ratings } from '../lib/stats';
import { initials, splitName } from '../lib/format';
import { on } from '../config/features';

/** Carte à collectionner : inclinaison 3D au doigt / gyroscope + un reflet de lumière doux (aucune bande). */
export default function HoloCard({ player, team, ratings, edition, className = '' }: { player: Player; team: Team | null; ratings?: Ratings; edition: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [broken, setBroken] = useState(false);
  const color = team?.color ?? '#123c8c';
  const { first, last } = splitName(player.name);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    let idle = true;
    let idleT = 0;
    const set = (px: number, py: number) => {
      el.style.setProperty('--mx', `${px * 100}%`);
      el.style.setProperty('--my', `${py * 100}%`);
      el.style.setProperty('--ry', `${(px - 0.5) * 26}deg`);
      el.style.setProperty('--rx', `${(0.5 - py) * 22}deg`);
    };
    const loop = () => {
      if (idle) {
        idleT += 0.012;
        set(0.5 + Math.sin(idleT) * 0.28, 0.5 + Math.cos(idleT * 0.8) * 0.18);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    let resume: number | undefined;
    const pause = () => {
      idle = false;
      clearTimeout(resume);
      resume = window.setTimeout(() => (idle = true), 2500);
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pause();
      set(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)));
    };
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.beta === null) return;
      pause();
      set(0.5 + Math.max(-1, Math.min(1, e.gamma / 30)) * 0.5, 0.5 + Math.max(-1, Math.min(1, (e.beta - 45) / 30)) * 0.5);
    };
    el.addEventListener('pointermove', onMove);
    window.addEventListener('deviceorientation', onTilt);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(resume);
      el.removeEventListener('pointermove', onMove);
      window.removeEventListener('deviceorientation', onTilt);
    };
  }, []);

  return (
    <div className={`[perspective:1100px] ${className}`}>
      <div ref={ref} className="holo relative aspect-[5/7] w-full touch-none select-none overflow-hidden rounded-[1.6rem] p-[3px] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.9)]" style={{ background: `linear-gradient(135deg, ${color}, #f7a823 45%, #e0185a)` }}>
        <div className="@container relative h-full w-full overflow-hidden rounded-[1.45rem] bg-ink">
          {/* fond */}
          <div className="absolute inset-0" style={{ background: `radial-gradient(circle at 70% 20%, ${color}cc, transparent 60%), linear-gradient(180deg, #0a0f1f, #05070f)` }} />
          <div className="absolute -right-[6cqw] top-[6cqw] font-display text-[min(11rem,50cqw)] leading-none text-white/[0.06]">{player.number ?? ''}</div>

          {/* photo */}
          <div className="absolute inset-x-0 top-0 h-[68%]">
            {player.avatar && !broken ? (
              <img src={player.avatar} alt={player.name} className="h-full w-full object-cover object-top [mask-image:linear-gradient(180deg,black_60%,transparent)]" onError={() => setBroken(true)} draggable={false} />
            ) : (
              <div className="flex h-full items-center justify-center font-display text-[7rem] text-white/80 [mask-image:linear-gradient(180deg,black_50%,transparent)]" style={{ background: `linear-gradient(160deg, ${color}, transparent)` }}>
                {initials(player.name)}
              </div>
            )}
          </div>

          {/* OVR */}
          {ratings && on('noteOvr') && (
            <div className="absolute left-[5cqw] top-[5cqw] flex flex-col items-center rounded-xl bg-ink/60 px-[3cqw] py-[1.5cqw] backdrop-blur" style={{ transform: 'translateZ(40px)' }}>
              <span className="font-display text-[min(2.25rem,13cqw)] leading-none text-amber">{ratings.ovr}</span>
              <span className="font-cond text-[min(10px,3.4cqw)] font-extrabold tracking-[0.2em] text-chalk/80">OVR</span>
            </div>
          )}
          <div className="absolute right-[5cqw] top-[5cqw] rounded-full bg-ink/60 px-[3cqw] py-[1cqw] font-cond text-[min(11px,3.6cqw)] font-bold uppercase tracking-widest text-chalk/80 backdrop-blur">{edition}</div>

          {/* identité */}
          <div className="absolute inset-x-0 bottom-0 p-[6cqw]">
            {first && <div className="truncate font-cond text-[min(1.125rem,6cqw)] font-bold uppercase tracking-wider text-amber">{first}</div>}
            <div className="whitespace-nowrap font-display leading-[0.95] [text-shadow:0_4px_30px_rgba(0,0,0,0.9)]" style={{ fontSize: `min(3rem, ${Math.floor(168 / Math.max(6, last.length))}cqw)` }}>
              {last}
            </div>
            <div className="mt-[2cqw] flex min-w-0 items-center gap-2 font-cond text-[min(0.875rem,4.8cqw)] font-bold uppercase tracking-wider text-chalk/70">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
              <span className="truncate">{team?.name ?? 'Agent libre'}</span> {player.number !== null && <span className="text-chalk/40">· #{player.number}</span>}
            </div>
            {ratings && on('noteOvr') && (
              <div className="mt-[4cqw] grid grid-cols-4 gap-1 border-t border-white/10 pt-[3cqw]">
                {([
                  ['SCO', ratings.sco],
                  ['REB', ratings.reb],
                  ['JEU', ratings.pla],
                  ['DEF', ratings.def],
                ] as const).map(([k, v]) => (
                  <div key={k} className="text-center">
                    <div className="font-display text-[min(1.5rem,8cqw)] leading-none">{v}</div>
                    <div className="font-cond text-[min(10px,3.3cqw)] font-bold tracking-[0.18em] text-chalk/50">{k}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="holo-foil" />
        </div>
      </div>
    </div>
  );
}
