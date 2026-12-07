import { useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Check, Crown, ExternalLink, Eye, Flame, Gavel, Megaphone, RotateCcw, Timer, Users } from 'lucide-react';
import type { Tournament } from '../data/types';
import { EVENT } from '../config/event';
import { editionTeamIds } from '../lib/edition';
import { dunkEngine, dunkMessage, dunkTotal, fmtNote, leaderOf, roundLabel, secondsLeft, simulateCrowd, useDunk, type DunkPassage } from '../lib/dunk';
import { dunkerOf } from '../components/Dunk';
import { Card, inputCls } from './ui';

/* ------------------------------------------------------------------
   Régie du concours de dunk : 4 boutons, dans l'ordre.
   1 Annoncer → 2 Ouvrir le vote → 3 Notes des juges → 4 Révéler
   Le vote se ferme tout seul à la fin du compte à rebours.
------------------------------------------------------------------- */

const STEPS = [
  { id: 'annonce', label: 'Annoncer', icon: Megaphone },
  { id: 'vote', label: 'Vote du public', icon: Users },
  { id: 'juges', label: 'Juges', icon: Gavel },
  { id: 'revele', label: 'Révéler', icon: Eye },
] as const;

const parseNote = (s: string) => {
  const n = Number(s.replace(',', '.').trim());
  return s.trim() && n >= 5 && n <= 10 && n * 2 === Math.floor(n * 2) ? n : null;
};

export default function DunkRegie({ t, onScreen, champion, onChampion }: { t: Tournament; onScreen: () => void; champion: boolean; onChampion: (on: boolean) => void }) {
  const engine = useMemo(() => dunkEngine(), []);
  const d = useDunk(engine, { withCount: true, poll: 4000 });
  const [round, setRound] = useState(1);
  const [playerId, setPlayerId] = useState('');
  const [name, setName] = useState('');
  const [secs, setSecs] = useState(30);
  const [crowd, setCrowd] = useState(true);
  const [judges, setJudges] = useState(['', '', '', '']);
  const [fixing, setFixing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const stopCrowd = useRef<() => void>(() => {});
  const closing = useRef<number | null>(null);

  const p = d.running;
  const last = d.passages.filter((x) => x.status === 'revele').at(-1) ?? null;
  const left = secondsLeft(p, d.now());
  const essai = engine.kind !== 'live';
  const teams = editionTeamIds(t, EVENT.currentEdition);
  const players = [...t.players.values()].filter((x) => x.teamId !== null && teams.includes(x.teamId) && x.id >= 1000).sort((a, b) => a.name.localeCompare(b.name, 'fr'));

  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    if (busy) return false;
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      if (ok) setMsg({ ok: true, text: ok });
      await d.refresh();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: dunkMessage(e) });
      await d.refresh();
      return false;
    } finally {
      setBusy(false);
    }
  };

  // fin du compte à rebours (+3 s de tolérance réseau) : la régie clôt le vote toute seule
  const due = p?.status === 'vote' && p.voteEndsAt !== null && d.now() > p.voteEndsAt + 3500;
  useEffect(() => {
    if (!due || !p || closing.current === p.id) return;
    closing.current = p.id;
    void engine.cloreVote(p.id).then(d.refresh, d.refresh);
  }, [due, p, engine, d.refresh]);

  useEffect(() => () => stopCrowd.current(), []);
  // un message de réussite ne survit pas à l'étape suivante
  useEffect(() => setMsg((m) => (m?.ok ? null : m)), [p?.id, p?.status]);

  const annoncer = () =>
    act(async () => {
      const pid = playerId ? Number(playerId) : null;
      await engine.annoncer(round, pid, pid ? null : name);
      setPlayerId('');
      setName('');
      setJudges(['', '', '', '']);
      setFixing(null);
      onScreen();
    }, 'Annoncé : l’écran géant et les téléphones l’affichent.');

  const ouvrir = () =>
    act(async () => {
      await engine.ouvrirVote(p!.id, secs);
      stopCrowd.current();
      if (essai && crowd) stopCrowd.current = simulateCrowd(engine, p!.id, secs, 45);
    }, `Vote ouvert : ${secs} secondes.`);

  const notes = judges.map(parseNote);
  const notesOk = notes.every((n) => n !== null);
  const reveler = (id: number) =>
    act(async () => {
      await engine.juges(id, notes as number[]);
      if (fixing === null) await engine.reveler(id);
      setFixing(null);
    }, fixing === null ? 'Révélé ! Regarde l’écran.' : 'Notes corrigées : le total est à jour partout.');

  // la finale (tour 3) : son vainqueur peut être sacré à l'écran et sur les téléphones
  const finale = leaderOf(d.passages, 3);

  // l'étape à faire maintenant (les juges et la révélation se font sur le même écran)
  const active = !p ? 0 : p.status === 'juges' ? 2 : 1;

  return (
    <Card className="space-y-5 ring-1 ring-crimson/30">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Flame className="text-crimson" size={22} />
          <div>
            <div className="font-display text-2xl leading-none">Slam dunk · le public 5e juge</div>
            <div className="mt-1 text-xs text-chalk/55">{essai ? 'Mode essai : tout reste sur cet appareil.' : 'Base en direct : chaque étape part sur tous les téléphones et l’écran.'}</div>
          </div>
        </div>
        <div className="flex gap-2">
          <a href="/ecran" target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-full bg-white/8 px-3 py-1.5 font-cond text-xs font-bold uppercase tracking-wider ring-1 ring-white/10 hover:bg-white/15">
            Écran <ExternalLink size={12} />
          </a>
          <a href="/slam-dunk" target="_blank" rel="noreferrer" className="flex items-center gap-1 rounded-full bg-white/8 px-3 py-1.5 font-cond text-xs font-bold uppercase tracking-wider ring-1 ring-white/10 hover:bg-white/15">
            Page du public <ExternalLink size={12} />
          </a>
          <a href="/slam-dunk/demo" target="_blank" rel="noreferrer" className="hidden items-center gap-1 rounded-full bg-white/8 px-3 py-1.5 font-cond text-xs font-bold uppercase tracking-wider ring-1 ring-white/10 hover:bg-white/15 lg:flex">
            Démo complète <ExternalLink size={12} />
          </a>
        </div>
      </div>

      {d.state === 'setup' && (
        <p className="rounded-xl bg-amber/10 p-3 text-sm text-amber ring-1 ring-amber/30">
          Le concours n’est pas encore installé sur la base : dans Supabase → SQL Editor, lance <code>supabase/nouveau-projet/09_dunk_cinquieme_juge.sql</code>. En attendant, essaie-le en mode essai.
        </p>
      )}
      {d.state === 'offline' && <p className="text-sm text-crimson-hot">Pas de réseau : la régie réessaie toute seule.</p>}

      {d.state === 'ready' && (
        <>
          {/* les 4 étapes */}
          <ol className="grid grid-cols-4 gap-1.5">
            {STEPS.map((s, i) => {
              const done = i < active;
              const on = i === active || (active === 2 && i === 3);
              return (
                <li key={s.id} className={`flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-center ring-1 ${on ? 'bg-crimson/20 ring-crimson/60' : done ? 'bg-win/10 ring-win/30' : 'bg-white/[0.03] ring-white/8'}`}>
                  {done ? <Check size={16} className="text-win" /> : <s.icon size={16} className={on ? 'text-crimson-hot' : 'text-chalk/40'} />}
                  <span className={`font-cond text-[10px] font-extrabold uppercase tracking-wider sm:text-xs ${on ? 'text-chalk' : 'text-chalk/50'}`}>
                    {i + 1}. {s.label}
                  </span>
                </li>
              );
            })}
          </ol>

          {/* 1. annoncer */}
          {!p && (
            <div className="space-y-3">
              <div className="flex gap-1.5">
                {[1, 2, 3].map((r) => (
                  <button key={r} onClick={() => setRound(r)} className={`flex-1 rounded-xl py-2 font-cond text-sm font-bold uppercase tracking-wider ring-1 ${round === r ? 'bg-amber text-ink ring-amber' : 'bg-white/[0.04] ring-white/10'}`}>
                    {roundLabel(r)}
                  </button>
                ))}
              </div>
              {players.length > 0 && (
                <select value={playerId} onChange={(e) => (setPlayerId(e.target.value), setName(''))} className={inputCls} aria-label="Joueur inscrit">
                  <option value="">Joueur inscrit…</option>
                  {players.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name} · {t.teams.get(x.teamId!)?.name}
                    </option>
                  ))}
                </select>
              )}
              <input value={name} onChange={(e) => (setName(e.target.value), setPlayerId(''))} placeholder={players.length ? '… ou un nom libre (invité)' : 'Nom du dunkeur'} className={`${inputCls} font-cond text-lg font-bold uppercase`} maxLength={60} aria-label="Nom du dunkeur" />
              <button onClick={() => void annoncer()} disabled={busy || (!playerId && !name.trim())} className="btn btn-primary w-full !py-4 text-base">
                <Megaphone size={18} /> 1. Annoncer le dunkeur
              </button>
              <p className="text-xs text-chalk/45">L’écran géant passe tout seul sur le concours.</p>
            </div>
          )}

          {/* passage en cours */}
          {p && (
            <div className="space-y-4">
              <Current t={t} p={p} />

              {p.status === 'annonce' && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Timer size={16} className="text-chalk/50" />
                    {[20, 30, 45].map((s) => (
                      <button key={s} onClick={() => setSecs(s)} className={`rounded-full px-3 py-1.5 font-cond text-sm font-bold ring-1 ${secs === s ? 'bg-amber text-ink ring-amber' : 'bg-white/[0.04] ring-white/10'}`}>
                        {s} s
                      </button>
                    ))}
                  </div>
                  {essai && (
                    <label className="flex items-center gap-2 text-sm text-chalk/70">
                      <input type="checkbox" checked={crowd} onChange={(e) => setCrowd(e.target.checked)} className="accent-amber" />
                      Simuler une foule de 45 téléphones (essai uniquement)
                    </label>
                  )}
                  <button onClick={() => void ouvrir()} disabled={busy} className="btn btn-primary w-full !py-4 text-base">
                    <Users size={18} /> 2. Ouvrir le vote ({secs} s)
                  </button>
                  <p className="text-xs text-chalk/45">À lancer juste après le dunk.</p>
                </div>
              )}

              {p.status === 'vote' && (
                <div className="flex items-center gap-4 rounded-2xl bg-crimson/12 p-4 ring-1 ring-crimson/40">
                  <div className="font-display text-6xl leading-none tabular-nums">{Math.ceil(left)}</div>
                  <div className="flex-1">
                    <div className="font-cond text-sm font-extrabold uppercase tracking-wider">{left > 0 ? 'Vote en cours' : 'Clôture…'}</div>
                    <div className="text-sm text-chalk/65">
                      {d.count ?? 0} vote{(d.count ?? 0) > 1 ? 's' : ''} reçu{(d.count ?? 0) > 1 ? 's' : ''}
                      {essai && crowd ? ' (foule simulée)' : ''}
                    </div>
                  </div>
                  <button onClick={() => void act(() => engine.cloreVote(p.id), 'Vote clos.')} disabled={busy} className="btn btn-ghost !px-3 !py-2 text-xs">
                    Clore maintenant
                  </button>
                </div>
              )}

              {p.status === 'juges' && (
                <div className="space-y-3">
                  <div className="rounded-xl bg-white/[0.04] px-4 py-3 text-sm ring-1 ring-white/10">
                    Note du public figée : <b className="text-crimson-hot">{fmtNote(p.publicNote)}</b> ({p.publicVotes} vote{p.publicVotes > 1 ? 's' : ''}). Elle reste secrète jusqu’à la révélation.
                  </div>
                  <JudgeInputs judges={judges} setJudges={setJudges} onEnter={() => notesOk && void reveler(p.id)} />
                  <button onClick={() => void reveler(p.id)} disabled={busy || !notesOk} className="btn btn-primary w-full !py-4 text-base">
                    <Eye size={18} /> 4. Révéler à l’écran
                  </button>
                </div>
              )}

              <button
                onClick={() => {
                  if (confirm('Annuler ce passage ? Il disparaît du classement (à utiliser en cas d’erreur).')) {
                    stopCrowd.current();
                    void act(() => engine.annuler(p.id), 'Passage annulé.');
                  }
                }}
                disabled={busy}
                className="flex items-center gap-1.5 text-xs text-chalk/45 hover:text-crimson-hot"
              >
                <Ban size={13} /> Annuler ce passage (erreur)
              </button>
            </div>
          )}

          {/* le sacre : une fois la finale jouée */}
          {!p && finale && (
            <div className={`flex flex-wrap items-center gap-3 rounded-2xl p-4 ring-1 ${champion ? 'bg-amber/15 ring-amber/50' : 'bg-white/[0.03] ring-white/10'}`}>
              <Crown size={22} className="shrink-0 text-amber" />
              <div className="min-w-0 flex-1">
                <div className="font-cond text-xs font-bold uppercase tracking-widest text-chalk/45">{champion ? 'À l’écran : le sacre' : 'Finale · en tête'}</div>
                <div className="flex items-baseline gap-2 font-cond text-lg font-extrabold uppercase">
                  <span className="min-w-0 truncate">{finale.tie ? 'Égalité en tête' : dunkerOf(t, finale.top).name}</span>
                  <span className="shrink-0 font-display text-xl tabular-nums text-amber">{fmtNote(dunkTotal(finale.top))}</span>
                </div>
              </div>
              <button onClick={() => onChampion(!champion)} className={`btn !py-2.5 text-sm ${champion ? 'btn-ghost' : 'btn-primary'}`}>
                {champion ? 'Retirer le sacre' : finale.tie ? 'Afficher l’égalité' : 'Sacrer le champion'}
              </button>
            </div>
          )}

          {/* dernier résultat + correction */}
          {!p && last && (
            <div className="space-y-3 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-cond text-xs font-bold uppercase tracking-widest text-chalk/45">Dernier passage · {roundLabel(last.round)}</div>
                  <div className="truncate font-cond text-lg font-extrabold uppercase">{dunkerOf(t, last).name}</div>
                  <div className="text-xs text-chalk/55">
                    Juges {(last.judgeNotes ?? []).map(fmtNote).join(' · ')} · Public {fmtNote(last.publicNote)} ({last.publicVotes})
                  </div>
                </div>
                <div className="font-display text-4xl leading-none tabular-nums">{fmtNote(dunkTotal(last))}</div>
              </div>
              {fixing === last.id ? (
                <>
                  <JudgeInputs judges={judges} setJudges={setJudges} onEnter={() => notesOk && void reveler(last.id)} />
                  <div className="flex gap-2">
                    <button onClick={() => void reveler(last.id)} disabled={busy || !notesOk} className="btn btn-primary flex-1 !py-2.5 text-sm">
                      Enregistrer la correction
                    </button>
                    <button onClick={() => setFixing(null)} className="btn btn-ghost !py-2.5 text-sm">
                      Fermer
                    </button>
                  </div>
                </>
              ) : (
                <button onClick={() => (setFixing(last.id), setJudges((last.judgeNotes ?? []).map((n) => String(n).replace('.', ','))))} className="flex items-center gap-1.5 text-xs text-chalk/55 hover:text-chalk">
                  <RotateCcw size={13} /> Corriger une note des juges
                </button>
              )}
            </div>
          )}
        </>
      )}

      {msg && <p className={`text-sm ${msg.ok ? 'text-win' : 'text-crimson-hot'}`}>{msg.text}</p>}

      {d.state === 'ready' && d.passages.length > 0 && !p && (
        <button
          onClick={() => {
            if (confirm(essai ? 'Effacer tous les passages d’essai de cet appareil ?' : 'Effacer TOUS les passages du concours (essais compris) ? Les votes seront perdus. Réservé à la Direction.')) void act(() => engine.effacer(), 'Concours remis à zéro.');
          }}
          className="text-xs text-chalk/35 underline-offset-2 hover:text-crimson-hot hover:underline"
        >
          Effacer les essais (remettre le concours à zéro)
        </button>
      )}
    </Card>
  );
}

function Current({ t, p }: { t: Tournament; p: DunkPassage }) {
  const who = dunkerOf(t, p);
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white/[0.04] px-4 py-3 ring-1 ring-white/10">
      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-crimson" />
      <div className="min-w-0 flex-1">
        <div className="font-cond text-xs font-bold uppercase tracking-widest text-chalk/45">{roundLabel(p.round)} · au dunk</div>
        <div className="truncate font-display text-3xl leading-none">{who.name}</div>
      </div>
    </div>
  );
}

function JudgeInputs({ judges, setJudges, onEnter }: { judges: string[]; setJudges: (j: string[]) => void; onEnter: () => void }) {
  return (
    <div>
      <div className="mb-1.5 font-cond text-xs font-bold uppercase tracking-widest text-chalk/50">3. Notes des 4 juges (5 à 10, demi-points acceptés)</div>
      <div className="grid grid-cols-4 gap-2">
        {judges.map((v, i) => {
          const bad = v.trim() !== '' && parseNote(v) === null;
          return (
            <input
              key={i}
              value={v}
              inputMode="decimal"
              onChange={(e) => setJudges(judges.map((x, j) => (j === i ? e.target.value : x)))}
              onKeyDown={(e) => e.key === 'Enter' && onEnter()}
              placeholder={`J${i + 1}`}
              aria-label={`Note du juge ${i + 1}`}
              className={`${inputCls} !py-3 text-center font-display !text-3xl ${bad ? '!ring-crimson' : ''}`}
            />
          );
        })}
      </div>
    </div>
  );
}
