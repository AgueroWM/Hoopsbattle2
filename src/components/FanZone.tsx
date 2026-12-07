import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, Trophy, Check, Lock } from 'lucide-react';
import type { Match, Tournament } from '../data/types';
import { castPrediction, castVote, demoVotes, joinHype, myPrediction, myVote, predictionSplit, REACTIONS, type Reaction } from '../lib/fan';
import { Avatar, TeamLogo } from './ui';
import { vibrate } from '../lib/perf';
import { pct } from '../lib/format';
import { gameScore } from '../lib/stats';
import { supabase } from '../lib/supabase';

/* ------------------------------------------------------------------
   Réactions en direct : emojis qui s'envolent sur l'écran de tout le monde
------------------------------------------------------------------- */
export function HypeBar({ matchId, demo = false }: { matchId: number; demo?: boolean }) {
  const [floats, setFloats] = useState<{ id: number; r: Reaction; x: number; drift: number; mine: boolean }[]>([]);
  const [viewers, setViewers] = useState(0);
  const [heat, setHeat] = useState(0);
  const hits = useRef<number[]>([]);
  const api = useRef<ReturnType<typeof joinHype> | null>(null);
  const idc = useRef(0);

  useEffect(() => {
    api.current = joinHype(
      matchId,
      (r, mine) => {
        hits.current.push(Date.now());
        const id = ++idc.current;
        setFloats((f) => [...f.slice(-28), { id, r, x: 8 + Math.random() * 84, drift: (Math.random() - 0.5) * 120, mine }]);
        setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 2700);
      },
      setViewers,
    );
    const iv = setInterval(() => {
      const now = Date.now();
      hits.current = hits.current.filter((t) => now - t < 8000);
      setHeat(Math.min(100, hits.current.length * 4));
    }, 500);
    return () => {
      api.current?.leave();
      clearInterval(iv);
    };
  }, [matchId]);

  return (
    <div className="relative">
      <div className="pointer-events-none fixed inset-x-0 bottom-28 top-0 z-40 overflow-hidden md:bottom-10">
        {floats.map((f) => (
          <span key={f.id} className="absolute bottom-0 animate-float-up text-3xl md:text-4xl" style={{ left: `${f.x}%`, ['--drift' as string]: `${f.drift}px`, filter: f.mine ? 'drop-shadow(0 0 12px rgba(247,168,35,0.9))' : undefined }}>
            {f.r}
          </span>
        ))}
      </div>
      <div className="panel flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-cond text-sm font-bold uppercase tracking-widest text-chalk/70">
            <Eye size={16} className="text-amber" /> {supabase && !demo ? `${viewers.toLocaleString('fr-FR')} en ligne` : 'Démo · foule simulée'}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-cond text-xs font-bold uppercase tracking-widest text-chalk/50">Ambiance</span>
            <div className="h-2 w-28 overflow-hidden rounded-full bg-white/10">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-amber via-[#ff5a3d] to-crimson" animate={{ width: `${Math.max(6, heat)}%` }} transition={{ type: 'spring', damping: 20 }} />
            </div>
            {heat > 70 && <span className="text-sm">🔥</span>}
          </div>
        </div>
        <div className="grid grid-cols-6 gap-2">
          {REACTIONS.map((r) => (
            <button
              key={r}
              onClick={() => {
                vibrate(8);
                api.current?.send(r);
              }}
              className="grid aspect-square place-items-center rounded-2xl bg-white/5 text-2xl ring-1 ring-white/10 transition-transform hover:bg-white/10 active:scale-90 md:text-3xl"
              aria-label={`Réagir ${r}`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------
   Pronostic : qui gagne ? (ouvert jusqu'au coup d'envoi)
------------------------------------------------------------------- */
export function PredictionCard({ t, match }: { t: Tournament; match: Match }) {
  const [mine, setMine] = useState<number | null>(() => myPrediction(match.id));
  const [split, setSplit] = useState<Map<number, number>>(new Map());
  const [err, setErr] = useState<string | null>(null);
  const open = match.status === 'scheduled';
  const a = match.teamA ? t.teams.get(match.teamA) : null;
  const b = match.teamB ? t.teams.get(match.teamB) : null;

  useEffect(() => {
    predictionSplit(match.id).then(setSplit);
  }, [match.id, mine]);

  if (!a || !b) return null;
  const total = (split.get(a.id) || 0) + (split.get(b.id) || 0);
  const winner = match.status === 'finished' ? (match.scoreA > match.scoreB ? a.id : match.scoreB > match.scoreA ? b.id : null) : null;
  const showResult = !!mine || !open;

  const pick = async (teamId: number) => {
    setErr(null);
    vibrate(15);
    const r = await castPrediction(match.id, teamId);
    if (r.ok) setMine(teamId);
    else setErr(r.error || null);
  };

  return (
    <div className="panel p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <div className="eyebrow">Pronostic</div>
          <div className="font-display text-2xl">Qui gagne ?</div>
        </div>
        {!open && <Lock size={16} className="text-chalk/40" />}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[a, b].map((team) => {
          const share = total ? pct(split.get(team.id) || 0, total) : 0;
          const isMine = mine === team.id;
          return (
            <button key={team.id} disabled={!open || !!mine} onClick={() => pick(team.id)} className={`relative overflow-hidden rounded-2xl p-4 text-left ring-1 transition-all ${isMine ? 'ring-amber' : 'ring-white/10'} ${open && !mine ? 'hover:ring-white/40 active:scale-[0.98]' : ''}`}>
              {showResult && <motion.div className="absolute inset-y-0 left-0 opacity-25" style={{ background: team.color }} initial={{ width: 0 }} animate={{ width: `${share}%` }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }} />}
              <div className="relative flex items-center gap-3">
                <TeamLogo team={team} size={40} />
                <div className="min-w-0">
                  <div className="truncate font-cond text-lg font-extrabold uppercase leading-tight">{team.name}</div>
                  {showResult && <div className="font-display text-2xl text-amber">{share}%</div>}
                </div>
              </div>
              {isMine && <Check size={16} className="absolute right-3 top-3 text-amber" />}
              {winner === team.id && <Trophy size={16} className="absolute bottom-3 right-3 text-amber" />}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted">
        {err ?? (mine ? (winner ? (mine === winner ? 'Bien vu ! Pronostic gagnant ✅' : 'Raté cette fois… 😅') : 'Pronostic enregistré. Résultat au coup de sifflet final.') : open ? 'Un pronostic par appareil, jusqu’au coup d’envoi.' : 'Pronostics fermés.')}
        {total > 0 && ` · ${total.toLocaleString('fr-FR')} pronostic${total > 1 ? 's' : ''}`}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------
   Vote MVP du match (fan vote) — résultats en temps réel
------------------------------------------------------------------- */
export function MvpVote({ t, match }: { t: Tournament; match: Match }) {
  const [mine, setMine] = useState<number | null>(() => myVote(match.id));
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const candidates = useMemo(() => {
    const lines = t.stats.filter((s) => s.matchId === match.id);
    if (lines.length) return [...lines].sort((x, y) => gameScore(y) - gameScore(x)).slice(0, 6).map((l) => ({ player: t.players.get(l.playerId)!, line: l })).filter((c) => c.player);
    // avant le match : tout l'effectif
    return [...t.players.values()].filter((p) => p.teamId === match.teamA || p.teamId === match.teamB).slice(0, 10).map((player) => ({ player, line: null }));
  }, [t, match]);

  const counts = useMemo(() => {
    if (t.source === 'demo') return demoVotes(match.id);
    const m = new Map<number, number>();
    t.votes.filter((v) => v.matchId === match.id && v.category === 'mvp').forEach((v) => m.set(v.playerId, (m.get(v.playerId) || 0) + v.total));
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, match.id, tick]);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const closed = match.status === 'scheduled';

  // un seul envoi à la fois : dix appuis rapides = un seul vote (la base refuse aussi tout doublon par appareil)
  const sending = useRef(false);
  const vote = async (pid: number) => {
    if (sending.current || mine) return;
    sending.current = true;
    setErr(null);
    vibrate(20);
    setMine(pid); // le choix s'affiche tout de suite, les boutons se verrouillent
    const r = await castVote(match.id, pid);
    sending.current = false;
    if (r.ok) setTick((x) => x + 1);
    else if (/déjà voté/.test(r.error || '')) setMine(myVote(match.id) ?? pid);
    else {
      setMine(null);
      setErr(r.error || null);
    }
  };

  return (
    <div className="panel p-5">
      <div className="mb-4 flex items-end justify-between">
        <div>
          <div className="eyebrow">Vote du public</div>
          <div className="font-display text-2xl">MVP du match</div>
        </div>
        <div className="font-cond text-xs font-bold uppercase tracking-widest text-chalk/50">{total.toLocaleString('fr-FR')} votes</div>
      </div>
      {closed ? (
        <p className="text-sm text-muted">Le vote ouvre au coup d’envoi.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {candidates.map(({ player, line }) => {
            const team = player.teamId ? t.teams.get(player.teamId) : null;
            const share = total ? pct(counts.get(player.id) || 0, total) : 0;
            const isMine = mine === player.id;
            return (
              <button key={player.id} disabled={!!mine} onClick={() => vote(player.id)} className={`relative flex items-center gap-3 overflow-hidden rounded-xl p-2.5 text-left ring-1 transition ${isMine ? 'ring-amber' : 'ring-white/10'} ${!mine ? 'hover:bg-white/5 active:scale-[0.99]' : ''}`}>
                {mine && <motion.div className="absolute inset-y-0 left-0 bg-amber/15" initial={{ width: 0 }} animate={{ width: `${share}%` }} transition={{ duration: 0.9 }} />}
                <Avatar src={player.avatar} name={player.name} size={40} color={team?.color} />
                <div className="relative min-w-0 flex-1">
                  <div className="truncate font-cond text-base font-extrabold uppercase">{player.name}</div>
                  <div className="truncate text-xs text-muted">{line ? `${line.pts} pts · ${line.reb} reb · ${line.ast} pd` : team?.name}</div>
                </div>
                <div className="relative font-display text-xl">{mine ? `${share}%` : <span className="font-cond text-xs font-bold uppercase tracking-widest text-amber">Voter</span>}</div>
              </button>
            );
          })}
        </div>
      )}
      <AnimatePresence>{err && <motion.p className="mt-3 text-xs text-crimson-hot" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{err}</motion.p>}</AnimatePresence>
      {mine && !err && <p className="mt-3 text-xs text-muted">Merci ! Ton vote compte pour le trophée « MVP du public ».</p>}
    </div>
  );
}
