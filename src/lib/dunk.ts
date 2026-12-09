import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from './supabase';
import { live } from './essai';
import { deviceId, getLocal, setLocal } from './device';

/* ------------------------------------------------------------------
   CONCOURS DE DUNK — le public est le 5e juge.
   Un passage : annonce → vote du public (N s) → notes des juges → révélation.
   Trois « moteurs », même interface :
   - live  : la vraie base (09_dunk_cinquieme_juge.sql), temps réel sur tous les téléphones
   - essai : cet appareil seulement (mode essai) : régie, écran et vote dans des onglets du même navigateur
   - demo  : /slam-dunk?demo, un concours fictif qui se joue tout seul, en mémoire
------------------------------------------------------------------- */

export type DunkStatus = 'annonce' | 'vote' | 'juges' | 'revele' | 'annule';
export type DunkKind = 'live' | 'essai' | 'demo';

export interface DunkPassage {
  id: number;
  round: number;
  status: DunkStatus;
  playerId: number | null;
  dunkerName: string | null;
  voteEndsAt: number | null;
  /** durée du vote ouvert, en secondes */
  voteSeconds: number;
  judgeNotes: number[] | null;
  publicNote: number | null;
  publicVotes: number;
  createdAt: number;
  revealedAt: number | null;
}

export interface DunkEngine {
  kind: DunkKind;
  read(): Promise<{ passages: DunkPassage[]; serverNow: number }>;
  /** prévient à chaque changement ; `onLink(true)` quand le temps réel est branché */
  watch(onChange: () => void, onLink?: (ok: boolean) => void): () => void;
  count(id: number): Promise<number>;
  annoncer(round: number, playerId: number | null, name: string | null): Promise<number>;
  ouvrirVote(id: number, secondes: number): Promise<void>;
  noter(id: number, note: number, appareil?: string): Promise<void>;
  cloreVote(id: number): Promise<void>;
  juges(id: number, notes: number[]): Promise<void>;
  reveler(id: number): Promise<void>;
  annuler(id: number): Promise<void>;
  effacer(): Promise<number>;
  myNote(id: number): number | null;
  remember(id: number, note: number): void;
}

export class DunkError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

const MESSAGES: Record<string, string> = {
  deja_vote: 'Ton vote est déjà enregistré pour ce dunk.',
  passage_ferme: 'Le vote est clos pour ce dunk.',
  passage_en_cours: 'Un passage est déjà en cours : termine-le ou annule-le d’abord.',
  invalid_player: 'Ce joueur ne peut pas concourir (fiche de l’Édition II).',
  dunkeur_manquant: 'Choisis un joueur ou écris le nom du dunkeur.',
  notes_juges_invalides: 'Notes des juges : de 5 à 10, demi-points acceptés (ex. 8,5).',
  notes_juges_manquantes: 'Entre d’abord les notes des juges.',
  passage_absent: 'Ce passage n’existe plus (annulé ou effacé).',
  reserve_a_la_direction: 'Réservé à la Direction.',
  forbidden: 'Ce compte n’a pas le droit de piloter le concours.',
  setup: 'Le concours n’est pas encore installé sur la base : lance 09_dunk_cinquieme_juge.sql.',
  offline: 'Pas de réseau : rien n’a été enregistré. Réessaie.',
};
export const dunkMessage = (e: unknown) => MESSAGES[(e as DunkError)?.code] ?? 'Action non confirmée. Vérifie le réseau, puis réessaie.';

export const roundLabel = (r: number) => (r === 3 ? 'Finale' : r === 1 ? '1er tour' : `${r}e tour`);
export const judgesSum = (p: DunkPassage) => (p.judgeNotes ? p.judgeNotes.reduce((a, b) => a + b, 0) : null);
/** total = juges + public (si personne n'a voté, le public ne compte pas et le maximum baisse d'autant) */
export const dunkTotal = (p: DunkPassage) => {
  const j = judgesSum(p);
  return j === null ? null : Math.round((j + (p.publicNote ?? 0)) * 10) / 10;
};
export const dunkMax = (p: DunkPassage) => (p.judgeNotes?.length ?? 4) * 10 + (p.publicNote === null && p.status === 'revele' ? 0 : 10);
export const fmtNote = (n: number | null | undefined) => (n === null || n === undefined ? '–' : n.toLocaleString('fr-FR', { maximumFractionDigits: 1 }));
export const inProgress = (p: DunkPassage) => p.status === 'annonce' || p.status === 'vote' || p.status === 'juges';
export const NOTES = [5, 6, 7, 8, 9, 10];

/* ------------------------------------------------------------------
   Le format du concours : réglé dans la régie, partagé avec les téléphones et l'écran
   (avec l'état de la régie, table screen_state). La base accepte de 1 à 6 juges, notés de 5 à 10.
   La finale est toujours le tour 3 : retirer le 2e tour ne change rien au classement ni au sacre.
------------------------------------------------------------------- */
export interface DunkFormat {
  /** nombre de juges (1 à 6) */
  juges: number;
  /** les tours joués, parmi 1 (1er tour), 2 (2e tour) et 3 (finale) */
  tours: number[];
  /** le public vote et compte comme un juge de plus */
  public: boolean;
}
export const DUNK_FORMAT: DunkFormat = { juges: 4, tours: [1, 2, 3], public: true };
export const TOURS_POSSIBLES: { tours: number[]; label: string }[] = [
  { tours: [1, 2, 3], label: '1er tour · 2e tour · finale' },
  { tours: [1, 3], label: '1er tour · finale' },
  { tours: [3], label: 'Finale seule' },
];
export function formatOf(f?: Partial<DunkFormat> | null): DunkFormat {
  const juges = Math.round(Number(f?.juges));
  const tours = Array.isArray(f?.tours) ? [...new Set(f.tours.filter((r) => r === 1 || r === 2 || r === 3))].sort((a, b) => a - b) : [];
  return {
    juges: juges >= 1 && juges <= 6 ? juges : DUNK_FORMAT.juges,
    tours: tours.includes(3) ? tours : DUNK_FORMAT.tours,
    public: typeof f?.public === 'boolean' ? f.public : DUNK_FORMAT.public,
  };
}
const jugesTxt = (n: number) => `${n} juge${n > 1 ? 's' : ''}`;
/** « 4 juges + le public » */
export const formatJury = (f: DunkFormat) => `${jugesTxt(f.juges)}${f.public ? ' + le public' : ''}`;
/** le public, « 5e juge » */
export const publicRang = (f: DunkFormat) => `${f.juges + 1}e juge`;
/** le total maximum d'un dunk : 10 par juge, et 10 pour le public */
export const formatMax = (f: DunkFormat) => f.juges * 10 + (f.public ? 10 : 0);
export const toursTxt = (f: DunkFormat) => TOURS_POSSIBLES.find((x) => x.tours.join() === f.tours.join())?.label ?? f.tours.map(roundLabel).join(' · ');

/* ================= moteur « live » : la vraie base ================= */

const CODES = Object.keys(MESSAGES);
async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new DunkError('setup');
  let res: { data: unknown; error: { code?: string; message?: string } | null };
  try {
    res = await supabase.rpc(fn, args);
  } catch {
    throw new DunkError('offline');
  }
  if (res.error) {
    const msg = res.error.message ?? '';
    const known = CODES.find((c) => msg.includes(c));
    if (known) throw new DunkError(known);
    if (res.error.code === 'PGRST202' || /could not find the function/i.test(msg)) throw new DunkError('setup');
    if (res.error.code === '42501' || /permission denied/i.test(msg)) throw new DunkError('forbidden');
    if (/fetch|network|timeout/i.test(msg)) throw new DunkError('offline');
    throw new DunkError('inconnu');
  }
  return res.data as T;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const ts = (v: any) => (v ? Date.parse(v) || null : null);
function mapRow(r: any): DunkPassage {
  return {
    id: Number(r.id),
    round: Number(r.round) || 1,
    status: (['annonce', 'vote', 'juges', 'revele', 'annule'].includes(r.status) ? r.status : 'revele') as DunkStatus,
    playerId: r.player_id === null || r.player_id === undefined ? null : Number(r.player_id),
    dunkerName: r.dunker_name ?? null,
    voteEndsAt: ts(r.vote_ends_at),
    voteSeconds: Number(r.vote_seconds) || 30,
    judgeNotes: Array.isArray(r.judge_notes) ? r.judge_notes.map(Number) : null,
    publicNote: r.public_note === null || r.public_note === undefined ? null : Number(r.public_note),
    publicVotes: Number(r.public_votes) || 0,
    createdAt: ts(r.created_at) ?? 0,
    revealedAt: ts(r.revealed_at),
  };
}

const voteKey = (kind: DunkKind, id: number) => `hb_dunk_vote_${kind}_${id}`;

function liveEngine(): DunkEngine {
  return {
    kind: 'live',
    async read() {
      const at = Date.now();
      const d = await rpc<{ now: string; passages: any[] }>('dunk_etat');
      const back = Date.now();
      const server = Date.parse(d.now) || back;
      return { passages: (d.passages ?? []).map(mapRow), serverNow: server + (back - at) / 2 };
    },
    watch(onChange, onLink) {
      if (!supabase) return () => {};
      const ch = supabase
        .channel(`dunk-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'dunk_passages' }, () => onChange())
        .subscribe((s) => onLink?.(s === 'SUBSCRIBED'));
      return () => {
        void supabase?.removeChannel(ch);
      };
    },
    count: (id) => rpc<number>('dunk_compte', { p_passage: id }),
    annoncer: (round, playerId, name) => rpc<number>('dunk_annoncer', { p_round: round, p_player: playerId, p_name: name }),
    ouvrirVote: (id, s) => rpc('dunk_ouvrir_vote', { p_passage: id, p_secondes: s }),
    noter: (id, note, appareil) => rpc('dunk_noter', { p_passage: id, p_note: note, p_appareil: appareil ?? deviceId() }),
    cloreVote: (id) => rpc('dunk_clore_vote', { p_passage: id }),
    juges: (id, notes) => rpc('dunk_juges', { p_passage: id, p_notes: notes }),
    reveler: (id) => rpc('dunk_reveler', { p_passage: id }),
    annuler: (id) => rpc('dunk_annuler', { p_passage: id }),
    effacer: () => rpc<number>('dunk_effacer_essais'),
    myNote: (id) => getLocal<number | null>(voteKey('live', id), null),
    remember: (id, note) => void setLocal(voteKey('live', id), note),
  };
}

/* ================= moteurs locaux : essai (cet appareil) et démo (en mémoire) ================= */

interface LocalDb {
  seq: number;
  passages: DunkPassage[];
  notes: Record<number, Record<string, number>>;
}
const EMPTY: LocalDb = { seq: 0, passages: [], notes: {} };

function localEngine(kind: 'essai' | 'demo'): DunkEngine {
  const KEY = 'hb_dunk_essai_v1';
  let mem: LocalDb = structuredClone(EMPTY);
  const listeners = new Set<() => void>();
  const bc = kind === 'essai' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('hb-dunk-essai') : null;
  const mine = new Map<number, number>();

  const load = (): LocalDb => (kind === 'essai' ? getLocal<LocalDb>(KEY, structuredClone(EMPTY)) : mem);
  const save = (db: LocalDb) => {
    if (kind === 'essai') setLocal(KEY, db);
    else mem = db;
    listeners.forEach((l) => l());
    bc?.postMessage('change');
  };
  const edit = <T,>(fn: (db: LocalDb) => T): Promise<T> => {
    const db = load();
    try {
      const r = fn(db);
      save(db);
      return Promise.resolve(r);
    } catch (e) {
      return Promise.reject(e);
    }
  };
  const get = (db: LocalDb, id: number) => {
    const p = db.passages.find((x) => x.id === id);
    if (!p) throw new DunkError('passage_absent');
    return p;
  };
  const closed = (p: DunkPassage) => p.status === 'revele' || p.status === 'annule';
  const freeze = (db: LocalDb, p: DunkPassage) => {
    const n = Object.values(db.notes[p.id] ?? {});
    p.publicVotes = n.length;
    p.publicNote = n.length ? Math.round((n.reduce((a, b) => a + b, 0) / n.length) * 10) / 10 : null;
    p.voteEndsAt = Math.min(p.voteEndsAt ?? Date.now(), Date.now());
    if (p.status === 'annonce' || p.status === 'vote') p.status = 'juges';
  };

  return {
    kind,
    read: () => Promise.resolve({ passages: structuredClone(load().passages), serverNow: Date.now() }),
    watch(onChange, onLink) {
      listeners.add(onChange);
      const onMsg = () => onChange();
      bc?.addEventListener('message', onMsg);
      const onStorage = (e: StorageEvent) => e.key === KEY && onChange();
      if (kind === 'essai') window.addEventListener('storage', onStorage);
      onLink?.(true);
      return () => {
        listeners.delete(onChange);
        bc?.removeEventListener('message', onMsg);
        window.removeEventListener('storage', onStorage);
      };
    },
    count: (id) => Promise.resolve(Object.keys(load().notes[id] ?? {}).length),
    annoncer: (round, playerId, name) =>
      edit((db) => {
        const nom = (name ?? '').trim().replace(/\s+/g, ' ');
        if (playerId === null && !nom) throw new DunkError('dunkeur_manquant');
        if (db.passages.some((p) => !closed(p))) throw new DunkError('passage_en_cours');
        const id = ++db.seq;
        db.passages.push({ id, round: Math.max(1, Math.min(round || 1, 5)), status: 'annonce', playerId, dunkerName: playerId === null ? nom.slice(0, 60) : null, voteEndsAt: null, voteSeconds: 30, judgeNotes: null, publicNote: null, publicVotes: 0, createdAt: Date.now(), revealedAt: null });
        return id;
      }),
    ouvrirVote: (id, s) =>
      edit((db) => {
        const p = get(db, id);
        if (closed(p)) throw new DunkError('passage_ferme');
        p.status = 'vote';
        p.voteSeconds = Math.max(5, Math.min(s || 30, 300));
        p.voteEndsAt = Date.now() + p.voteSeconds * 1000;
        p.publicNote = null;
      }),
    noter: (id, note, appareil) =>
      edit((db) => {
        const p = db.passages.find((x) => x.id === id);
        if (!p || p.status !== 'vote' || (p.voteEndsAt !== null && Date.now() > p.voteEndsAt + 3000)) throw new DunkError('passage_ferme');
        if (!NOTES.includes(note)) throw new DunkError('inconnu');
        const dev = appareil ?? deviceId();
        const notes = (db.notes[id] ??= {});
        if (dev in notes) throw new DunkError('deja_vote');
        notes[dev] = note;
      }),
    cloreVote: (id) =>
      edit((db) => {
        const p = get(db, id);
        if (closed(p)) throw new DunkError('passage_ferme');
        freeze(db, p);
      }),
    juges: (id, notes) =>
      edit((db) => {
        if (!notes.length || notes.length > 6 || notes.some((n) => !(n >= 5 && n <= 10) || n * 2 !== Math.floor(n * 2))) throw new DunkError('notes_juges_invalides');
        const p = get(db, id);
        if (p.status === 'annule') throw new DunkError('passage_absent');
        p.judgeNotes = [...notes];
      }),
    reveler: (id) =>
      edit((db) => {
        const p = get(db, id);
        if (p.status === 'annule') throw new DunkError('passage_absent');
        if (!p.judgeNotes) throw new DunkError('notes_juges_manquantes');
        if (p.status === 'annonce' || p.status === 'vote') freeze(db, p);
        p.status = 'revele';
        p.revealedAt ??= Date.now();
      }),
    annuler: (id) =>
      edit((db) => {
        get(db, id).status = 'annule';
      }),
    effacer: () =>
      edit((db) => {
        const n = db.passages.length;
        db.passages = [];
        db.notes = {};
        return n;
      }),
    myNote: (id) => (kind === 'demo' ? mine.get(id) ?? null : getLocal<number | null>(voteKey(kind, id), null)),
    remember: (id, note) => {
      if (kind === 'demo') mine.set(id, note);
      else setLocal(voteKey(kind, id), note);
    },
  };
}

let liveSingleton: DunkEngine | null = null;
let essaiSingleton: DunkEngine | null = null;
/** Le moteur du site : la vraie base, ou cet appareil en mode essai (ou sans base branchée). */
export function dunkEngine(): DunkEngine {
  return live() ? (liveSingleton ??= liveEngine()) : (essaiSingleton ??= localEngine('essai'));
}
export const demoEngine = () => localEngine('demo');

/* ================= la foule simulée (mode essai et démo uniquement) ================= */

/** N téléphones fictifs votent pendant la fenêtre, autour d'une « qualité » de dunk tirée au hasard. */
export function simulateCrowd(engine: DunkEngine, id: number, seconds: number, size = 40): () => void {
  if (engine.kind === 'live') return () => {};
  const quality = 6.5 + Math.random() * 3;
  const timers: number[] = [];
  for (let i = 0; i < size; i++) {
    const at = Math.min(seconds - 0.5, Math.pow(Math.random(), 1.6) * seconds) * 1000;
    const note = Math.max(5, Math.min(10, Math.round(quality + (Math.random() - 0.5) * 3)));
    timers.push(window.setTimeout(() => void engine.noter(id, note, `simule-${id}-${i}`).catch(() => {}), at));
  }
  return () => timers.forEach(clearTimeout);
}

/** Des notes de juges plausibles (5 à 10, demi-points), pour la démo. */
export function fakeJudges(): number[] {
  const base = 7 + Math.random() * 2.5;
  return Array.from({ length: 4 }, () => Math.max(5, Math.min(10, Math.round((base + (Math.random() - 0.5) * 2) * 2) / 2)));
}

/** Trois joueurs de l'édition en cours qui ont une photo : la démo montre alors de vrais visages (toujours marquée « simulée »). */
export function demoDunkers(t: { players: Map<number, { id: number; avatar: string | null; teamId: number | null }>; editionTeams: Map<number, number[]> } | null, edition: number): (number | null)[] {
  if (!t) return [];
  const teams = new Set(t.editionTeams.get(edition) ?? []);
  const withPhoto = [...t.players.values()].filter((p) => p.avatar && p.teamId !== null && teams.has(p.teamId));
  // trois équipes différentes si possible
  const picked: number[] = [];
  const seen = new Set<number>();
  for (const p of withPhoto) if (!seen.has(p.teamId!) && picked.length < 3) (seen.add(p.teamId!), picked.push(p.id));
  for (const p of withPhoto) if (picked.length < 3 && !picked.includes(p.id)) picked.push(p.id);
  return picked.length === 3 ? picked : [];
}

/** Le concours fictif de /slam-dunk?demo : il se joue tout seul, en boucle (finale comprise, puis le sacre). */
export function runDemo(engine: DunkEngine, voteSeconds = 15, onChampion?: (on: boolean) => void, dunkers: (number | null)[] = []): () => void {
  let alive = true;
  let stopCrowd = () => {};
  const wait = (ms: number) => new Promise<void>((ok) => window.setTimeout(ok, ms));
  // trois dunkeurs (de vrais joueurs avec leur photo si on les donne), puis une finale à deux
  const who = (i: number): [number | null, string | null] => (dunkers[i] != null ? [dunkers[i], null] : [null, `Dunkeur ${'ABC'[i]}`]);
  const line: [number, number][] = [
    [1, 0],
    [1, 1],
    [1, 2],
    [3, 0],
    [3, 2],
  ];
  (async () => {
    while (alive) {
      for (const [round, i] of line) {
        if (!alive) return;
        const id = await engine.annoncer(round, ...who(i));
        await wait(4500);
        if (!alive) return;
        await engine.ouvrirVote(id, voteSeconds);
        stopCrowd = simulateCrowd(engine, id, voteSeconds, 30 + Math.floor(Math.random() * 40));
        await wait(voteSeconds * 1000 + 600);
        if (!alive) return;
        await engine.cloreVote(id);
        await wait(3500);
        if (!alive) return;
        await engine.juges(id, fakeJudges());
        await engine.reveler(id);
        await wait(10000);
      }
      await wait(1500);
      if (!alive) return;
      onChampion?.(true);
      await wait(11000);
      if (!alive) return;
      onChampion?.(false);
      await wait(1500);
      if (alive) await engine.effacer();
    }
  })().catch(() => {});
  return () => {
    alive = false;
    stopCrowd();
    onChampion?.(false);
  };
}

/** Le vainqueur d'un tour (par défaut le dernier tour joué) ; `tie` si les deux premiers ont le même total. */
export function leaderOf(passages: DunkPassage[], round = roundsOf(passages)[0]) {
  if (round === undefined) return null;
  const board = ranking(passages, round);
  if (!board.length) return null;
  const tie = board.length > 1 && dunkTotal(board[0]) === dunkTotal(board[1]);
  return { round, board, top: board[0], tie };
}

/* ================= la démo partagée ================= */

/**
 * Un concours fictif + l'état « sacre du champion ».
 * La démo complète (/slam-dunk/demo) le crée et le prête au téléphone affiché dans une iframe :
 * l'écran géant et le téléphone vivent exactement le même concours.
 */
export interface DemoShow {
  engine: DunkEngine;
  champion: boolean;
  listen(fn: () => void): () => void;
  /** lance le concours automatique ; renvoie de quoi l'arrêter */
  start(voteSeconds?: number, dunkers?: (number | null)[]): () => void;
}
export function createDemoShow(): DemoShow {
  const fns = new Set<() => void>();
  const show: DemoShow = {
    engine: demoEngine(),
    champion: false,
    listen(fn) {
      fns.add(fn);
      return () => void fns.delete(fn);
    },
    start(voteSeconds = 15, dunkers = []) {
      return runDemo(show.engine, voteSeconds, (on) => {
        show.champion = on;
        // un auditeur peut venir d'une iframe rechargée depuis : on ne laisse pas une erreur tout arrêter
        fns.forEach((f) => {
          try {
            f();
          } catch {
            fns.delete(f);
          }
        });
      }, dunkers);
    },
  };
  return show;
}
const SHOW_KEY = '__hbDunkShow';
/** La démo prêtée par la page parente (iframe de /slam-dunk/demo), sinon null. */
export function parentDemoShow(): DemoShow | null {
  try {
    if (window.parent === window) return null;
    return ((window.parent as unknown as Record<string, DemoShow | undefined>)[SHOW_KEY] ?? null);
  } catch {
    return null;
  }
}
export function lendDemoShow(show: DemoShow | null) {
  (window as unknown as Record<string, DemoShow | null>)[SHOW_KEY] = show;
}

/* ================= le hook commun ================= */

/** poll : relecture si le temps réel passe (filet de sécurité) ; pollUnlinked : s'il ne passe pas */
export function useDunk(engine: DunkEngine, opts: { withCount?: boolean; poll?: number; pollUnlinked?: number } = {}) {
  const [passages, setPassages] = useState<DunkPassage[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'setup' | 'offline'>('loading');
  const [offline, setOffline] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [, setTick] = useState(0);
  const skew = useRef(0);
  const linked = useRef(false);
  const ready = useRef(false);
  const notInstalled = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const r = await engine.read();
      skew.current = r.serverNow - Date.now();
      notInstalled.current = false;
      setPassages(r.passages);
      setOffline(false);
      ready.current = true;
      setState('ready');
    } catch (e) {
      const code = (e as DunkError).code;
      notInstalled.current = code === 'setup';
      if (code === 'setup') setState('setup');
      else if (ready.current) setOffline(true);
      else setState('offline');
    }
  }, [engine]);

  // lecture + temps réel ; filet de sécurité : relecture régulière (plus rapide si le temps réel ne passe pas)
  useEffect(() => {
    let alive = true;
    let timer = 0;
    void refresh();
    const stop = engine.watch(
      () => alive && void refresh(),
      (ok) => (linked.current = ok),
    );
    const loop = () => {
      timer = window.setTimeout(async () => {
        if (!alive) return;
        if (document.visibilityState === 'visible') await refresh();
        loop();
      }, engine.kind !== 'live' ? 5000 : notInstalled.current ? 120000 : linked.current ? opts.poll ?? 15000 : opts.pollUnlinked ?? 3000);
    };
    loop();
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      alive = false;
      clearTimeout(timer);
      stop();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [engine, refresh, opts.poll, opts.pollUnlinked]);

  const now = useCallback(() => Date.now() + skew.current, []);
  const visible = useMemo(() => passages.filter((p) => p.status !== 'annule'), [passages]);
  const running = visible.find(inProgress) ?? null;
  const lastRevealed = [...visible].reverse().find((p) => p.status === 'revele') ?? null;
  const current = running ?? lastRevealed;

  // compte à rebours : on redessine 4 fois par seconde pendant le vote
  const voting = current?.status === 'vote';
  useEffect(() => {
    if (!voting) return;
    const iv = window.setInterval(() => setTick((x) => x + 1), 250);
    return () => clearInterval(iv);
  }, [voting]);

  // nombre de votes reçus (écran géant et régie)
  const countId = opts.withCount && current && (current.status === 'vote' || current.status === 'annonce') ? current.id : null;
  useEffect(() => {
    if (countId === null) return setCount(null);
    let alive = true;
    const read = () => engine.count(countId).then((n) => alive && setCount(n), () => {});
    void read();
    const iv = window.setInterval(read, engine.kind === 'live' ? 2000 : 500);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [engine, countId]);

  return { passages: visible, all: passages, current, running, state, offline, count, now, refresh, engine };
}

/** Secondes restantes de vote (0 quand c'est fini), d'après l'heure du serveur. */
export const secondsLeft = (p: DunkPassage | null, now: number) => (p?.status === 'vote' && p.voteEndsAt ? Math.max(0, (p.voteEndsAt - now) / 1000) : 0);

/** Classement d'un tour : meilleur total d'abord. */
export function ranking(passages: DunkPassage[], round: number) {
  return passages
    .filter((p) => p.round === round && p.status === 'revele')
    .sort((a, b) => (dunkTotal(b) ?? 0) - (dunkTotal(a) ?? 0) || a.id - b.id);
}
export const roundsOf = (passages: DunkPassage[]) => [...new Set(passages.filter((p) => p.status === 'revele').map((p) => p.round))].sort((a, b) => b - a);
