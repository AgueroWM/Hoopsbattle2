import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import QRCode from 'qrcode';
import type { Match, Play, Team, Tournament } from '../data/types';
import { joinHype, type Reaction } from '../lib/fan';
import { periodLabel, fmtTime } from '../lib/format';
import { BIG_LABEL } from '../lib/live';

/* ------------------------------------------------------------------
   Composants "télé" : partagés par le Live Center, l'écran géant
   (/ecran) et l'incrustation YouTube (/overlay).
------------------------------------------------------------------- */

/** QR code net, rendu en SVG (aucune requête externe). */
export function QrCode({ value, size = 180, className = '' }: { value: string; size?: number; className?: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    QRCode.toString(value, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#05070f', light: '#ffffff' } }).then(setSvg);
  }, [value]);
  return (
    <div className={`rounded-2xl bg-white p-3 ${className}`} style={{ width: size, height: size }}>
      <div className="h-full w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
    </div>
  );
}

/** Pastilles de fautes d'équipe (5 = bonus adverse). */
export function FoulPips({ n, align = 'start', className = '' }: { n: number; align?: 'start' | 'end'; className?: string }) {
  return (
    <div className={`flex gap-1 ${align === 'end' ? 'justify-end' : ''} ${className}`} aria-label={`${n} fautes d'équipe`}>
      {Array.from({ length: 5 }).map((_, k) => (
        <span key={k} className={`h-[0.35em] w-[0.9em] rounded-full ${k < n ? (n >= 5 ? 'bg-crimson-hot' : 'bg-amber') : 'bg-white/15'}`} />
      ))}
    </div>
  );
}

/**
 * Bandeau de score façon diffusion NBA.
 * Taille pilotée par font-size : <ScoreBug className="text-[28px]" />.
 */
export function ScoreBug({ t, m, className = '' }: { t: Tournament; m: Match; className?: string }) {
  const a = t.teams.get(m.teamA ?? -1);
  const b = t.teams.get(m.teamB ?? -1);
  const status = m.status === 'live' ? periodLabel(m.period, m.regulationPeriods) : m.status === 'finished' ? 'Final' : fmtTime(m.start);
  const side = (team: Team | undefined, score: number, fouls: number, lead: boolean) => (
    <div className="flex items-stretch">
      <div className="w-[0.28em]" style={{ background: team?.color ?? '#555' }} />
      <div className="flex items-center bg-ink px-[0.6em]">
        <div className="flex flex-col justify-center">
          <span className="font-display text-[1em] leading-none tracking-wide">{team?.short ?? '—'}</span>
          <FoulPips n={fouls} className="mt-[0.2em] text-[0.5em]" />
        </div>
      </div>
      <div className={`relative grid min-w-[2.3em] place-items-center overflow-hidden bg-[#121828] px-[0.35em] font-display text-[1.45em] leading-none tabular-nums ${lead ? 'text-chalk' : 'text-chalk/75'}`}>
        <motion.span key={score} className="absolute inset-0 bg-amber" initial={{ opacity: 0.95 }} animate={{ opacity: 0 }} transition={{ duration: 1.2 }} />
        <span className="relative">{score}</span>
      </div>
    </div>
  );
  return (
    <div className={`inline-flex items-stretch overflow-hidden rounded-[0.4em] shadow-[0_0.6em_1.6em_-0.4em_rgba(0,0,0,0.8)] ring-1 ring-white/10 ${className}`}>
      <div className="grid place-items-center bg-crimson px-[0.5em]">
        <span className="font-display text-[0.7em] leading-[0.9] tracking-wide">
          HOOPS
          <br />
          BATTLE
        </span>
      </div>
      {side(a, m.scoreA, m.foulsA, m.scoreA > m.scoreB)}
      <div className="w-px bg-white/10" />
      {side(b, m.scoreB, m.foulsB, m.scoreB > m.scoreA)}
      <div className="flex items-center gap-[0.35em] bg-amber px-[0.6em] font-cond text-[0.62em] font-extrabold uppercase tracking-[0.12em] text-ink">
        {m.status === 'live' && <span className="h-[0.55em] w-[0.55em] animate-pulse rounded-full bg-crimson" />}
        {status}
      </div>
    </div>
  );
}

/** Pluie de réactions : ce que les téléphones envoient s'envole sur l'écran. */
export function ReactionRain({ matchId, onViewers, onReact, max = 40, sizeClass = 'text-5xl' }: { matchId: number; onViewers?: (n: number) => void; onReact?: (r: Reaction) => void; max?: number; sizeClass?: string }) {
  const [floats, setFloats] = useState<{ id: number; r: Reaction; x: number; drift: number }[]>([]);
  const idc = useRef(0);
  const viewersCb = useRef(onViewers);
  viewersCb.current = onViewers;
  const reactCb = useRef(onReact);
  reactCb.current = onReact;
  useEffect(() => {
    const api = joinHype(
      matchId,
      (r) => {
        reactCb.current?.(r);
        const id = ++idc.current;
        setFloats((f) => [...f.slice(-max), { id, r, x: 4 + Math.random() * 92, drift: (Math.random() - 0.5) * 160 }]);
        setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 2700);
      },
      (n) => viewersCb.current?.(n),
    );
    return () => api.leave();
  }, [matchId, max]);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {floats.map((f) => (
        <span key={f.id} className={`absolute bottom-0 animate-float-up ${sizeClass}`} style={{ left: `${f.x}%`, ['--drift' as string]: `${f.drift}px` }}>
          {f.r}
        </span>
      ))}
    </div>
  );
}

/** Grand bandeau diagonal pour les actions marquantes. */
export function BigPlayBanner({ t, p, fixed = true, scale = 1 }: { t: Tournament; p: Play; fixed?: boolean; scale?: number }) {
  const player = p.playerId ? t.players.get(p.playerId) : null;
  const team = p.teamId ? t.teams.get(p.teamId) : null;
  return (
    <motion.div className={`pointer-events-none ${fixed ? 'fixed' : 'absolute'} inset-x-0 top-1/3 z-[60] flex justify-center overflow-hidden`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }} transition={{ duration: 0.15 }}>
      {/* ça claque et ça repart : entrée 0,25 s, sortie 0,2 s */}
      <motion.div
        className="relative w-[140%] -rotate-6 py-6 text-center shadow-[0_30px_80px_-20px_black]"
        style={{ background: `linear-gradient(90deg, transparent, ${team?.color ?? '#e0185a'} 15%, #e0185a 50%, #f7a823 85%, transparent)`, fontSize: `${scale}rem` }}
        initial={{ x: '-100%' }}
        animate={{ x: '0%', transition: { duration: 0.25, ease: [0.16, 1, 0.3, 1] } }}
        exit={{ x: '100%', transition: { duration: 0.2, ease: [0.7, 0, 0.84, 0] } }}
      >
        <motion.div className="font-display text-[3.75em] leading-none text-white drop-shadow-[0_4px_0_rgba(0,0,0,0.35)] md:text-[8em]" initial={{ scale: 0.7 }} animate={{ scale: [0.7, 1.1, 1] }} transition={{ duration: 0.3, delay: 0.08 }}>
          {BIG_LABEL[p.kind]}
        </motion.div>
        {player && (
          <div className="mt-2 font-cond text-[1.25em] font-extrabold uppercase tracking-[0.3em] text-ink md:text-[1.6em]">
            {player.name} {player.number !== null && `#${player.number}`} {team && <span className="opacity-60">· {team.name}</span>}
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}
