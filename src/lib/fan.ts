import { supabase } from './supabase';
import { deviceId, getLocal, setLocal } from './device';

/* ------------------------------------------------------------------
   Interactions fans : votes MVP, pronostics, réactions en direct.
   En mode démo, tout est stocké localement pour pouvoir tester.
------------------------------------------------------------------- */

export type VoteCategory = 'mvp';

const voteKey = (matchId: number, cat: VoteCategory) => `hb_vote_${matchId}_${cat}`;
const predKey = (matchId: number) => `hb_pred_${matchId}`;

export const myVote = (matchId: number, cat: VoteCategory = 'mvp') => getLocal<number | null>(voteKey(matchId, cat), null);
export const myPrediction = (matchId: number) => getLocal<number | null>(predKey(matchId), null);

export async function castVote(matchId: number, playerId: number, cat: VoteCategory = 'mvp'): Promise<{ ok: boolean; error?: string }> {
  const device = deviceId();
  if (!device) return { ok: false, error: 'Autorise le stockage sur cet appareil pour voter.' };
  if (myVote(matchId, cat)) return { ok: false, error: 'Tu as déjà voté pour ce match.' };
  if (supabase) {
    const { error } = await supabase.rpc('cast_vote', { p_match_id: matchId, p_player_id: playerId, p_category: cat, p_device: device });
    if (error) {
      if (/already|duplicate|unique/i.test(error.message)) {
        setLocal(voteKey(matchId, cat), playerId);
        return { ok: false, error: 'Tu as déjà voté pour ce match.' };
      }
      return { ok: false, error: /closed|ferm/i.test(error.message) ? 'Les votes sont fermés.' : 'Vote impossible, réessaie.' };
    }
  } else {
    const local = getLocal<Record<string, number>>('hb_demo_votes', {});
    local[`${matchId}:${playerId}`] = (local[`${matchId}:${playerId}`] || 0) + 1;
    setLocal('hb_demo_votes', local);
  }
  setLocal(voteKey(matchId, cat), playerId);
  return { ok: true };
}

export function demoVotes(matchId: number): Map<number, number> {
  const local = getLocal<Record<string, number>>('hb_demo_votes', {});
  const m = new Map<number, number>();
  for (const [k, v] of Object.entries(local)) {
    const [mid, pid] = k.split(':').map(Number);
    if (mid === matchId) m.set(pid, v);
  }
  return m;
}

export async function castPrediction(matchId: number, teamId: number): Promise<{ ok: boolean; error?: string }> {
  const device = deviceId();
  if (!device) return { ok: false, error: 'Autorise le stockage sur cet appareil pour pronostiquer.' };
  if (myPrediction(matchId)) return { ok: false, error: 'Pronostic déjà enregistré.' };
  if (supabase) {
    const { error } = await supabase.rpc('cast_prediction', { p_match_id: matchId, p_team_id: teamId, p_device: device });
    if (error) return { ok: false, error: /closed|ferm/i.test(error.message) ? 'Pronostics fermés : le match a commencé.' : 'Pronostic impossible, réessaie.' };
  }
  setLocal(predKey(matchId), teamId);
  return { ok: true };
}

export async function predictionSplit(matchId: number): Promise<Map<number, number>> {
  const m = new Map<number, number>();
  if (supabase) {
    const { data } = await supabase.from('prediction_counts').select('*').eq('match_id', matchId);
    (data || []).forEach((r: { team_id: number; total: number }) => m.set(Number(r.team_id), Number(r.total)));
  } else {
    const mine = myPrediction(matchId);
    if (mine) m.set(mine, 1);
  }
  return m;
}

/** Bilan des pronostics de l'appareil (pour le badge "Pronostiqueur"). */
export function predictionRecord(results: { matchId: number; winner: number | null }[]) {
  let good = 0;
  let total = 0;
  for (const r of results) {
    const p = myPrediction(r.matchId);
    if (!p || !r.winner) continue;
    total++;
    if (p === r.winner) good++;
  }
  return { good, total };
}

/* ------------------------------------------------------------------
   Réactions en direct (Supabase Realtime broadcast + presence)
   Rien n'est écrit en base : zéro coût, latence ~100 ms.
------------------------------------------------------------------- */

export const REACTIONS = ['🔥', '🏀', '💪', '😱', '👏', '🇨🇬'] as const;
export type Reaction = (typeof REACTIONS)[number];

export function joinHype(matchId: number, onReaction: (r: Reaction, mine: boolean) => void, onViewers: (n: number) => void) {
  if (!supabase) {
    // démo : une foule simulée
    let n = 180 + Math.floor(Math.random() * 120);
    onViewers(n);
    const iv = window.setInterval(() => {
      if (Math.random() < 0.55) onReaction(REACTIONS[Math.floor(Math.random() * REACTIONS.length)], false);
      if (Math.random() < 0.1) onViewers((n += Math.round((Math.random() - 0.4) * 9)));
    }, 380);
    return { send: (r: Reaction) => onReaction(r, true), leave: () => clearInterval(iv) };
  }
  const me = deviceId() || undefined;
  const ch = supabase.channel(`hype:${matchId}`, { config: { broadcast: { self: false }, presence: { key: me } } });
  ch.on('broadcast', { event: 'react' }, ({ payload }) => onReaction(payload.r as Reaction, false))
    .on('presence', { event: 'sync' }, () => onViewers(Object.keys(ch.presenceState()).length))
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') await ch.track({ at: Date.now() });
    });
  let last = 0;
  return {
    send: (r: Reaction) => {
      onReaction(r, true);
      const now = Date.now();
      if (now - last < 120) return; // anti-spam
      last = now;
      ch.send({ type: 'broadcast', event: 'react', payload: { r } });
    },
    leave: () => supabase?.removeChannel(ch),
  };
}
