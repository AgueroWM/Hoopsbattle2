import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Check,
  LogOut,
  Pencil,
  Undo2,
  Wifi,
  WifiOff,
  Play,
  Flag,
  Plus,
  Minus,
  Trash2,
  UserPlus,
  X,
  Hash,
  HelpCircle,
  FlaskConical,
  RotateCcw,
} from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { essai, leaveEssai, live } from "../lib/essai";
import { EVENT } from "../config/event";
import { dbHealth } from "../data/source";
import { useMatchPlays, useTournament } from "../data/store";
import type { Match, Player, PlayKind, Team, Tournament } from "../data/types";
import { fmtDay, fmtTime, periodLabel } from "../lib/format";
import { getLocal, setLocal, uuid } from "../lib/device";
import { vibrate } from "../lib/perf";
import { Avatar, TeamLogo } from "../components/ui";
import { essaiPlays, essaiRpc } from "../lib/essaiMatch";
import { parseYouTube } from "../lib/stream";
import { saveMatch, savePlayer } from "../admin/api";
import CodeLogin from "../admin/CodeLogin";

/* ------------------------------------------------------------------
   Console de la table de marque
   - authentification Supabase (email + mot de passe), rôle vérifié côté serveur
   - chaque action = 1 ligne dans `plays` ; score et stats recalculés par la base
   - file d'attente hors ligne : rien n'est perdu si le réseau coupe
------------------------------------------------------------------- */

interface Pending {
  client_id: string;
  match_id: number;
  team_id: number;
  player_id: number | null;
  kind: PlayKind;
  period: number;
  at: number;
}

const QUEUE_KEY = "hb_staff_queue";
// les actions envoyées et confirmées par CET appareil, par match (pour « Annuler » : 15_annulation_statisticien.sql)
const SENT_KEY = "hb_staff_sent";
const sentOf = (matchId: number) => getLocal<Record<string, string[]>>(SENT_KEY, {})[matchId] ?? [];
const setSent = (matchId: number, ids: string[]) => {
  const all = getLocal<Record<string, string[]>>(SENT_KEY, {});
  all[matchId] = ids.slice(-40);
  setLocal(SENT_KEY, all);
};
let sendingId: string | null = null;

/* Un seul point d'entrée pour la base : Supabase, ou ce navigateur en mode essai (lib/essaiMatch). */
let currentT: Tournament | null = null;
const call = (name: string, args: Record<string, unknown>) =>
  essai() ? essaiRpc(name, args, currentT) : supabase!.rpc(name, args).then(({ data, error }) => ({ data, error }));

/** Les actions enregistrées d'un match (null : la base n'a pas répondu). */
async function playIds(matchId: number): Promise<number[] | null> {
  if (essai()) return essaiPlays().filter((r) => r.match_id === matchId).map((r) => Number(r.id));
  const { data, error } = await supabase!.from("plays").select("id").eq("match_id", matchId).limit(1000);
  return error ? null : (data ?? []).map((r) => Number(r.id));
}

/** Refus définitifs de la base (jamais réglés en renvoyant) : on les explique au lieu de bloquer la file. */
const REFUS: Record<string, string> = {
  egalite: "Refusé : ce match terminé finirait à égalité. Saisis d’abord le bon panier, puis supprime le mauvais.",
  player_not_in_team: "Refusé : ce joueur n’est pas dans cette équipe.",
  team_not_in_match: "Refusé : cette équipe ne joue pas ce match.",
  archive_match: "Refusé : match d’archive (Édition II), non modifiable ici.",
  legacy_match_has_manual_stats: "Refusé : ce match a des stats saisies à la main, la console ne peut pas s’y ajouter.",
  unknown_match: "Refusé : ce match n’existe plus.",
  match_absent_ou_archive: "Refusé : match introuvable ou d’archive.",
};
const refusOf = (e: { code?: string; message: string } | null) => {
  if (!e) return null;
  const k = Object.keys(REFUS).find((x) => e.message.includes(x));
  if (k) return REFUS[k];
  return e.code === "P0001" || e.code === "23514" ? `Refusé par la base : ${e.message}` : null;
};
// miss : tir raté (0 point), rangé sous le tir réussi du même type ; tag : libellé du journal
const ACTIONS: { kind: PlayKind; label: string; sub?: string; cls: string; miss?: boolean; tag?: string }[] =
  [
    { kind: "fg2", label: "+2", sub: "Panier", cls: "bg-navy-bright" },
    { kind: "fg3", label: "+3", sub: "Trois pts", cls: "bg-flame" },
    { kind: "ft", label: "+1", sub: "Lancer", cls: "bg-sky-600" },
    { kind: "fg2_miss", label: "Raté", sub: "2 pts", cls: "ring-navy-bright", miss: true, tag: "Raté 2" },
    { kind: "fg3_miss", label: "Raté", sub: "3 pts", cls: "ring-flame", miss: true, tag: "Raté 3" },
    { kind: "ft_miss", label: "Raté", sub: "Lancer", cls: "ring-sky-600", miss: true, tag: "Raté LF" },
    { kind: "reb", label: "REB", cls: "bg-yellow-700" },
    { kind: "ast", label: "PD", cls: "bg-emerald-600" },
    { kind: "stl", label: "INT", cls: "bg-indigo-500" },
    { kind: "blk", label: "CTR", cls: "bg-purple-600" },
    { kind: "foul", label: "FTE", cls: "bg-red-800" },
    { kind: "tov", label: "BP", cls: "bg-slate-600" },
  ];

export default function Staff() {
  const [session, setSession] = useState<Session | null>(null);
  const [isStaff, setIsStaff] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const { t } = useTournament();

  useEffect(() => {
    if (!live() || !supabase) return setReady(true);
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!live() || !supabase || !session) return setIsStaff(null);
    supabase
      .rpc("is_staff")
      .then(({ data, error }) => setIsStaff(!error && data === true));
  }, [session]);

  // mode essai : la vraie console, sur les vrais matchs, mais tout reste dans ce navigateur
  if (supabase && essai()) return t ? <Console email="" /> : <Shell>…</Shell>;
  if (!supabase && !import.meta.env.DEV) return <Shell>Console indisponible.</Shell>;
  if (!supabase)
    return (
      <Shell>
        <div className="panel mx-auto mt-10 max-w-lg p-8">
          <div className="font-display text-3xl">Console staff</div>
          <p className="mt-3 text-sm text-chalk/70">
            La console a besoin de la base Supabase. Ajoute{" "}
            <code className="text-amber">VITE_SUPABASE_URL</code> et{" "}
            <code className="text-amber">VITE_SUPABASE_PUBLISHABLE_KEY</code>{" "}
            dans <code>.env.local</code>, puis suis le guide{" "}
            <code>supabase/nouveau-projet/README.md</code>.
          </p>
        </div>
      </Shell>
    );
  if (ready && session && isStaff && t && dbHealth() === "schema-missing")
    return (
      <Shell>
        <div className="panel mx-auto mt-10 max-w-lg p-8">
          <div className="font-display text-3xl">
            La base n’est pas encore prête
          </div>
          <p className="mt-3 text-sm text-chalk/70">
            Le site est relié au projet Supabase, mais ses tables n’existent pas
            encore. Lance{" "}
            <code className="text-amber">
              supabase/nouveau-projet/01_schema.sql
            </code>{" "}
            dans le SQL Editor (détails dans le README du même dossier).
          </p>
        </div>
      </Shell>
    );
  if (!ready) return <Shell>…</Shell>;
  if (!session) return <Login />;
  if (isStaff === null) return <Shell>Vérification des droits…</Shell>;
  if (!isStaff)
    return (
      <Shell>
        <div className="panel mx-auto mt-10 max-w-lg p-8 text-center">
          <div className="font-display text-3xl">Accès refusé</div>
          <p className="mt-3 text-sm text-chalk/70">
            Le compte {session.user.email} n’a pas encore d’accès. La Direction
            peut l’ajouter dans l’espace organisation, rubrique « Accès
            ».
          </p>
          <button
            onClick={() => supabase!.auth.signOut()}
            className="btn btn-ghost mt-6"
          >
            Se déconnecter
          </button>
        </div>
      </Shell>
    );
  return <Console email={session.user.email ?? ""} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-ink px-4 pb-10 pt-6">
      <Link
        to="/"
        className="inline-flex items-center gap-2 font-cond text-sm font-bold uppercase tracking-widest text-chalk/50"
      >
        <ArrowLeft size={16} /> Site
      </Link>
      {children}
    </div>
  );
}

function Login() {
  return <CodeLogin eyebrow="Table de marque" />;
}

function Console({ email }: { email: string }) {
  const { t } = useTournament();
  const tt = t!;
  // /staff?match=42 (depuis « Jour de match ») ouvre directement ce match
  const [matchId, setMatchId] = useState<number | null>(() =>
    Number(new URLSearchParams(location.search).get("match")) || getLocal<number | null>("hb_staff_match", null),
  );
  const m = matchId ? tt.matches.find((x) => x.id === matchId && x.editionId === EVENT.currentEdition) : null;

  useEffect(() => {
    setLocal("hb_staff_match", matchId);
  }, [matchId]);

  return (
    <div className="min-h-dvh bg-ink pb-24">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-ink/90 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          {m ? (
            <button
              onClick={() => setMatchId(null)}
              className="grid h-9 w-9 place-items-center rounded-full bg-white/10"
              aria-label="Changer de match"
            >
              <ArrowLeft size={18} />
            </button>
          ) : (
            <Link
              to="/"
              className="grid h-9 w-9 place-items-center rounded-full bg-white/10"
              aria-label="Site"
            >
              <ArrowLeft size={18} />
            </Link>
          )}
          <div>
            <div className="font-display text-xl">Table de marque</div>
            {essai() ? (
              <div className="flex items-center gap-1 font-cond text-[11px] font-bold uppercase tracking-wider text-amber">
                <FlaskConical size={11} /> Essai · rien n’est envoyé au public
              </div>
            ) : (
              <div className="text-[11px] text-muted">{email}</div>
            )}
          </div>
        </div>
        {essai() ? (
          <button onClick={leaveEssai} className="rounded-full bg-white/10 px-3 py-2 font-cond text-xs font-bold uppercase">
            Quitter l’essai
          </button>
        ) : (
          <button
            onClick={() => supabase!.auth.signOut()}
            className="grid h-9 w-9 place-items-center rounded-full bg-white/10"
            aria-label="Déconnexion"
          >
            <LogOut size={16} />
          </button>
        )}
      </header>
      {m ? (
        <MatchConsole key={m.id} t={tt} m={m} />
      ) : (
        <MatchPicker t={tt} onPick={setMatchId} />
      )}
    </div>
  );
}

function MatchPicker({
  t,
  onPick,
}: {
  t: Tournament;
  onPick: (id: number) => void;
}) {
  const list = t.matches.filter((match) => match.editionId === EVENT.currentEdition).sort((a, b) => {
    const rank = (m: Match) =>
      m.status === "live" ? 0 : m.status === "scheduled" ? 1 : 2;
    return (
      rank(a) - rank(b) ||
      (a.status === "finished"
        ? +new Date(b.start) - +new Date(a.start)
        : +new Date(a.start) - +new Date(b.start))
    );
  });
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-2 p-4">
      <div className="eyebrow mb-2">Choisir un match</div>
      {!list.length && <p className="text-chalk/75">Les matchs de l’Édition III apparaîtront ici dès leur programmation.</p>}
      {list.map((m) => (
        <button
          key={m.id}
          onClick={() => onPick(m.id)}
          className="panel flex items-center gap-3 p-3 text-left hover:bg-white/10"
        >
          <TeamLogo team={t.teams.get(m.teamA ?? -1)} size={32} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-cond font-extrabold uppercase">
              {t.teams.get(m.teamA ?? -1)?.name ?? "?"} vs{" "}
              {t.teams.get(m.teamB ?? -1)?.name ?? "?"}
            </div>
            <div className="text-xs text-muted">
              {fmtDay(m.start)} · {fmtTime(m.start)} · #{m.id}
            </div>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 font-cond text-xs font-bold uppercase ${m.status === "live" ? "bg-flame text-white" : m.status === "finished" ? "bg-white/10 text-chalk/50" : "bg-amber/20 text-amber"}`}
          >
            {m.status === "live"
              ? "Live"
              : m.status === "finished"
                ? `${m.scoreA}-${m.scoreB}`
                : "À venir"}
          </span>
          <TeamLogo team={t.teams.get(m.teamB ?? -1)} size={32} />
        </button>
      ))}
    </div>
  );
}

function MatchConsole({ t, m }: { t: Tournament; m: Match }) {
  currentT = t;
  const a = t.teams.get(m.teamA ?? -1);
  const b = t.teams.get(m.teamB ?? -1);
  // après un panier : « passe décisive de… ? » en un geste (facultatif, disparaît seul)
  const [assist, setAssist] = useState<{ team: Team; scorer: Player } | null>(null);
  useEffect(() => {
    if (!assist) return;
    const id = setTimeout(() => setAssist(null), 6000);
    return () => clearTimeout(id);
  }, [assist]);
  const [help, setHelp] = useState(false);
  const [selected, setSelected] = useState<{
    player: Player | null;
    team: Team;
  } | null>(null);
  const [queue, setQueue] = useState<Pending[]>(() =>
    getLocal<Pending[]>(QUEUE_KEY, []),
  );
  const [online, setOnline] = useState(navigator.onLine);
  const [toast, setToast] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [onCourt, setOnCourt] = useState<Record<number, boolean>>(() =>
    getLocal(`hb_oncourt_${m.id}`, {}),
  );
  useMatchPlays(m.id);
  const plays = t.plays.filter((p) => p.matchId === m.id);
  // correction d'une action déjà saisie (mauvais joueur, mauvais type) : la base recalcule tout
  const [editing, setEditing] = useState<{
    id: number;
    teamId: number | null;
    playerId: number | null;
    kind: PlayKind;
  } | null>(null);
  const saveEdit = async () => {
    if (!editing) return;
    const { error } = await call("update_play", {
      p_play_id: editing.id,
      p_player_id: editing.playerId,
      p_kind: editing.kind,
    });
    if (error) setRefused(refusOf(error) ?? "Correction impossible : " + error.message);
    else {
      flash("Action corrigée");
      setEditing(null);
    }
  };

  useEffect(() => {
    setLocal(`hb_oncourt_${m.id}`, onCourt);
  }, [onCourt, m.id]);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const flash = (s: string) => {
    setToast(s);
    setTimeout(() => setToast(null), 1400);
  };

  // envoi de la file d'attente, dans l'ordre, avec idempotence (client_id)
  const flush = useCallback(async () => {
    if (sendingId || !navigator.onLine) return;
    const current = getLocal<Pending[]>(QUEUE_KEY, []);
    setQueue(current);
    for (const p of current) {
      if (!getLocal<Pending[]>(QUEUE_KEY, []).some((entry) => entry.client_id === p.client_id)) continue;
      sendingId = p.client_id;
      try {
        const { error } = await call("record_play", {
          p_match_id: p.match_id,
          p_team_id: p.team_id,
          p_player_id: p.player_id,
          p_kind: p.kind,
          p_period: p.period,
          p_client_id: p.client_id,
        });
        if (error) {
          const refus = refusOf(error);
          if (!refus) {
            // réseau ou session : l'action reste en file et repart toute seule
            setToast("Action en attente. Vérifie la connexion et la saisie.");
            break;
          }
          // refus définitif : retirée de la file pour ne pas bloquer les actions suivantes, et expliquée
          const rest = getLocal<Pending[]>(QUEUE_KEY, []).filter((entry) => entry.client_id !== p.client_id);
          if (!setLocal(QUEUE_KEY, rest)) break;
          setQueue(rest);
          setRefused(refus);
          continue;
        }
        setSent(p.match_id, [...sentOf(p.match_id).filter((id) => id !== p.client_id), p.client_id]);
        // Une autre action a pu être saisie pendant la requête.
        const remaining = getLocal<Pending[]>(QUEUE_KEY, []).filter((entry) => entry.client_id !== p.client_id);
        if (!setLocal(QUEUE_KEY, remaining)) break;
        setQueue(remaining);
        setToast(null);
      } catch {
        break;
      } finally {
        sendingId = null;
      }
    }
  }, []);

  useEffect(() => {
    flush();
    const iv = setInterval(flush, 3000);
    return () => clearInterval(iv);
  }, [flush]);

  const actionRecorded = useRef(false);
  const push = (kind: PlayKind, team: Team, player: Player | null) => {
    const p: Pending = {
      client_id: uuid(),
      match_id: m.id,
      team_id: team.id,
      player_id: player?.id ?? null,
      kind,
      period: m.period || 1,
      at: Date.now(),
    };
    const next = [...getLocal<Pending[]>(QUEUE_KEY, []), p];
    if (!setLocal(QUEUE_KEY, next)) {
      flash("Stockage indisponible : action non enregistrée.");
      return false;
    }
    setQueue(next);
    flush();
    return true;
  };
  const record = (kind: PlayKind, team: Team, player: Player | null) => {
    if (actionRecorded.current) return;
    vibrate(kind === "fg3" ? [20, 30, 20] : kind.endsWith("_miss") ? 10 : 18);
    if (!push(kind, team, player)) return;
    actionRecorded.current = true;
    const ac = ACTIONS.find((x) => x.kind === kind);
    flash(`${ac?.tag ?? ac?.label} · ${player?.name ?? team.name}`);
    setSelected(null);
    setAssist((kind === "fg2" || kind === "fg3") && player ? { team, scorer: player } : null);
  };
  const recordAssist = (mate: Player) => {
    if (!assist) return;
    vibrate(12);
    if (push("ast", assist.team, mate)) flash(`PD · ${mate.name}`);
    setAssist(null);
  };

  const undo = async () => {
    const stored = getLocal<Pending[]>(QUEUE_KEY, []);
    const last = stored.filter((p) => p.match_id === m.id).at(-1);
    if (last) {
      if (last.client_id === sendingId) return flash("Envoi en cours. Attends sa confirmation.");
      const next = stored.filter((p) => p.client_id !== last.client_id);
      if (!setLocal(QUEUE_KEY, next)) return flash("Annulation non enregistrée.");
      setQueue(next);
      return flash("Dernière action (non envoyée) annulée");
    }
    // la dernière action envoyée par CET appareil (jamais celle de l'autre statisticien) ;
    // renvoyée après une coupure, l'annulation ne retire rien de plus
    const mine = sentOf(m.id).at(-1);
    let legacy = !mine;
    let { data, error } = await call("undo_last_play", mine ? { p_match_id: m.id, p_client_id: mine } : { p_match_id: m.id });
    // base pas encore à jour (fonction sans p_client_id) : ancienne annulation
    if (error && mine && (error.code === "PGRST202" || /p_client_id|function/i.test(error.message))) {
      legacy = true;
      ({ data, error } = await call("undo_last_play", { p_match_id: m.id }));
    }
    if (!error && mine) setSent(m.id, sentOf(m.id).slice(0, -1));
    flash(error ? "Annulation impossible" : !legacy && data === null ? "Déjà annulée : rien de plus n’est retiré" : "Dernière action annulée");
  };

  const setMatch = async (patch: Record<string, unknown>) => {
    if (essai()) {
      const res = await saveMatch({ id: m.id, ...patch });
      if (!res.ok) flash("Erreur : " + res.error);
      return res.ok;
    }
    const { error } = await supabase!
      .from("matches")
      .update(patch)
      .eq("id", m.id);
    if (error) flash("Erreur : " + error.message);
    return !error;
  };

  const finish = async () => {
    if (!navigator.onLine || getLocal<Pending[]>(QUEUE_KEY, []).some((p) => p.match_id === m.id))
      return flash("Attends la synchronisation avant de valider le score.");
    if (!confirm("Valider le score final ? Le vote MVP restera ouvert 24 h."))
      return;
    const { error } = await call("finish_match", { p_match_id: m.id });
    if (error) {
      flash(error.message.includes("egalite") ? "Égalité. Joue la prolongation avant de clôturer."
        : error.message.includes("tour_suivant_indisponible") ? "Vérifie le match du tour suivant avant de clôturer."
        : "Fin de match non confirmée. Vérifie le score et réessaie.");
    }
  };

  // « Annuler le match » : un essai, ou un coup d'envoi lancé par erreur. Toutes ses actions sont effacées
  // (score, fautes et feuilles de stats suivent) et il redevient « à venir », à 0-0.
  const [cancelling, setCancelling] = useState(false);
  const cancelMatch = async () => {
    if (cancelling) return;
    const next = m.status === "finished" && m.nextMatchId !== null ? t.matches.find((x) => x.id === m.nextMatchId) : null;
    if (next && next.status !== "scheduled")
      return flash("Le match suivant a déjà commencé : celui-ci ne peut plus être annulé.");
    if (!confirm("Annuler ce match ?\n\nToutes les actions saisies sont effacées et le match redevient « à venir », à 0-0."))
      return;
    if (!essai() && !navigator.onLine) return flash("Hors ligne : reconnecte-toi avant d’annuler le match.");
    setCancelling(true);
    try {
      // les actions de ce match encore en attente ne partiront plus
      const rest = getLocal<Pending[]>(QUEUE_KEY, []).filter((p) => p.match_id !== m.id);
      setLocal(QUEUE_KEY, rest);
      setQueue(rest);
      const winner = m.scoreA > m.scoreB ? m.teamA : m.scoreB > m.scoreA ? m.teamB : null;
      // d'abord « à venir » : pendant l'effacement, un match terminé ne déplace plus son qualifié
      if (!(await setMatch({ status: "scheduled", quarter: 1, started_at: null, finished_at: null }))) return;
      // puis chaque action, 4 par 4 ; on relit la liste au cas où une action arrivait encore d'un autre appareil
      for (let round = 0; round < 5; round++) {
        const ids = await playIds(m.id);
        if (ids === null) return flash("Base injoignable. Appuie de nouveau sur « Annuler le match ».");
        if (!ids.length) break;
        for (let i = 0; i < ids.length; i += 4) {
          const res = await Promise.all(ids.slice(i, i + 4).map((id) => call("delete_play", { p_play_id: id })));
          if (res.some((r) => r.error)) return flash("Effacement interrompu. Appuie de nouveau sur « Annuler le match ».");
        }
      }
      // le vainqueur avait pris sa place au tour suivant : elle redevient libre
      if (next && winner !== null && (m.nextSlot === "B" ? next.teamB : next.teamA) === winner) {
        const res = await saveMatch({ id: next.id, [m.nextSlot === "B" ? "team_b_id" : "team_a_id"]: null });
        if (!res.ok) return flash("Match annulé, mais le qualifié du tour suivant est à retirer dans le calendrier.");
      }
      setSent(m.id, []);
      flash("Match annulé : 0-0, à venir");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl p-3">
      {/* barre d'état */}
      <div className="panel sticky top-[61px] z-20 mb-3 !bg-night/95 p-3">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
          <div className="flex items-center gap-2">
            <TeamLogo team={a} size={36} />
            <span className="truncate font-cond font-extrabold uppercase">
              {a?.name}
            </span>
          </div>
          <div className="stat-num text-center text-3xl sm:text-5xl">
            {m.scoreA}
            <span className="mx-2 text-chalk/30">-</span>
            {m.scoreB}
          </div>
          <div className="flex items-center justify-end gap-2">
            <span className="truncate text-right font-cond font-extrabold uppercase">
              {b?.name}
            </span>
            <TeamLogo team={b} size={36} />
          </div>
        </div>
        {m.code && <div className="mt-2 text-center text-sm text-chalk/80">
          {m.regulationPeriods === 4 ? '4 × 8 min · temps effectif' : '2 × 15 min · temps effectif dans les 2 dernières minutes de la 2e mi-temps'}
          <div>Fautes collectives · {a?.short ?? 'A'} {m.foulsA} / {b?.short ?? 'B'} {m.foulsB}</div>
        </div>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {m.status === "scheduled" && (
            <button
              disabled={!a || !b}
              onClick={() => setMatch({ status: "live", quarter: 1 })}
              className="btn btn-primary !py-2 text-xs"
            >
              <Play size={14} /> Coup d’envoi
            </button>
          )}
          {m.status === "live" && (
            <>
              <div className="flex items-center gap-1 rounded-full bg-white/5 p-1">
                <button
                  onClick={() =>
                    setMatch({ quarter: Math.max(1, m.period - 1) })
                  }
                  className="grid h-8 w-8 place-items-center rounded-full bg-white/10"
                  aria-label="Période précédente"
                >
                  <Minus size={14} />
                </button>
                <span className="px-2 font-cond text-sm font-bold uppercase">
                  {periodLabel(m.period, m.regulationPeriods)}
                </span>
                <button
                  onClick={() => setMatch({ quarter: m.period + 1 })}
                  className="grid h-8 w-8 place-items-center rounded-full bg-white/10"
                  aria-label="Période suivante"
                >
                  <Plus size={14} />
                </button>
              </div>
              <button
                onClick={finish}
                className="btn !bg-win !py-2 text-xs text-ink"
              >
                <Flag size={14} /> Fin du match
              </button>
            </>
          )}
          {m.status === "finished" && (
            <span className="rounded-full bg-white/10 px-3 py-1 font-cond text-xs font-bold uppercase">
              Match terminé · corrections possibles
            </span>
          )}
          {(m.status !== "scheduled" || plays.length > 0) && (
            <button
              onClick={cancelMatch}
              disabled={cancelling}
              className="btn btn-ghost !py-2 text-xs text-flame-hot"
            >
              <RotateCcw size={14} /> {cancelling ? "Annulation…" : "Annuler le match"}
            </button>
          )}
          <button
            onClick={undo}
            className="btn btn-ghost ml-auto !py-2 text-xs"
          >
            <Undo2 size={14} /> Annuler
          </button>
          <span
            className={`flex items-center gap-1 rounded-full px-3 py-1.5 font-cond text-xs font-bold uppercase ${online && !queue.length ? "bg-win/15 text-win" : "bg-amber/15 text-amber"}`}
          >
            {online ? <Wifi size={14} /> : <WifiOff size={14} />}
            {queue.length ? `${queue.length} en attente` : online ? "Synchro OK" : "Hors ligne"}
          </span>
        </div>
      </div>

      {m.status === "scheduled" && (
        <div className="mb-3 rounded-2xl bg-amber/10 p-4 text-sm ring-1 ring-amber/30">
          <div className="font-cond text-base font-extrabold uppercase tracking-wider text-amber">Avant le coup d’envoi</div>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-chalk/80">
            <li>Vérifie les dossards : bouton <b className="text-chalk"># Dossards</b> de chaque équipe.</li>
            <li>Touche « Banc » pour passer les 5 de départ sur <b className="text-chalk">Terrain</b>.</li>
            <li>Appuie sur <b className="text-chalk">Coup d’envoi</b> : le match passe en direct sur le site.</li>
          </ol>
        </div>
      )}

      <StreamField m={m} onSave={(v) => setMatch({ youtube_id: v })} />

      <div className="grid gap-3 md:grid-cols-2">
        {[a, b].map(
          (team) =>
            team && (
              <TeamPad
                key={team.id}
                t={t}
                team={team}
                matchId={m.id}
                onCourt={onCourt}
                toggle={(pid) => setOnCourt((o) => ({ ...o, [pid]: !o[pid] }))}
                onPick={(player) => { actionRecorded.current = false; setSelected({ player, team }); }}
              />
            ),
        )}
      </div>

      {/* aide */}
      <div className="mt-4">
        <button onClick={() => setHelp((h) => !h)} className="flex items-center gap-2 font-cond text-xs font-bold uppercase tracking-widest text-chalk/60 hover:text-chalk">
          <HelpCircle size={14} /> {help ? "Masquer l’aide" : "Aide : que faire si…"}
        </button>
        {help && (
          <dl className="mt-3 grid gap-x-6 gap-y-3 rounded-2xl bg-white/[0.03] p-4 text-sm ring-1 ring-white/10 md:grid-cols-2">
            {HELP.map(([q, r]) => (
              <div key={q}>
                <dt className="font-cond font-extrabold uppercase text-chalk">{q}</dt>
                <dd className="text-chalk/65">{r}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      {/* journal */}
      <div className="mt-6">
        <div className="eyebrow mb-2">Journal ({plays.length})</div>
        <div className="flex flex-col gap-1">
          {[...plays]
            .reverse()
            .slice(0, 25)
            .map((p) =>
              editing?.id === p.id ? (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg bg-amber/10 px-3 py-2 text-sm ring-1 ring-amber/40"
                >
                  <select
                    value={editing.kind}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        kind: e.target.value as PlayKind,
                      })
                    }
                    className="rounded-md bg-ink px-2 py-1.5 font-cond font-bold uppercase"
                  >
                    {ACTIONS.map((x) => (
                      <option key={x.kind} value={x.kind}>
                        {x.label} {x.sub ?? ""}
                      </option>
                    ))}
                  </select>
                  <select
                    value={editing.playerId ?? ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        playerId: e.target.value
                          ? Number(e.target.value)
                          : null,
                      })
                    }
                    className="min-w-0 flex-1 rounded-md bg-ink px-2 py-1.5"
                  >
                    <option value="">Équipe (sans joueur)</option>
                    {[...t.players.values()]
                      .filter((pl) => pl.teamId === editing.teamId)
                      .sort((x, y) => (x.number ?? 99) - (y.number ?? 99))
                      .map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.number !== null ? `#${pl.number} ` : ""}
                          {pl.name}
                        </option>
                      ))}
                  </select>
                  <button
                    onClick={saveEdit}
                    className="grid h-8 w-8 place-items-center rounded-full bg-emerald-600"
                    aria-label="Enregistrer la correction"
                  >
                    <Check size={15} />
                  </button>
                  <button
                    onClick={() => setEditing(null)}
                    className="grid h-8 w-8 place-items-center rounded-full bg-white/10"
                    aria-label="Annuler"
                  >
                    <X size={15} />
                  </button>
                </div>
              ) : (
                <div
                  key={p.id}
                  className="flex items-center gap-3 rounded-lg bg-white/[0.03] px-3 py-2 text-sm"
                >
                  <span className="w-12 font-cond text-xs text-chalk/40">
                    {periodLabel(p.period, m.regulationPeriods)}
                  </span>
                  <span className={`w-16 shrink-0 whitespace-nowrap font-cond font-extrabold uppercase ${p.kind.endsWith("_miss") ? "text-chalk/55" : ""}`}>
                    {(() => {
                      const ac = ACTIONS.find((x) => x.kind === p.kind);
                      return ac ? (ac.tag ?? ac.label) : p.kind;
                    })()}
                  </span>
                  <span className="flex-1 truncate">
                    {p.playerId
                      ? t.players.get(p.playerId)?.name
                      : t.teams.get(p.teamId ?? -1)?.name}
                  </span>
                  <span className="stat-num text-lg">
                    {p.scoreA}-{p.scoreB}
                  </span>
                  {p.kind !== "period" &&
                    p.kind !== "note" &&
                    p.kind !== "timeout" && (
                      <button
                        onClick={() =>
                          setEditing({
                            id: p.id,
                            teamId: p.teamId,
                            playerId: p.playerId,
                            kind: p.kind,
                          })
                        }
                        className="text-chalk/40 hover:text-amber"
                        aria-label="Corriger"
                      >
                        <Pencil size={14} />
                      </button>
                    )}
                  <button
                    onClick={async () => {
                      if (!confirm("Supprimer cette action ?")) return;
                      const { error } = await call("delete_play", { p_play_id: p.id });
                      if (error) setRefused(refusOf(error) ?? "Suppression impossible. Vérifie la connexion et réessaie.");
                      else flash("Action supprimée");
                    }}
                    className="text-chalk/40 hover:text-flame-hot"
                    aria-label="Supprimer"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ),
            )}
        </div>
      </div>

      {/* sélecteur d'action */}
      <AnimatePresence>
        {selected && (
          <motion.div
            className="fixed inset-0 z-50 flex items-end bg-black/70 md:items-center md:justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelected(null)}
          >
            <motion.div
              className="w-full rounded-t-3xl bg-night p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:max-w-md md:rounded-3xl"
              initial={{ y: 60 }}
              animate={{ y: 0 }}
              exit={{ y: 60 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center gap-3">
                {selected.player ? (
                  <Avatar
                    src={selected.player.avatar}
                    name={selected.player.name}
                    size={44}
                    color={selected.team.color}
                  />
                ) : (
                  <TeamLogo team={selected.team} size={44} />
                )}
                <div>
                  <div className="font-cond text-lg font-extrabold uppercase">
                    {selected.player?.name ?? `Équipe ${selected.team.name}`}
                  </div>
                  <div className="text-xs text-muted">
                    {selected.team.name}{" "}
                    {selected.player?.number !== null && selected.player
                      ? `· #${selected.player.number}`
                      : ""}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {ACTIONS.map((ac) => (
                  <button
                    key={ac.kind}
                    onClick={() =>
                      record(ac.kind, selected.team, selected.player)
                    }
                    className={`${ac.cls} flex flex-col items-center justify-center rounded-2xl text-white active:scale-95 ${ac.miss ? "h-14 bg-white/[0.06] ring-2 ring-inset" : "h-20 shadow-lg"}`}
                  >
                    <span className={`font-display leading-none ${ac.miss ? "text-xl text-chalk/85" : "text-3xl"}`}>
                      {ac.label}
                    </span>
                    {ac.sub && (
                      <span className="font-cond text-[11px] font-bold uppercase opacity-80">
                        {ac.sub}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {assist && (
          <motion.div
            className="fixed inset-x-3 bottom-20 z-[55] mx-auto max-w-xl rounded-2xl bg-night p-3 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.9)] ring-1 ring-emerald-500/40"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
          >
            <div className="mb-2 flex items-center justify-between font-cond text-xs font-extrabold uppercase tracking-wider">
              <span className="text-emerald-400">Passe décisive ? (facultatif)</span>
              <button onClick={() => setAssist(null)} className="rounded-full bg-white/10 px-3 py-1 text-chalk/80">Aucune</button>
            </div>
            <div className="flex flex-wrap gap-2">
              {mates(t, assist, onCourt).map((p) => (
                <button key={p.id} onClick={() => recordAssist(p)} className="flex items-center gap-2 rounded-xl bg-emerald-600/90 px-3 py-2 font-cond text-sm font-extrabold uppercase text-white active:scale-95">
                  <span className="font-display text-lg leading-none">{p.number ?? "–"}</span>
                  <span className="max-w-[9rem] truncate">{p.name.split(" ")[0]}</span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {refused && (
        <div role="alert" className="fixed inset-x-3 bottom-20 z-[61] mx-auto flex max-w-xl items-start gap-3 rounded-2xl bg-flame px-4 py-3 text-sm font-semibold text-chalk shadow-xl">
          <span className="flex-1">{refused}</span>
          <button onClick={() => setRefused(null)} className="shrink-0 rounded-full bg-ink/30 px-3 py-1 font-cond text-xs font-extrabold uppercase tracking-wider">
            Compris
          </button>
        </div>
      )}

      <AnimatePresence>
        {toast && (
          <motion.div
            className="fixed inset-x-0 bottom-6 z-[60] mx-auto w-fit rounded-full bg-chalk px-5 py-2.5 font-cond text-sm font-extrabold uppercase text-ink shadow-xl"
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 30, opacity: 0 }}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Coéquipiers proposés pour la passe : ceux sur le terrain d'abord (sinon tout l'effectif), sans le marqueur. */
function mates(t: Tournament, a: { team: Team; scorer: Player }, onCourt: Record<number, boolean>) {
  const all = [...t.players.values()].filter((p) => p.teamId === a.team.id && p.id !== a.scorer.id);
  const court = all.filter((p) => onCourt[p.id]);
  return (court.length ? court : all).sort((x, y) => (x.number ?? 99) - (y.number ?? 99)).slice(0, 12);
}

const HELP: [string, string][] = [
  ["Mauvais joueur ou mauvaise action", "Dans le journal, touche le crayon : choisis le bon joueur ou le bon type. Le score et les fiches se recalculent."],
  ["Action en trop", "« Annuler » retire TA dernière action (jamais celle de l’autre statisticien). Pour une action plus ancienne : la corbeille dans le journal."],
  ["Je ne sais pas qui a marqué", "« Action équipe » : les points comptent pour l’équipe. Tu pourras mettre le bon joueur plus tard avec le crayon."],
  ["Joueur absent de la liste", "Le bouton + à côté du nom de l’équipe : numéro et nom. Il apparaît tout de suite."],
  ["Numéro manquant ou faux", "« # Dossards » : tape les numéros directement dans la liste. Enregistré dès que tu changes de case."],
  ["Changement de joueur", "Touche « Terrain » / « Banc » sur la carte du joueur. Ceux du terrain passent en haut de la liste."],
  ["Réseau coupé", "Continue de saisir : les actions attendent sur ce téléphone (« en attente ») et partent toutes seules au retour du réseau. Rien n’est compté deux fois."],
  ["Deux statisticiens sur le même match", "Possible : chacun saisit, rien n’est compté en double. Mieux : un par équipe."],
  ["Match lancé pour un essai ou par erreur", "« Annuler le match » efface toutes ses actions et le remet « à venir », à 0-0. Le score revient à zéro sur le site."],
  ["Mi-temps, prolongation", "Les flèches − / + changent la période. Une égalité à la fin : passe en prolongation, la clôture est refusée tant que c’est égal."],
  ["Fautes", "4 fautes : le joueur est signalé exclu. Les fautes d’équipe de la période s’affichent sous le score."],
  ["Fin du match", "« Fin du match » valide le score. Le vainqueur passe au tour suivant. Une correction reste possible après."],
  ["Passe décisive", "Après un panier, une barre verte propose les coéquipiers : un geste, ou « Aucune »."],
  ["Tir raté", "Sous +2, +3 et +1 : « Raté 2 pts », « Raté 3 pts », « Raté lancer ». 0 point, compté à part sur la feuille de match (réussis / tentés)."],
];

function StreamField({ m, onSave }: { m: Match; onSave: (v: string) => void }) {
  const [v, setV] = useState(m.stream ?? "");
  const parse = parseYouTube;
  return (
    <form
      className="mb-3 flex gap-2"
      onSubmit={(e) => (e.preventDefault(), onSave(parse(v)))}
    >
      <input
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder="Lien du direct YouTube"
        className="min-w-0 flex-1 rounded-xl bg-white/5 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-amber"
      />
      <button className="btn btn-ghost !py-2 text-xs">Enregistrer</button>
    </form>
  );
}

function TeamPad({
  t,
  team,
  matchId,
  onCourt,
  toggle,
  onPick,
}: {
  t: Tournament;
  team: Team;
  matchId: number;
  onCourt: Record<number, boolean>;
  toggle: (pid: number) => void;
  onPick: (p: Player | null) => void;
}) {
  const roster = useMemo(
    () =>
      [...t.players.values()]
        .filter((p) => p.teamId === team.id)
        .sort(
          (x, y) =>
            Number(!!onCourt[y.id]) - Number(!!onCourt[x.id]) ||
            (x.number ?? 99) - (y.number ?? 99),
        ),
    [t, team, onCourt],
  );
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [num, setNum] = useState("");
  const [numbering, setNumbering] = useState(false);
  const missing = roster.filter((p) => p.number === null).length;
  const onCourtCount = roster.filter((p) => onCourt[p.id]).length;
  const saveNumber = async (p: Player, raw: string) => {
    const v = raw.trim() === "" ? null : Number(raw);
    if (v !== null && (!Number.isInteger(v) || v < 0 || v > 99)) return alert("Un dossard va de 0 à 99.");
    if (v === p.number) return;
    const twin = v !== null && roster.find((x) => x.id !== p.id && x.number === v);
    if (twin && !confirm(`Le n°${v} est déjà celui de ${twin.name}. L’enregistrer quand même ?`)) return;
    const res = await savePlayer({ id: p.id, number: v });
    if (!res.ok) alert(res.error ?? "Numéro non enregistré");
  };
  return (
    <div
      className="rounded-2xl border-t-4 bg-white/[0.03] p-3"
      style={{ borderColor: team.color }}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="block truncate font-display text-2xl">{team.name}</span>
          <span className={`font-cond text-[11px] font-bold uppercase tracking-wider ${onCourtCount > 5 ? "text-flame-hot" : "text-chalk/50"}`}>
            {onCourtCount}/5 sur le terrain{onCourtCount > 5 ? " · trop !" : ""}
          </span>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setNumbering((x) => !x)}
            className={`flex items-center gap-1 rounded-full px-3 py-1 font-cond text-xs font-bold uppercase ${numbering ? "bg-amber text-ink" : missing ? "bg-amber/20 text-amber ring-1 ring-amber/40" : "bg-white/10"}`}
          >
            <Hash size={12} /> {numbering ? "Terminé" : missing ? `Dossards · ${missing} à saisir` : "Dossards"}
          </button>
          <button
            onClick={() => onPick(null)}
            className="rounded-full bg-white/10 px-3 py-1 font-cond text-xs font-bold uppercase"
          >
            Action équipe
          </button>
          <button
            onClick={() => setAdding((x) => !x)}
            className="grid h-7 w-7 place-items-center rounded-full bg-white/10"
            aria-label="Ajouter un joueur"
          >
            <UserPlus size={14} />
          </button>
        </div>
      </div>
      {adding && (
        <form
          className="mb-3 flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const res = await savePlayer({
              name: name.trim(),
              number: num ? Number(num) : null,
              team_id: team.id,
            });
            if (!res.ok) return alert(res.error ?? "Ajout impossible");
            setName("");
            setNum("");
            setAdding(false);
          }}
        >
          <input
            value={num}
            onChange={(e) => setNum(e.target.value)}
            placeholder="#"
            inputMode="numeric"
            className="w-14 rounded-lg bg-white/5 px-2 py-2 text-sm ring-1 ring-white/10"
          />
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="NOM Prénom"
            className="min-w-0 flex-1 rounded-lg bg-white/5 px-3 py-2 text-sm ring-1 ring-white/10"
          />
          <button className="btn btn-amber !px-3 !py-2 text-xs">Ajouter</button>
        </form>
      )}
      {numbering && (
        <div className="mb-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {[...roster].sort((x, y) => x.name.localeCompare(y.name)).map((p) => (
            <label key={p.id} className="flex items-center gap-2 rounded-lg bg-white/[0.04] px-2 py-1.5">
              <input
                defaultValue={p.number ?? ""}
                inputMode="numeric"
                maxLength={2}
                aria-label={`Dossard de ${p.name}`}
                onBlur={(e) => saveNumber(p, e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                className={`h-10 w-12 rounded-lg bg-ink text-center font-display text-xl outline-none ring-1 focus:ring-amber ${p.number === null ? "ring-amber/60" : "ring-white/15"}`}
              />
              <span className="min-w-0 truncate font-cond text-sm font-bold uppercase">{p.name}</span>
            </label>
          ))}
        </div>
      )}
      <div className={`grid grid-cols-2 gap-2 sm:grid-cols-3 ${numbering ? "hidden" : ""}`}>
        {roster.map((p) => {
          const l = t.stats.find(
            (s) => s.matchId === matchId && s.playerId === p.id,
          );
          const on = !!onCourt[p.id];
          return (
            <div
              key={p.id}
              className={`relative rounded-xl p-2 transition ${on ? "bg-white/10 ring-1 ring-white/20" : "bg-white/[0.02] opacity-60"}`}
            >
              <button
                onClick={() => onPick(p)}
                className="flex w-full items-center gap-2 text-left"
              >
                <span
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-lg font-display text-xl"
                  style={{ background: on ? team.color : "#1e293b" }}
                >
                  {p.number ?? "–"}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-cond text-sm font-extrabold uppercase leading-tight">
                    {p.name}
                  </span>
                  <span className="block font-cond text-[11px] text-chalk/50">
                    {l?.pts ?? 0} pts · {(l?.fouls ?? 0) >= 4 ? "4 fautes · exclu" : `${l?.fouls ?? 0} fte`}
                  </span>
                </span>
              </button>
              <button
                onClick={() => toggle(p.id)}
                aria-label={on ? `${p.name} : passer au banc` : `${p.name} : faire entrer sur le terrain`}
                className={`absolute -right-1.5 -top-2 rounded-full px-2.5 py-1 font-cond text-[11px] font-extrabold uppercase tracking-wide shadow-md ring-2 ring-ink after:absolute after:-inset-2 after:content-[''] ${on ? "bg-win text-ink" : "bg-slate-600 text-chalk"}`}
              >
                {on ? "Terrain" : "Banc"}
              </button>
              {(l?.fouls ?? 0) >= 4 && (
                <span
                  className="absolute bottom-1 right-1 h-2 w-2 rounded-full bg-flame-hot"
                  title="Quatrième faute individuelle · joueur exclu"
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
