import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { Team } from '../data/types';
import { TeamLogo } from './ui';

/* ------------------------------------------------------------------
   « Le duel des tribunes » : deux couleurs qui se poussent, deux foules
   qui sautent d'autant plus que leur tribune envoie du feu.
   Tout est en em : le parent fixe la taille (écran géant, carte, aperçu).
------------------------------------------------------------------- */

/** Une foule en silhouette (déterministe : même dessin à chaque rendu). */
function Crowd({ color, hype, flip = false }: { color: string; hype: number; flip?: boolean }) {
  const people = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        x: i * 4 + ((i * 7) % 3) - 1,
        y: 12 + ((i * 13) % 9),
        r: 2.3 + ((i * 5) % 4) * 0.25,
        arm: (i * 11) % 4 === 0,
        d: ((i * 37) % 10) / 10,
      })),
    [],
  );
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className={`absolute inset-x-0 bottom-0 h-[38%] w-full ${flip ? '-scale-x-100' : ''}`} aria-hidden>
      {people.map((p, i) => (
        <g key={i} className={hype > 0.15 ? 'animate-bob' : ''} style={{ animationDelay: `${p.d}s`, animationDuration: `${0.95 - hype * 0.45}s`, transformBox: 'fill-box', transformOrigin: 'bottom' }}>
          <circle cx={p.x} cy={p.y} r={p.r} fill={color} />
          <rect x={p.x - p.r * 1.5} y={p.y + p.r * 0.8} width={p.r * 3} height={40} rx={p.r * 1.2} fill={color} />
          {p.arm && hype > 0.3 && <rect x={p.x + p.r * 0.9} y={p.y - p.r * 3.2} width={p.r * 0.7} height={p.r * 4} rx={p.r * 0.35} fill={color} transform={`rotate(14 ${p.x} ${p.y})`} />}
        </g>
      ))}
    </svg>
  );
}

export interface DuelProps {
  a: Team;
  b: Team;
  /** part de la tribune A, entre 0 et 1 */
  share: number;
  fireA?: number;
  fireB?: number;
  /** fond seul (sans chiffres ni noms) */
  bare?: boolean;
  /** étiquette honnête quand les chiffres sont simulés */
  sim?: boolean;
}

export function TribuneDuel({ a, b, share, fireA = 0, fireB = 0, bare = false, sim = false }: DuelProps) {
  const s = Math.min(0.85, Math.max(0.15, share));
  const pa = Math.round(share * 100);
  const lead = Math.abs(share - 0.5) < 0.02 ? null : share > 0.5 ? a : b;
  const spring = { type: 'spring' as const, damping: 22, stiffness: 55 };
  return (
    <div className="absolute inset-0 overflow-hidden bg-ink">
      <motion.div className="absolute inset-y-0 left-0" style={{ background: `linear-gradient(90deg, ${a.color}, ${a.color}88 70%, ${a.color}44)` }} animate={{ width: `${s * 100}%` }} transition={spring}>
        <Crowd color="rgba(0,0,0,0.42)" hype={s} />
      </motion.div>
      <motion.div className="absolute inset-y-0 right-0" style={{ background: `linear-gradient(270deg, ${b.color}, ${b.color}88 70%, ${b.color}44)` }} animate={{ width: `${(1 - s) * 100}%` }} transition={spring}>
        <Crowd color="rgba(0,0,0,0.42)" hype={1 - s} flip />
      </motion.div>
      {/* la ligne de front */}
      <motion.div className="absolute inset-y-0 w-[0.5em] -translate-x-1/2 bg-white shadow-[0_0_3em_0.8em_rgba(255,255,255,0.55)]" animate={{ left: `${s * 100}%` }} transition={spring} />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,transparent_30%,rgba(5,7,15,0.55)_80%)]" />

      {!bare && (
        <>
          <div className="absolute inset-x-0 top-[6%] text-center">
            <div className="font-cond text-[2.4em] font-extrabold uppercase tracking-[0.5em] text-white/90">Duel des tribunes</div>
            <div className="mt-[0.3em] font-cond text-[1.7em] font-bold uppercase tracking-[0.25em] text-white/60">Part du bruit · dernière minute</div>
          </div>
          {(
            [
              [a, pa, fireA, false],
              [b, 100 - pa, fireB, true],
            ] as const
          ).map(([team, pct, fire, right]) => (
            <div key={team.id} className={`absolute top-1/2 -translate-y-[58%] ${right ? 'right-[5%] text-right' : 'left-[5%]'}`}>
              <div className={`flex items-center gap-[1.6em] ${right ? 'flex-row-reverse' : ''}`}>
                <TeamLogo team={team} em={10} className="ring-[0.3em] ring-white/80" />
                <div>
                  <div className="font-cond text-[1.8em] font-extrabold uppercase tracking-[0.3em] text-white/75">Tribune</div>
                  <div className="font-display text-[4.6em] leading-[0.9] drop-shadow-[0_0.1em_0.3em_rgba(0,0,0,0.6)]">{team.name}</div>
                </div>
              </div>
              <div className="stat-num mt-[0.15em] text-[15em] leading-[0.95] drop-shadow-[0_0.05em_0.2em_rgba(0,0,0,0.5)]">{pct}%</div>
              <div className="font-cond text-[2.4em] font-extrabold uppercase tracking-wider text-white/85">🔥 {fire.toLocaleString('fr-FR')}</div>
            </div>
          ))}
          <div className="absolute inset-x-0 bottom-[5%] text-center font-display text-[3.6em] drop-shadow-[0_0.1em_0.3em_rgba(0,0,0,0.7)]">{lead ? `La tribune ${lead.name} mène` : 'Égalité dans les tribunes'}</div>
        </>
      )}
      {sim && <div className="absolute left-[2%] top-[4%] rounded-full bg-black/60 px-[1.2em] py-[0.5em] font-cond text-[1.6em] font-extrabold uppercase tracking-[0.25em] text-amber ring-1 ring-amber/50">Simulation</div>}
    </div>
  );
}

/** Simulation honnête (étiquetée) d'un duel, pour les aperçus et le prototype.
 *  Pourcentage = part du bruit sur une fenêtre glissante ; compteurs 🔥 = cumul. */
export function useSimDuel(seed = 1, running = true) {
  const [st, set] = useState({ fireA: 120 + seed * 7, fireB: 110 + seed * 5, share: 0.5 });
  const win = useRef<{ a: number[]; b: number[] }>({ a: [], b: [] });
  useEffect(() => {
    if (!running) return;
    let bias = 0.5;
    const iv = window.setInterval(() => {
      bias = Math.min(0.78, Math.max(0.22, bias + (Math.random() - 0.5) * 0.14));
      const da = Math.round(Math.random() * 16 * bias * 2);
      const db = Math.round(Math.random() * 16 * (1 - bias) * 2);
      const w = win.current;
      w.a.push(da);
      w.b.push(db);
      if (w.a.length > 14) (w.a.shift(), w.b.shift());
      const ra = w.a.reduce((x, y) => x + y, 0);
      const rb = w.b.reduce((x, y) => x + y, 0);
      set((p) => ({ fireA: p.fireA + da, fireB: p.fireB + db, share: ra + rb ? ra / (ra + rb) : 0.5 }));
    }, 700);
    return () => clearInterval(iv);
  }, [running]);
  return st;
}
