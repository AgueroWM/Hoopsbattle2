import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { Team, Tournament } from '../data/types';
import { DUNK_FORMAT, NOTES, dunkMax, dunkMessage, dunkTotal, fmtNote, type DunkEngine, type DunkError, type DunkFormat, type DunkPassage } from '../lib/dunk';
import { vibrate } from '../lib/perf';

/* Pièces visuelles du concours, partagées par le téléphone (/slam-dunk) et l'écran géant (/ecran).
   Tout est en « em » : chaque page fixe la taille de base, les pièces suivent. */

export function dunkerOf(t: Tournament | null | undefined, p: DunkPassage): { name: string; photo: string | null; team: Team | undefined } {
  const pl = p.playerId !== null ? t?.players.get(p.playerId) : undefined;
  const team = pl?.teamId !== null && pl?.teamId !== undefined ? t?.teams.get(pl.teamId) : undefined;
  return { name: pl?.name ?? p.dunkerName ?? 'Dunkeur', photo: pl?.avatar ?? null, team };
}

const EASE = [0.2, 0.9, 0.1, 1] as const;

/* ---------------- le vote du public (page Slam dunk ET fenêtre qui s'ouvre sur tout le site) ---------------- */

/** Ce que veut dire chaque note : le public comprend tout de suite l'échelle de 5 à 10. */
export const NOTE_WORDS: Record<number, string> = { 5: 'Raté', 6: 'Bof', 7: 'Correct', 8: 'Beau', 9: 'Énorme', 10: 'Parfait' };

/** Voter une fois, sans double tap, et retrouver son vote si la page est rechargée. */
export function useDunkVote(engine: DunkEngine, p: DunkPassage | null, voteOpen: boolean) {
  const [mine, setMine] = useState<number | null>(() => (p ? engine.myNote(p.id) : null));
  const [sending, setSending] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const lock = useRef(false);
  const id = p?.id ?? null;
  useEffect(() => {
    setMine(id !== null ? engine.myNote(id) : null);
    setErr(null);
  }, [engine, id]);
  const vote = async (n: number) => {
    if (!p || lock.current || mine !== null || !voteOpen) return;
    lock.current = true;
    setSending(n);
    setErr(null);
    vibrate(25);
    try {
      await engine.noter(p.id, n);
      engine.remember(p.id, n);
      setMine(n);
      vibrate([30, 60, 30]);
    } catch (e) {
      if ((e as DunkError).code === 'deja_vote') {
        const known = engine.myNote(p.id) ?? 0;
        engine.remember(p.id, known);
        setMine(known);
      } else setErr(dunkMessage(e));
    } finally {
      lock.current = false;
      setSending(null);
    }
  };
  return { mine, sending, err, vote };
}

/** Les 6 boutons de 5 à 10, chacun avec son mot. */
export function VotePad({ onVote, sending, compact = false }: { onVote: (n: number) => void; sending: number | null; compact?: boolean }) {
  return (
    <div>
      <div className={`grid grid-cols-3 ${compact ? 'gap-2' : 'gap-2.5'}`}>
        {NOTES.map((n, i) => (
          <motion.button
            key={n}
            initial={{ opacity: 0, y: 14, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.04 * i, type: 'spring', damping: 16, stiffness: 260 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => onVote(n)}
            disabled={sending !== null}
            className={`flex flex-col items-center justify-center rounded-2xl ring-1 transition disabled:opacity-60 ${compact ? 'h-[4.4rem]' : 'h-[5.4rem]'} ${
              sending === n
                ? 'bg-amber text-ink ring-amber'
                : n === 10
                  ? 'bg-gradient-to-br from-flame/45 to-ember/40 text-chalk ring-ember/70 hover:from-flame/60 hover:to-ember/55'
                  : n >= 8
                    ? 'bg-ember/[0.12] text-chalk ring-ember/30 hover:bg-ember/25'
                    : 'bg-white/[0.06] text-chalk ring-white/15 hover:bg-white/[0.12]'
            }`}
            aria-label={`Donner ${n} sur 10 : ${NOTE_WORDS[n]}`}
          >
            <span className={`font-display leading-none ${compact ? 'text-4xl' : 'text-5xl'}`}>{n}</span>
            <span className={`mt-1 font-cond font-bold uppercase tracking-wider ${compact ? 'text-[9px]' : 'text-[10px]'} ${sending === n ? 'text-ink/70' : 'text-chalk/55'}`}>{NOTE_WORDS[n]}</span>
          </motion.button>
        ))}
      </div>
      <p className={`text-center text-chalk/45 ${compact ? 'mt-2 text-[11px]' : 'mt-3 text-xs'}`}>De 5 à 10, comme les juges : impossible de couler un dunkeur avec un zéro.</p>
    </div>
  );
}

/** Une gerbe d'étincelles (gros total, ou un 10) : quelques éléments animés, rien de lourd. */
export function Burst({ delay = 0, colors = ['#f7a823', '#ff7a1f', '#ff6b2c', '#f4efe6'] }: { delay?: number; colors?: string[] }) {
  const bits = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2 + Math.random() * 0.3;
        const d = 5 + Math.random() * 6;
        return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.75, s: 0.35 + Math.random() * 0.45, c: colors[i % colors.length], r: Math.random() * 360 };
      }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return (
    <span className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden="true">
      <motion.span className="absolute -left-[4em] -top-[4em] h-[8em] w-[8em] rounded-full bg-[radial-gradient(circle,rgba(255,190,110,0.55),transparent_65%)]" initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: [0.2, 1.6], opacity: [0, 1, 0] }} transition={{ delay, duration: 0.9, ease: 'easeOut' }} />
      {bits.map((b, i) => (
        <motion.span
          key={i}
          className="absolute rounded-[0.1em]"
          style={{ width: `${b.s}em`, height: `${b.s * 1.6}em`, background: b.c }}
          initial={{ x: 0, y: 0, opacity: 0, rotate: 0 }}
          animate={{ x: `${b.x}em`, y: [`0em`, `${b.y}em`, `${b.y + 3}em`], opacity: [0, 1, 0], rotate: b.r }}
          transition={{ delay, duration: 1.3, ease: [0.16, 1, 0.3, 1] }}
        />
      ))}
    </span>
  );
}

/** Le nom du dunkeur qui « claque » à l'écran. */
export function SlamName({ name, className = '' }: { name: string; className?: string }) {
  return (
    <motion.div key={name} className={className} initial={{ opacity: 0, scale: 1.6, filter: 'blur(14px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }} transition={{ type: 'spring', damping: 14, stiffness: 180 }}>
      {name}
    </motion.div>
  );
}

/** Compte de 0 jusqu'à la valeur (pour le total révélé). */
export function useCountUp(target: number | null, delayMs: number, instant: boolean) {
  const [v, setV] = useState(instant || target === null ? target ?? 0 : 0);
  useEffect(() => {
    if (target === null) return;
    if (instant) return setV(target);
    let raf = 0;
    const start = performance.now() + delayMs;
    const dur = 1100;
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - start) / dur));
      const e = 1 - Math.pow(1 - k, 3);
      setV(Math.round(target * e * 10) / 10);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, delayMs, instant]);
  return v;
}

/** Une carte de note : face cachée (« ? ») puis retournée. */
function NoteCard({ label, value, hidden, delay, instant, accent = false, sub }: { label: string; value: string; hidden: boolean; delay: number; instant: boolean; accent?: boolean; sub?: string }) {
  const front = accent ? 'bg-gradient-to-b from-flame to-[#7a2606] ring-flame-hot/60 text-chalk' : 'bg-gradient-to-b from-[#1b2547] to-night ring-white/15 text-chalk';
  return (
    <div className="flex flex-col items-center gap-[0.5em]">
      <div style={{ perspective: '40em' }}>
        <motion.div
          className="relative h-[7.4em] w-[5.6em]"
          style={{ transformStyle: 'preserve-3d' }}
          initial={{ rotateY: hidden || !instant ? 180 : 0 }}
          animate={{ rotateY: hidden ? 180 : 0 }}
          transition={{ delay: hidden || instant ? 0 : delay, duration: instant ? 0 : 0.75, ease: EASE }}
        >
          <div className={`absolute inset-0 grid place-items-center rounded-[0.7em] shadow-[0_0.8em_2em_-0.6em_rgba(0,0,0,0.9)] ring-[0.08em] [backface-visibility:hidden] ${front}`}>
            <span className="font-display text-[3.4em] leading-none tabular-nums">{value}</span>
          </div>
          <div className="absolute inset-0 grid place-items-center rounded-[0.7em] bg-[repeating-linear-gradient(135deg,#0f1730_0_0.5em,#121c3a_0.5em_1em)] ring-[0.08em] ring-amber/30 [backface-visibility:hidden] [transform:rotateY(180deg)]">
            <span className="font-display text-[2.6em] leading-none text-amber/70">?</span>
          </div>
        </motion.div>
      </div>
      <div className={`font-cond text-[0.95em] font-extrabold uppercase tracking-[0.18em] ${accent ? 'text-flame-hot' : 'text-chalk/60'}`}>{label}</div>
      {sub && <div className="-mt-[0.35em] font-cond text-[0.75em] font-bold uppercase tracking-wider text-chalk/40">{sub}</div>}
    </div>
  );
}

/**
 * Les juges + le public, puis le total.
 * `hidden` : cartes face cachée (les juges délibèrent). `instant` : tout de suite (page ouverte après coup).
 * `format` : combien de cartes avant les notes, et si le public vote (sa carte reste si un vote a compté).
 */
export function RevealBoard({ p, hidden = false, instant = false, showTotal = true, format = DUNK_FORMAT }: { p: DunkPassage; hidden?: boolean; instant?: boolean; showTotal?: boolean; format?: DunkFormat }) {
  const judges = p.judgeNotes ?? Array<number | null>(format.juges).fill(null);
  const withPublic = format.public || p.publicNote !== null;
  const step = 0.45;
  const publicDelay = 0.4 + judges.length * step + 0.5;
  const totalDelay = publicDelay + 0.9;
  const total = hidden ? null : dunkTotal(p);
  const shown = useCountUp(total, totalDelay * 1000, instant);
  return (
    <div className="flex flex-col items-center">
      <div className="flex items-start justify-center gap-[0.9em]">
        {judges.map((n, i) => (
          <NoteCard key={i} label={`Juge ${i + 1}`} value={fmtNote(n)} hidden={hidden || n === null} delay={0.4 + i * step} instant={instant} />
        ))}
        {withPublic && (
          <>
            <div className="mx-[0.2em] self-stretch w-[0.08em] bg-white/15" />
            <NoteCard label="Public" sub={p.publicVotes ? `${p.publicVotes} vote${p.publicVotes > 1 ? 's' : ''}` : 'aucun vote'} value={fmtNote(p.publicNote)} hidden={hidden} delay={publicDelay} instant={instant} accent />
          </>
        )}
      </div>
      {showTotal && !hidden && total !== null && (
        <motion.div className="relative mt-[1.4em] flex items-baseline gap-[0.4em]" initial={{ opacity: instant ? 1 : 0, y: instant ? 0 : 20, scale: instant ? 1 : 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: instant ? 0 : totalDelay, type: 'spring', damping: 13, stiffness: 170 }}>
          {/* gros dunk (un 10, ou 90 % du maximum) : la salle explose */}
          {!instant && ((p.judgeNotes ?? []).includes(10) || total >= dunkMax(p) * 0.9) && <Burst delay={totalDelay + 1.1} />}
          <span className="font-cond text-[1.3em] font-extrabold uppercase tracking-[0.3em] text-amber">Total</span>
          <span className="font-display text-[5.5em] leading-none tabular-nums text-chalk drop-shadow-[0_0_0.4em_rgba(247,168,35,0.45)]">{fmtNote(shown)}</span>
          <span className="font-display text-[2em] leading-none text-chalk/40">/ {dunkMax(p)}</span>
        </motion.div>
      )}
    </div>
  );
}

/** Le compte à rebours du vote, en anneau. */
export function CountdownRing({ left, total }: { left: number; total: number }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const k = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  const urgent = left <= 5;
  return (
    <div className="relative h-[10em] w-[10em]">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="6" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={urgent ? '#ff6b2c' : '#f7a823'} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - k)} style={{ transition: 'stroke-dashoffset 0.25s linear, stroke 0.3s' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <motion.span key={Math.ceil(left)} initial={{ scale: urgent ? 1.25 : 1.06, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.3 }} className={`font-display text-[4.6em] leading-none tabular-nums ${urgent ? 'text-flame-hot' : 'text-chalk'}`}>
          {Math.ceil(left)}
        </motion.span>
      </div>
    </div>
  );
}

/** Sans équipe (dunkeur invité, démo) : une couleur stable tirée du nom, pour distinguer les dunkeurs. */
const FACE_COLORS = ['#ee4f14', '#2357d8', '#0f8a7e', '#7c3aed', '#d4570f', '#0b84b8'];
const faceColor = (name: string) => FACE_COLORS[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % FACE_COLORS.length];
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('') || '?';

/** Photo, ou initiales aux couleurs de l'équipe. */
export function DunkerFace({ name, photo, team }: { name: string; photo: string | null; team?: Team }) {
  const [broken, setBroken] = useState(false);
  const ini = initials(name);
  return (
    <div className="relative h-[6em] w-[6em] shrink-0 overflow-hidden rounded-full ring-[0.2em] ring-amber/70" style={{ background: `radial-gradient(circle at 30% 25%, ${team?.color ?? faceColor(name)}, #05070f)` }}>
      {photo && !broken ? (
        <img src={photo} alt="" className="h-full w-full object-cover object-top" onError={() => setBroken(true)} />
      ) : (
        <span className={`grid h-full w-full place-items-center font-display leading-none text-chalk ${ini.length > 1 ? 'text-[2.5em]' : 'text-[3em]'}`}>{ini}</span>
      )}
    </div>
  );
}
