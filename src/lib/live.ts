import { useEffect, useMemo, useRef, useState } from 'react';
import type { Match, Play, Tournament } from '../data/types';
import { EVENT } from '../config/event';
import { currentLive, currentUpcoming } from './edition';
import { finalOf } from './stats';
import { buildScript, simState } from './sim';

/**
 * Rejoue un match terminé comme s'il était en direct (démo).
 * Renvoie un Tournament "vu à l'instant T" + les commandes de lecture.
 */
export function useReplay(t: Tournament, enabled: boolean, opts: { loop?: boolean; matchId?: number } = {}) {
  const match = useMemo(
    () => (enabled ? (opts.matchId ? t.matches.find((m) => m.id === opts.matchId) : null) ?? finalOf(t, EVENT.currentEdition - 1) ?? t.matches.filter((m) => m.status === 'finished').slice(-1)[0] ?? null : null),
    [t, enabled, opts.matchId],
  );
  const script = useMemo(() => (match ? buildScript(t, match.id) : null), [t, match]);
  const [step, setStep] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!script || paused) return;
    if (step >= script.events.length) {
      if (!opts.loop) return;
      const tm = setTimeout(() => setStep(0), 12000); // l'écran géant tourne en boucle
      return () => clearTimeout(tm);
    }
    const delay = (step === 0 ? 1500 : 650 + Math.random() * 900) / speed;
    const tm = setTimeout(() => setStep((s) => s + 1), delay);
    return () => clearTimeout(tm);
  }, [script, step, speed, paused, opts.loop]);

  const view = useMemo(() => (script ? simState(t, script, step) : t), [t, script, step]);
  return { match, view, step, total: script?.events.length ?? 0, speed, setSpeed, paused, setPaused, restart: () => setStep(0) };
}

/** Choisit le match à afficher : demandé > en direct > prochain > dernier terminé. */
export function pickMatch(t: Tournament, wanted?: number | null): { match: Match | null; mode: 'live' | 'next' | 'last' | 'none' } {
  if (wanted) {
    const m = t.matches.find((x) => x.id === wanted) ?? null;
    return { match: m, mode: m?.status === 'live' ? 'live' : m?.status === 'scheduled' ? 'next' : m ? 'last' : 'none' };
  }
  const live = currentLive(t);
  if (live) return { match: live, mode: 'live' };
  const next = currentUpcoming(t)[0];
  const last = [...t.matches].reverse().find((m) => m.editionId === EVENT.currentEdition && m.status === 'finished') ?? null;
  // un match fini il y a moins de 2 h reste à l'écran (résultat + MVP), sinon on annonce le suivant
  if (last && Date.now() - +new Date(last.start) < 4 * 3600e3) return { match: last, mode: 'last' };
  if (next) return { match: next, mode: 'next' };
  return { match: null, mode: 'none' };
}

export type BigPlayKind = 'fg3' | 'blk' | 'stl' | 'run';

/** Détecte les actions marquantes (3 pts, contre, interception) pour déclencher les bandeaux. */
export function useBigPlay(plays: Play[], enabled: boolean, ms = 1500) {
  const [big, setBig] = useState<Play | null>(null);
  const lastId = useRef<number | null>(null);
  // le minuteur vit à part : une action ordinaire qui suit ne doit pas l'annuler (sinon le bandeau restait affiché)
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const last = plays[plays.length - 1];
    if (!last) {
      lastId.current = null;
      return;
    }
    if (last.id === lastId.current) return;
    const first = lastId.current === null;
    lastId.current = last.id;
    if (first && !enabled) return; // pas de bandeau sur l'historique au chargement
    if (last.kind === 'fg3' || last.kind === 'blk' || last.kind === 'stl') {
      setBig(last);
      clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setBig(null), ms);
    }
  }, [plays, enabled, ms]);
  return big;
}

export const BIG_LABEL: Record<string, string> = { fg3: '3 POINTS !', blk: 'CONTRE !', stl: 'INTERCEPTION !' };

/** Adresse courte et lisible pour les QR codes / écrans (hoopscg.com/live). */
export function publicUrl(path: string) {
  const base = location.hostname === 'localhost' || /^\d+\./.test(location.hostname) ? location.origin : EVENT.siteUrl;
  return base.replace(/\/$/, '') + path;
}
export const prettyUrl = (path: string) => publicUrl(path).replace(/^https?:\/\/(www\.)?/, '');
