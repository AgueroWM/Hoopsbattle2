import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { IntroTitle } from './IntroTitle';
import type { IntroProps } from './registry';
import type { ShootApi, ShotError } from '../three/ShootScene';
import { canRun3D, isLowPower, vibrate } from '../lib/perf';

const ShootScene = lazy(() => import('../three/ShootScene'));

/**
 * « Tire pour entrer » — lancer franc en 3D temps réel.
 * Glisser vers le haut = tirer (longueur du geste = puissance, inclinaison = direction).
 * Aide à la visée : l'erreur du geste est divisée par 4. Après deux ratés, le tir suivant rentre.
 * Sans geste pendant 4,5 s, le tir part tout seul : personne ne reste bloqué.
 */
const AUTO_MS = 4500;

export default function IntroShoot({ onDone, onFirstFrame, onFallback, contained }: IntroProps) {
  const api = useRef<ShootApi | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const misses = useRef(0);
  const [ready, setReady] = useState(false);
  const [scored, setScored] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [shots, setShots] = useState(0);
  const [low] = useState(isLowPower);

  useEffect(() => {
    if (!canRun3D()) onFallback?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fire = useCallback((err: ShotError) => {
    if (!api.current) return;
    if (misses.current >= 2) err = { x: 0, z: 0 };
    setMsg(null);
    setShots((n) => n + 1);
    api.current.shoot(err);
  }, []);

  // tir automatique si personne ne tire
  useEffect(() => {
    if (!ready || scored) return;
    const t = window.setTimeout(() => fire({ x: 0, z: 0 }), shots === 0 ? AUTO_MS : AUTO_MS + 1500);
    return () => clearTimeout(t);
  }, [ready, scored, shots, fire]);

  useEffect(() => {
    if (!scored) return;
    const t = window.setTimeout(onDone, 2300);
    return () => clearTimeout(t);
  }, [scored, onDone]);

  const onUp = (e: React.PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || scored || !ready) return;
    const h = box.current?.clientHeight || window.innerHeight;
    const up = s.y - e.clientY;
    const dx = e.clientX - s.x;
    // simple tape : une chance sur deux, sinon le tir part un peu à côté
    if (up < 12 && Math.abs(dx) < 12) {
      if (Math.random() < 0.5) return fire({ x: 0, z: 0 });
      const ang = Math.random() * Math.PI * 2;
      const off = 0.2 + Math.random() * 0.22;
      return fire({ x: Math.cos(ang) * off, z: Math.sin(ang) * off });
    }
    if (up < 30) return;
    // glissé : la direction et la force comptent vraiment
    const power = up / (0.35 * h); // 1 = geste idéal (35 % de la hauteur)
    const ex = Math.max(-1.5, Math.min(1.5, (dx / up) * 2));
    const ez = -Math.max(-1.5, Math.min(1.5, (power - 1) * 1.3));
    if (Math.hypot(ex, ez) < 0.32) return fire({ x: 0, z: 0 }); // bon geste : panier
    const k = 0.5;
    const mx = ex * k;
    const mz = ez * k;
    const n = Math.hypot(mx, mz);
    const min = 0.18; // un geste raté rate franchement
    fire(n < min ? { x: (mx / n) * min, z: (mz / n) * min } : { x: mx, z: mz });
  };

  return (
    <div
      ref={box}
      className="absolute inset-0 touch-none select-none overflow-hidden bg-ink @container"
      onPointerDown={(e) => {
        e.stopPropagation();
        start.current = { x: e.clientX, y: e.clientY, t: performance.now() };
      }}
      onPointerUp={onUp}
      onClick={(e) => e.stopPropagation()}
    >
      <Suspense fallback={<Loading />}>
        <ShootScene
          api={api}
          lowPower={low}
          onReady={() => {
            setReady(true);
            onFirstFrame?.(0);
          }}
          onSwish={() => {
            setScored(true);
            vibrate([18, 40, 30]);
          }}
          onMiss={() => {
            misses.current += 1;
            setMsg(misses.current >= 2 ? 'Le prochain rentre, promis.' : 'Sur le cercle ! Encore une fois.');
            vibrate(10);
          }}
        />
      </Suspense>

      <AnimatePresence>
        {ready && !scored && (shots === 0 || msg !== null) && (
          <motion.div key="hint" className="pointer-events-none absolute inset-x-0 top-[50%] z-10 flex flex-col items-center gap-[0.6em] text-center" style={{ fontSize: contained ? 'min(2.4cqw, 0.9rem)' : 'min(3.6cqw, 1rem)' }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <motion.div className="h-[3.2em] w-[2px] rounded-full bg-gradient-to-t from-amber to-transparent" animate={{ scaleY: [0.3, 1, 0.3], opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.4, repeat: Infinity }} style={{ transformOrigin: 'bottom' }} />
            <div className="rounded-full bg-black/75 px-[1.2em] py-[0.55em] text-center shadow-[0_4px_24px_rgba(0,0,0,0.6)] ring-1 ring-white/10">
              <div className="font-cond font-extrabold uppercase tracking-[0.25em] text-chalk">{msg ?? 'Glisse vers le haut pour tirer'}</div>
              <div className="font-cond font-bold uppercase tracking-[0.2em] text-chalk/55">ou touche l’écran (une chance sur deux)</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {scored && (
        <>
          <motion.div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_32%,rgba(255,226,170,0.85),rgba(224,24,90,0.3)_40%,transparent_70%)]" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 1.1 }} />
          <div className="pointer-events-none absolute inset-x-0 top-[52%] -translate-y-1/2 px-[4cqw]">
            <IntroTitle show />
          </div>
        </>
      )}
    </div>
  );
}

function Loading() {
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div className="flex flex-col items-center gap-3 text-chalk/50">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-amber" />
        <span className="font-cond text-xs font-bold uppercase tracking-[0.3em]">Chargement du moteur 3D</span>
      </div>
    </div>
  );
}
