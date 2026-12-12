import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { Match, Play, StatLine, Team, Tournament } from '../data/types';
import { periodLabel } from '../lib/format';
import { Avatar } from './ui';

/* ------------------------------------------------------------------
   Momentum : écart au score au fil des actions
------------------------------------------------------------------- */
export function Momentum({ plays, a, b, height = 140 }: { plays: Play[]; a?: Team | null; b?: Team | null; height?: number }) {
  const scoring = plays.filter((p) => p.points > 0);
  if (scoring.length < 2) return null;
  const diffs = [0, ...scoring.map((p) => p.scoreA - p.scoreB)];
  const max = Math.max(6, ...diffs.map(Math.abs));
  const W = 600;
  const H = height;
  const x = (i: number) => (i / (diffs.length - 1)) * W;
  const y = (d: number) => H / 2 - (d / max) * (H / 2 - 8);
  const path = diffs.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d).toFixed(1)}`).join(' ');
  const area = `${path} L${W},${H / 2} L0,${H / 2} Z`;
  const lead = diffs[diffs.length - 1];
  const ca = a?.color ?? '#2f6bff';
  const cb = b?.color ?? '#f7a823';
  return (
    <div className="panel p-4">
      <div className="mb-2 flex items-center justify-between font-cond text-xs font-bold uppercase tracking-widest">
        <span style={{ color: ca }}>{a?.name}</span>
        <span className="text-chalk/50">Momentum</span>
        <span style={{ color: cb }}>{b?.name}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" preserveAspectRatio="none" role="img" aria-label={`Écart au score, dernier écart ${lead}`}>
        <defs>
          <linearGradient id="mom" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={ca} stopOpacity="0.55" />
            <stop offset="50%" stopColor={ca} stopOpacity="0" />
            <stop offset="50%" stopColor={cb} stopOpacity="0" />
            <stop offset="100%" stopColor={cb} stopOpacity="0.55" />
          </linearGradient>
        </defs>
        <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="rgba(255,255,255,0.15)" strokeDasharray="4 6" />
        <motion.path d={area} fill="url(#mom)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} />
        <motion.path d={path} fill="none" stroke="#f4f1ea" strokeWidth="2.5" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2 }} />
        <circle cx={x(diffs.length - 1)} cy={y(lead)} r="5" fill="#f7a823" />
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------
   Fil du match (play-by-play) : les 3 dernières actions, tout l'historique d'un geste.
   Les tirs ratés n'y figurent pas (ils comptent seulement sur la feuille de match).
------------------------------------------------------------------- */
const KIND: Record<string, { label: string; icon: string }> = {
  ft: { label: 'Lancer franc réussi', icon: '🎯' },
  fg2: { label: 'Panier à 2 points', icon: '🏀' },
  fg3: { label: 'PANIER À 3 POINTS', icon: '💧' },
  reb: { label: 'Rebond', icon: '🧱' },
  ast: { label: 'Passe décisive', icon: '🤝' },
  stl: { label: 'Interception', icon: '🕵️' },
  blk: { label: 'CONTRE', icon: '🚫' },
  foul: { label: 'Faute', icon: '🟨' },
  tov: { label: 'Balle perdue', icon: '↩️' },
  timeout: { label: 'Temps mort', icon: '⏸️' },
  period: { label: 'Changement de période', icon: '⏱️' },
  note: { label: '', icon: '📣' },
};

export function PlayByPlay({ t, plays, match, show = 3 }: { t: Tournament; plays: Play[]; match: Match; show?: number }) {
  const [open, setOpen] = useState(false);
  const all = plays.filter((p) => !p.kind.endsWith('_miss')).reverse();
  const list = open ? all : all.slice(0, show);
  if (!all.length) return <div className="panel p-6 text-center text-sm text-muted">Le fil du match démarre au coup d’envoi.</div>;
  return (
    <div className="flex flex-col gap-1.5">
      <AnimatePresence initial={false}>
        {list.map((p) => {
          const player = p.playerId ? t.players.get(p.playerId) : null;
          const team = p.teamId ? t.teams.get(p.teamId) : null;
          const k = KIND[p.kind] ?? KIND.note;
          const big = p.kind === 'fg3' || p.kind === 'blk';
          const sideA = p.teamId === match.teamA;
          return (
            <motion.div key={p.id} layout initial={{ opacity: 0, y: -16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${big ? 'bg-gradient-to-r from-amber/15 to-transparent ring-1 ring-amber/30' : 'bg-white/[0.03]'}`}>
              <span className="w-12 shrink-0 font-cond text-[11px] font-bold uppercase text-chalk/40">{periodLabel(p.period, match.regulationPeriods)}</span>
              <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: team?.color ?? '#475569' }} />
              {player ? <Avatar src={player.avatar} name={player.name} size={32} color={team?.color} /> : <span className="w-8 text-center text-lg">{k.icon}</span>}
              <div className="min-w-0 flex-1">
                <div className={`truncate font-cond font-extrabold uppercase ${big ? 'text-amber' : ''}`}>
                  {player ? `${k.icon} ` : ''}{p.kind === 'note' ? p.note : k.label}
                </div>
                <div className="truncate text-xs text-muted">{player ? `${player.name}${player.number !== null ? ` #${player.number}` : ''}` : team?.name}</div>
              </div>
              {p.points > 0 && (
                <div className="text-right">
                  <div className="font-cond text-sm font-extrabold text-win">+{p.points}</div>
                  <div className="stat-num text-lg">
                    <span className={sideA ? 'text-chalk' : 'text-chalk/50'}>{p.scoreA}</span>
                    <span className="text-chalk/30">-</span>
                    <span className={!sideA ? 'text-chalk' : 'text-chalk/50'}>{p.scoreB}</span>
                  </div>
                </div>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
      {all.length > show && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-white/[0.04] px-4 py-2.5 font-cond text-sm font-bold uppercase tracking-wide text-chalk/80 ring-1 ring-white/10 hover:bg-white/[0.08]"
        >
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          {open ? `Réduire aux ${show} dernières actions` : `Voir tout l’historique (${all.length} actions)`}
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------
   Duel d'équipes (barres comparatives)
------------------------------------------------------------------- */
export function TeamDuel({ lines, match, a, b }: { lines: StatLine[]; match: Match; a?: Team | null; b?: Team | null }) {
  const sum = (teamId: number | null, k: keyof StatLine) => lines.filter((l) => l.teamId === teamId).reduce((s, l) => s + (l[k] as number), 0);
  const rows: [string, keyof StatLine][] = [
    ['Rebonds', 'reb'],
    ['Passes', 'ast'],
    ['Interceptions', 'stl'],
    ['Contres', 'blk'],
    ['Tirs à 3 pts', 'fg3m'],
    ['Lancers francs', 'ftm'],
    ['Fautes', 'fouls'],
  ];
  return (
    <div className="panel flex flex-col gap-4 p-5">
      {rows.map(([label, k]) => {
        const va = sum(match.teamA, k);
        const vb = sum(match.teamB, k);
        const tot = va + vb || 1;
        return (
          <div key={label}>
            <div className="mb-1.5 flex items-center justify-between font-cond text-sm font-bold uppercase">
              <span className={`stat-num text-2xl ${va > vb ? 'text-chalk' : 'text-chalk/50'}`}>{va}</span>
              <span className="tracking-widest text-chalk/50">{label}</span>
              <span className={`stat-num text-2xl ${vb > va ? 'text-chalk' : 'text-chalk/50'}`}>{vb}</span>
            </div>
            <div className="flex h-2 gap-1 overflow-hidden rounded-full">
              <motion.div className="h-full rounded-l-full" style={{ background: a?.color }} initial={{ width: 0 }} whileInView={{ width: `${(va / tot) * 100}%` }} viewport={{ once: true }} transition={{ duration: 0.9 }} />
              <motion.div className="h-full flex-1 rounded-r-full" style={{ background: b?.color, opacity: 0.9 }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
