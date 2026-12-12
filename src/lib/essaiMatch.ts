import type { Tournament } from '../data/types';
import { getLocal, setLocal } from './device';
import { saveMatch } from '../admin/api';

/* ------------------------------------------------------------------
   CONSOLE DE MATCH EN MODE ESSAI : la même console que le jour J,
   mais la « base » est ce navigateur. Les fonctions ci-dessous imitent
   celles de Supabase (record_play, undo_last_play, update_play,
   delete_play, finish_match) avec les mêmes refus, pour que l'essai
   ressemble exactement au vrai. Rien n'est jamais envoyé.
------------------------------------------------------------------- */

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
type Res = { data: any; error: { code?: string; message: string } | null };

export const ESSAI_PLAYS_KEY = 'hb_essai_plays';
const PTS: Record<string, number> = { ft: 1, fg2: 2, fg3: 3 };

export const essaiPlays = (): Row[] => getLocal<Row[]>(ESSAI_PLAYS_KEY, []);
function save(rows: Row[]) {
  setLocal(ESSAI_PLAYS_KEY, rows);
  window.dispatchEvent(new Event('hb-admin-change'));
}
export function resetEssaiPlays() {
  try {
    localStorage.removeItem(ESSAI_PLAYS_KEY);
  } catch {
    /* rien */
  }
}

const ok = (data: unknown = null): Res => ({ data, error: null });
const refus = (message: string): Res => ({ data: null, error: { code: 'P0001', message } });

/** Applique les actions d'essai aux données : score, fautes d'équipe, feuille de stats, journal. */
export function applyEssaiPlays<T extends { matches: Row[]; player_stats: Row[]; plays?: Row[] }>(raw: T): T {
  const rows = essaiPlays();
  if (!rows.length) return raw;
  const byMatch = new Map<number, Row[]>();
  for (const r of [...rows].sort((a, b) => a.id - b.id)) byMatch.set(r.match_id, [...(byMatch.get(r.match_id) || []), r]);
  const plays: Row[] = (raw.plays || []).filter((p) => !byMatch.has(Number(p.match_id)));
  const stats: Row[] = raw.player_stats.filter((s) => !byMatch.has(Number(s.match_id)));
  const matches = raw.matches.map((m) => {
    const list = byMatch.get(Number(m.id));
    if (!list) return m;
    let a = 0;
    let b = 0;
    const lines = new Map<number, Row>();
    const period = Math.max(1, Number(String(m.quarter ?? 1).replace(/\D/g, '')) || 1);
    let foulsA = 0;
    let foulsB = 0;
    for (const p of list) {
      const isA = p.team_id === m.team_a_id;
      if (isA) a += p.points;
      else b += p.points;
      plays.push({ ...p, score_a: a, score_b: b });
      if (p.kind === 'foul' && p.period === period) isA ? foulsA++ : foulsB++;
      if (!p.player_id) continue;
      const l = lines.get(p.player_id) ?? { match_id: m.id, team_id: p.team_id, player_id: p.player_id, points: 0, rebounds_total: 0, assists: 0, steals: 0, blocks: 0, fouls: 0, points_1_made: 0, points_2_made: 0, points_3_made: 0, points_1_missed: 0, points_2_missed: 0, points_3_missed: 0 };
      l.points += p.points;
      if (p.kind === 'reb') l.rebounds_total++;
      if (p.kind === 'ast') l.assists++;
      if (p.kind === 'stl') l.steals++;
      if (p.kind === 'blk') l.blocks++;
      if (p.kind === 'foul') l.fouls++;
      if (p.kind === 'ft') l.points_1_made++;
      if (p.kind === 'fg2') l.points_2_made++;
      if (p.kind === 'fg3') l.points_3_made++;
      if (p.kind === 'ft_miss') l.points_1_missed++;
      if (p.kind === 'fg2_miss') l.points_2_missed++;
      if (p.kind === 'fg3_miss') l.points_3_missed++;
      lines.set(p.player_id, l);
    }
    stats.push(...lines.values());
    return { ...m, score_team_a: a, score_team_b: b, team_a_fouls: foulsA, team_b_fouls: foulsB };
  });
  return { ...raw, matches, player_stats: stats, plays };
}

/** Même interface que supabase.rpc(…), pour la console en mode essai. */
export async function essaiRpc(name: string, args: Record<string, any>, t: Tournament | null): Promise<Res> {
  const rows = essaiPlays();
  switch (name) {
    case 'record_play': {
      if (rows.some((r) => r.client_id === args.p_client_id)) return ok(); // renvoi : déjà compté
      const m = t?.matches.find((x) => x.id === args.p_match_id);
      if (!m) return refus('unknown_match');
      if (m.editionId !== 2 && m.id < 1000) return refus('archive_match');
      if (args.p_team_id !== m.teamA && args.p_team_id !== m.teamB) return refus('team_not_in_match');
      if (args.p_player_id && t?.players.get(args.p_player_id)?.teamId !== args.p_team_id) return refus('player_not_in_team');
      const id = Math.max(9_000_000, ...rows.map((r) => r.id)) + 1;
      save([...rows, { id, match_id: m.id, team_id: args.p_team_id, player_id: args.p_player_id ?? null, kind: args.p_kind, points: PTS[args.p_kind] ?? 0, period: args.p_period ?? m.period ?? 1, client_id: args.p_client_id, created_at: new Date().toISOString(), note: null }]);
      return ok();
    }
    case 'undo_last_play': {
      const own = rows.filter((r) => r.match_id === args.p_match_id);
      const target = args.p_client_id ? own.find((r) => r.client_id === args.p_client_id) : own.at(-1);
      if (!target) return ok(null);
      save(rows.filter((r) => r !== target));
      return ok(target.id);
    }
    case 'delete_play': {
      if (!rows.some((r) => r.id === args.p_play_id)) return refus('Cette action ne vient pas de l’essai : elle ne peut pas être supprimée ici.');
      save(rows.filter((r) => r.id !== args.p_play_id));
      return ok();
    }
    case 'update_play': {
      const r = rows.find((x) => x.id === args.p_play_id);
      if (!r) return refus('Cette action ne vient pas de l’essai : elle ne peut pas être corrigée ici.');
      if (args.p_player_id && t?.players.get(args.p_player_id)?.teamId !== r.team_id) return refus('player_not_in_team');
      save(rows.map((x) => (x === r ? { ...x, player_id: args.p_player_id ?? null, kind: args.p_kind, points: PTS[args.p_kind] ?? 0 } : x)));
      return ok();
    }
    case 'finish_match': {
      const m = t?.matches.find((x) => x.id === args.p_match_id);
      if (!m) return refus('unknown_match');
      if (m.scoreA === m.scoreB) return refus('egalite');
      const res = await saveMatch({ id: m.id, status: 'finished' });
      if (!res.ok) return refus(res.error ?? 'Fin de match impossible');
      // comme la base : le vainqueur prend sa place au tour suivant si ce match n'a pas commencé
      const next = m.nextMatchId !== null ? t?.matches.find((x) => x.id === m.nextMatchId) : null;
      if (next && next.status === 'scheduled') {
        const winner = m.scoreA > m.scoreB ? m.teamA : m.teamB;
        const col = m.nextSlot === 'B' ? 'team_b_id' : 'team_a_id';
        await saveMatch({ id: next.id, [col]: winner });
      }
      return ok();
    }
    default:
      return ok();
  }
}
