import { useState } from 'react';
import { CalendarPlus, Pencil, Radio, Trash2, X } from 'lucide-react';
import type { Match, Tournament } from '../data/types';
import { EVENT } from '../config/event';
import { editionTeamIds } from '../lib/edition';
import { fmtDay, fmtTime, dayKey } from '../lib/format';
import { useTournament } from '../data/store';
import { TeamLogo } from '../components/ui';
import { deleteMatch, saveMatch } from './api';
import { Card, Field, Head, Help, inputCls, useToast } from './ui';
import { parseYouTube } from '../lib/stream';

const ROUNDS = ['Poule', 'Huitième de finale', 'Quart de finale', 'Demi-finale', 'Match pour la 3e place', 'Finale'];

/** Congo (Pointe-Noire) = UTC+1 toute l'année */
const toLocal = (iso: string) => new Date(+new Date(iso) + 3600e3).toISOString().slice(0, 16);
const fromLocal = (v: string) => `${v}:00+01:00`;

/** Lien YouTube collé → l'identifiant que le lecteur du site comprend. */
export function parseStream(input: string): string | null {
  const s = input.trim();
  return s ? parseYouTube(s) : null;
}
const streamLabel = (v: string | null) => (!v || v.startsWith('twitch:') ? null : `YouTube · ${v}`);

type Draft = { id?: number; a: string; b: string; when: string; round: string; stream: string };

export default function ScheduleAdmin({ t }: { t: Tournament }) {
  const ED = EVENT.currentEdition;
  const { refresh } = useTournament();
  const toast = useToast();
  const teams = editionTeamIds(t, ED).map((id) => t.teams.get(id)!);
  const matches = t.matches.filter((m) => m.editionId === ED).sort((x, y) => +new Date(x.start) - +new Date(y.start));
  const days = [...new Set(matches.map((m) => dayKey(m.start)))];
  const lastDay = t.editions.get(ED)?.startsOn;
  const blank = (): Draft => ({ a: '', b: '', when: (lastDay || new Date().toISOString().slice(0, 10)) + 'T15:00', round: 'Poule', stream: '' });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const edit = (m: Match) => setDraft({ id: m.id, a: String(m.teamA ?? ''), b: String(m.teamB ?? ''), when: toLocal(m.start), round: m.round ?? '', stream: m.stream?.startsWith('twitch:') ? '' : m.stream ?? '' });

  // même équipe deux fois à moins de 45 min : on prévient
  const clash = draft && draft.when ? matches.find((m) => m.id !== draft.id && Math.abs(+new Date(m.start) - +new Date(fromLocal(draft.when))) < 45 * 60e3 && [m.teamA, m.teamB].some((x) => x !== null && [draft.a, draft.b].includes(String(x)))) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    if (draft.a && draft.a === draft.b) return toast.show('Une équipe ne peut pas jouer contre elle-même.', false);
    setBusy(true);
    const r = await saveMatch({
      ...(draft.id ? { id: draft.id } : { status: 'scheduled', score_team_a: 0, score_team_b: 0, quarter: 1 }),
      edition_id: ED,
      team_a_id: draft.a ? Number(draft.a) : null,
      team_b_id: draft.b ? Number(draft.b) : null,
      start_time: fromLocal(draft.when),
      round: draft.round || null,
      youtube_id: parseStream(draft.stream),
    });
    setBusy(false);
    if (!r.ok) return toast.show(r.error || 'Échec', false);
    toast.show(draft.id ? 'Match mis à jour' : 'Match programmé');
    setDraft(null);
    refresh();
  };

  return (
    <div className="max-w-6xl">
      {toast.node}
      <Head
        eyebrow={`Calendrier · ${EVENT.editions[ED].label}`}
        title="Qui joue, quand"
        right={
          <button onClick={() => setDraft(blank())} className="btn btn-primary">
            <CalendarPlus size={16} /> Programmer un match
          </button>
        }
      >
        Un match programmé apparaît dans « Matchs », alimente le compte à rebours, l’écran géant (« Prochain match ») et la console de la table de marque.
      </Head>

      {draft && (
        <Card className="mb-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="font-display text-3xl">{draft.id ? 'Modifier le match' : 'Nouveau match'}</div>
            <button onClick={() => setDraft(null)} className="rounded-full p-2 text-chalk/50 hover:bg-white/10" aria-label="Fermer">
              <X size={18} />
            </button>
          </div>
          <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
            {(['a', 'b'] as const).map((k) => (
              <Field key={k} label={k === 'a' ? 'Équipe A (à gauche du score)' : 'Équipe B'} hint="Vide = « à déterminer » (ex. : vainqueur de la demi)">
                <select value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} className={inputCls}>
                  <option value="" className="bg-ink">
                    À déterminer
                  </option>
                  {teams.map((tm) => (
                    <option key={tm.id} value={tm.id} className="bg-ink">
                      {tm.name}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
            <Field label="Jour et heure (heure du Congo)">
              <input type="datetime-local" required value={draft.when} onChange={(e) => setDraft({ ...draft, when: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Tour">
              <input list="rounds" value={draft.round} onChange={(e) => setDraft({ ...draft, round: e.target.value })} className={inputCls} />
              <datalist id="rounds">
                {ROUNDS.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </Field>
            <Field label="Lien du direct" hint="Colle l’adresse du direct YouTube. Le lecteur s’affiche sur la page du match et le Live Center.">
              <input value={draft.stream} onChange={(e) => setDraft({ ...draft, stream: e.target.value })} placeholder="youtube.com/live/…" className={inputCls} />
            </Field>
            <div className="flex items-end">
              {clash && (
                <div className="rounded-xl bg-amber/10 px-3 py-2 text-sm text-amber ring-1 ring-amber/30">
                  Attention : une de ces équipes joue déjà à {fmtTime(clash.start)} ce jour-là.
                </div>
              )}
            </div>
            <div className="md:col-span-2">
              <button disabled={busy} className="btn btn-primary">
                {busy ? 'Enregistrement…' : draft.id ? 'Enregistrer' : 'Programmer'}
              </button>
            </div>
          </form>
        </Card>
      )}

      {matches.length === 0 ? (
        <Card>
          <div className="py-10 text-center">
            <div className="font-display text-3xl">Aucun match programmé</div>
            <p className="mx-auto mt-2 max-w-md text-sm text-chalk/55">
              {teams.length < 2 ? 'Annonce d’abord au moins deux équipes dans « Équipes ».' : 'Programme le match d’ouverture : son heure lancera le compte à rebours sur l’accueil.'}
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-5">
          {days.map((d) => {
            const list = matches.filter((m) => dayKey(m.start) === d);
            return (
              <Card key={d} className="!p-0">
                <div className="border-b border-white/5 px-5 py-3 font-cond text-sm font-bold uppercase tracking-[0.2em] text-amber">{fmtDay(list[0].start)}</div>
                <ul className="divide-y divide-white/5">
                  {list.map((m) => {
                    const A = m.teamA !== null ? t.teams.get(m.teamA) : null;
                    const B = m.teamB !== null ? t.teams.get(m.teamB) : null;
                    return (
                      <li key={m.id} className="flex flex-wrap items-center gap-4 px-5 py-3">
                        <div className="w-14 font-display text-2xl">{fmtTime(m.start)}</div>
                        <div className="flex min-w-[220px] flex-1 items-center gap-2">
                          <TeamLogo team={A} size={28} />
                          <span className="truncate font-cond font-bold uppercase">{A?.name ?? 'À déterminer'}</span>
                          <span className="px-1 text-chalk/30">vs</span>
                          <TeamLogo team={B} size={28} />
                          <span className="truncate font-cond font-bold uppercase">{B?.name ?? 'À déterminer'}</span>
                        </div>
                        {m.round && <span className="font-cond text-xs font-bold uppercase tracking-wider text-chalk/45">{m.round}</span>}
                        <span className={`inline-flex items-center gap-1 font-cond text-xs font-bold uppercase ${m.stream ? 'text-win' : 'text-chalk/30'}`}>
                          <Radio size={13} /> {streamLabel(m.stream) ?? 'pas de direct'}
                        </span>
                        {m.status !== 'scheduled' && <span className="rounded-full bg-white/10 px-2 py-0.5 font-cond text-[11px] font-bold uppercase">{m.status === 'live' ? 'En cours' : `${m.scoreA}-${m.scoreB}`}</span>}
                        <div className="flex gap-1">
                          <button onClick={() => edit(m)} className="rounded-full p-2 text-chalk/50 hover:bg-white/10 hover:text-chalk" aria-label="Modifier">
                            <Pencil size={15} />
                          </button>
                          {m.status === 'scheduled' && (
                            <button
                              onClick={async () => {
                                if (!confirm('Supprimer ce match du calendrier ?')) return;
                                const r = await deleteMatch(m.id);
                                r.ok ? (toast.show('Match supprimé'), refresh()) : toast.show(r.error || 'Échec', false);
                              }}
                              className="rounded-full p-2 text-chalk/30 hover:bg-crimson/15 hover:text-crimson-hot"
                              aria-label="Supprimer"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            );
          })}
        </div>
      )}

      <div className="mt-5">
        <Help>
          <p>Le score se saisit pendant le match dans la console de la table de marque (/staff), pas ici. Un match commencé ou terminé ne peut plus être supprimé, pour ne pas perdre ses stats.</p>
          <p>Pour la phase finale, programme les matchs avec « À déterminer » : tu choisiras les équipes après les demies.</p>
        </Help>
      </div>
    </div>
  );
}
