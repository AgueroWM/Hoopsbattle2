import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { essai } from '../lib/essai';
import { dbHealth, loadFallback, loadTournament, reloadMatchSlice, reloadTable } from './source';
import type { Tournament } from './types';
import { playerTotals, ratingsFor, type PlayerTotals, type Ratings } from '../lib/stats';
import { EVENT } from '../config/event';

interface Ctx {
  t: Tournament | null;
  error: string | null;
  /** édition affichée par défaut dans les stats : l'édition en cours si elle a des matchs, sinon la précédente */
  statsEdition: number;
  totalsByEdition: (editionId: number) => PlayerTotals[];
  ratingsByEdition: (editionId: number) => Map<number, Ratings>;
  refresh: () => Promise<void>;
  /** charge les actions d'un match (une seule fois) ; sans effet en mode démo, où tout est déjà là */
  ensurePlays: (matchId: number) => void;
}

const TournamentCtx = createContext<Ctx | null>(null);

type Table = 'matches' | 'player_stats' | 'plays' | 'players' | 'teams' | 'vote_counts';

export function TournamentProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<Tournament | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tRef = useRef<Tournament | null>(null);
  const updates = useRef<Promise<void>>(Promise.resolve());
  const mounted = useRef(false);
  const loadQueued = useRef(false);
  const playsAsked = useRef(new Set<number>());

  // Un retour réseau et une lecture du fil peuvent arriver pendant le même panier.
  // Chaque mise à jour part du dernier état publié, y compris avant le prochain rendu React.
  const enqueue = useCallback((read: (previous: Tournament | null) => Promise<Tournament | null>) => {
    const run = updates.current.then(async () => {
      if (!mounted.current) return;
      const next = await read(tRef.current);
      if (!next || !mounted.current) return;
      tRef.current = next;
      setT(next);
      setError(null);
    });
    updates.current = run.catch(() => {});
    return run;
  }, []);

  const load = useCallback(() => {
    if (loadQueued.current) return updates.current;
    loadQueued.current = true;
    return enqueue((previous) => {
      loadQueued.current = false;
      return loadTournament(previous);
    }).catch((e) => {
      if (mounted.current && !tRef.current) setError(String(e?.message || e));
    });
  }, [enqueue]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    load();
    if (supabase && !essai()) {
      // réseau lent ou coupé : au bout de 4 s on affiche la dernière version connue (ou l'archive) ; le direct la remplace dès qu'il arrive
      const slow = window.setTimeout(() => {
        if (!tRef.current)
          loadFallback()
            .then((f) => {
              if (!mounted.current || tRef.current) return;
              tRef.current = f;
              setT(f);
            })
            .catch(() => {});
      }, 4000);
      const reconnect = () => { void load(); };
      window.addEventListener('online', reconnect);
      return () => {
        window.clearTimeout(slow);
        window.removeEventListener('online', reconnect);
      };
    }
    // mode démo : l'espace organisation écrit sur cet appareil → on recharge ici et dans les autres onglets
    const onLocal = () => load();
    const onStorage = (e: StorageEvent) => (e.key === 'hb_admin_demo' || e.key === 'hb_essai_plays') && load();
    window.addEventListener('hb-admin-change', onLocal);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('hb-admin-change', onLocal);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Base injoignable (réseau du terrain) : on affiche la dernière version reçue et on réessaie toutes les 20 s
  const offline = !!supabase && !!t && (t.statsUnavailable || t.source === 'cache' || dbHealth() === 'unreachable');
  useEffect(() => {
    if (!offline) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) load();
    }, 20000);
    return () => {
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline]);

  // Temps réel : on recharge uniquement la table modifiée, regroupé sur 250 ms
  useEffect(() => {
    if (!supabase) return;
    const pending = new Set<string>();
    let timer: number | undefined;
    let queued = false;
    let active = true;
    let subscribed = false;
    const queue = (key: string) => {
      pending.add(key);
      if (queued) return;
      queued = true;
      timer = window.setTimeout(() => {
        void enqueue(async (previous) => {
          queued = false;
          if (!active || !previous) return previous;
          const keys = [...pending];
          pending.clear();
          if (previous.source !== 'supabase') return loadTournament(previous);
          let next = previous;
          for (const key of keys) {
            const [table, id] = key.split(':');
            try {
              next = id ? await reloadMatchSlice(next, table as 'plays' | 'player_stats', Number(id)) : await reloadTable(next, table as Table);
            } catch (e) {
              console.warn('[hoops] resynchronisation différée', e);
            }
            if (next.source === 'cache') break;
          }
          return next;
        }).catch((e) => console.warn('[hoops] resynchronisation différée', e));
      }, 250);
    };
    const catchUp = () => {
      queue('matches');
      queue('player_stats');
      queue('plays');
    };
    // pendant un match, chaque panier ne recharge que ce match (pas toute la table)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const slice = (tb: 'plays' | 'player_stats') => (p: any) => {
      const id = p?.new?.match_id ?? p?.old?.match_id;
      queue(id ? `${tb}:${id}` : tb);
    };
    const ch = supabase
      .channel('hoops-v3-data')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, () => queue('matches'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'player_stats' }, slice('player_stats'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plays' }, slice('plays'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players' }, () => queue('players'))
      .subscribe((status) => {
        if (!active) return;
        subscribed = status === 'SUBSCRIBED';
        if (subscribed) catchUp();
      });
    // Votes : sondage toutes les 12 s pendant un match en cours (évite N² notifications temps réel)
    const votePoll = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      if (tRef.current?.matches.some((m) => m.status === 'live' || (m.status === 'finished' && Date.now() - +new Date(m.start) < 864e5))) queue('vote_counts');
    }, 12000);
    // Le navigateur peut rester en ligne alors que le canal temps réel est coupé.
    const scorePoll = window.setInterval(() => {
      if (subscribed || document.visibilityState !== 'visible' || !navigator.onLine || tRef.current?.source !== 'supabase') return;
      queue('matches');
      for (const m of tRef.current.matches) {
        if (m.status !== 'live') continue;
        queue(`player_stats:${m.id}`);
        queue(`plays:${m.id}`);
      }
    }, 15000);
    const onVisible = () => { if (document.visibilityState === 'visible' && navigator.onLine) catchUp(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearInterval(scorePoll);
      supabase?.removeChannel(ch);
      window.clearInterval(votePoll);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const ensurePlays = useCallback((matchId: number) => {
    if (!supabase || tRef.current?.source !== 'supabase' || !Number.isFinite(matchId) || playsAsked.current.has(matchId)) return;
    playsAsked.current.add(matchId);
    void enqueue(async (previous) => {
      if (previous?.source !== 'supabase') {
        playsAsked.current.delete(matchId);
        return previous;
      }
      return reloadMatchSlice(previous, 'plays', matchId);
    }).catch(() => playsAsked.current.delete(matchId));
  }, [enqueue]);

  const value = useMemo<Ctx>(() => {
    const totalsCache = new Map<number, PlayerTotals[]>();
    const ratingsCache = new Map<number, Map<number, Ratings>>();
    const totalsByEdition = (ed: number) => {
      if (!t) return [];
      if (!totalsCache.has(ed)) totalsCache.set(ed, playerTotals(t, ed));
      return totalsCache.get(ed)!;
    };
    const ratingsByEdition = (ed: number) => {
      if (!ratingsCache.has(ed)) ratingsCache.set(ed, ratingsFor(totalsByEdition(ed)));
      return ratingsCache.get(ed)!;
    };
    const current = EVENT.currentEdition;
    const hasCurrent = !!(t?.editionTeams.get(current)?.length || t?.matches.some((m) => m.editionId === current));
    return { t, error, statsEdition: hasCurrent ? current : current - 1, totalsByEdition, ratingsByEdition, refresh: load, ensurePlays };
  }, [t, error, ensurePlays]);

  return <TournamentCtx.Provider value={value}>{children}</TournamentCtx.Provider>;
}

/** À appeler dans toute page qui affiche les actions d'un match (fil du match, momentum, film…). */
export function useMatchPlays(matchId: number | null | undefined) {
  const { ensurePlays, t } = useTournament();
  const source = t?.source;
  useEffect(() => {
    if (matchId !== null && matchId !== undefined) ensurePlays(matchId);
  }, [matchId, ensurePlays, source]);
}

export function useTournament() {
  const ctx = useContext(TournamentCtx);
  if (!ctx) throw new Error('useTournament hors provider');
  return ctx;
}
