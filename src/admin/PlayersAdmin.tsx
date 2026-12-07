import { useMemo, useState } from 'react';
import { Camera, ClipboardPaste, Plus, Trash2 } from 'lucide-react';
import type { Player, Tournament } from '../data/types';
import { EVENT } from '../config/event';
import { editionTeamIds } from '../lib/edition';
import { useTournament } from '../data/store';
import { Avatar, TeamLogo } from '../components/ui';
import { deletePlayer, importRoster, savePlayer, uploadImage } from './api';
import { Card, Head, Help, inputCls, useToast } from './ui';

const POSITIONS = ['', 'Meneur', 'Arrière', 'Ailier', 'Ailier fort', 'Pivot'];

/** « 7 Jean MOUKALA » / « Jean Moukala, 7 » / « Jean Moukala » → { name, number } */
function parseLine(line: string): { name: string; number: number | null } | null {
  const s = line.replace(/^\s*[•–-]\s+/, '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const m = s.match(/^#?(\d{1,2})[\s.,)]+(.+)$/) || s.match(/^(.+?)[\s,]+#?(\d{1,2})$/);
  if (m) {
    const [a, b] = /^\d/.test(m[1]) ? [m[2], m[1]] : [m[1], m[2]];
    return { name: a.trim(), number: Number(b) };
  }
  return { name: s, number: null };
}

export default function PlayersAdmin({ t }: { t: Tournament }) {
  const ED = EVENT.currentEdition;
  const { refresh } = useTournament();
  const toast = useToast();
  const announced = editionTeamIds(t, ED).filter((id) => id >= 1000);
  const allTeams = useMemo(() => [...announced, ...[...t.teams.keys()].filter((id) => id >= 1000 && !announced.includes(id))], [t, announced]);
  const [selection, setTeamId] = useState<number | null>(null);
  const teamId = selection !== null && allTeams.includes(selection) ? selection : allTeams[0] ?? null;
  const [linking, setLinking] = useState<number | null>(null);
  const archives = useMemo(() => [...t.players.values()].filter((p) => p.id < 1000).sort((a, b) => a.name.localeCompare(b.name, 'fr')), [t.players]);
  const [importing, setImporting] = useState(false);
  const team = teamId ? t.teams.get(teamId) : null;
  const roster = [...t.players.values()].filter((p) => p.teamId === teamId).sort((a, b) => (a.number ?? 99) - (b.number ?? 99));
  const [quick, setQuick] = useState({ name: '', number: '' });
  const [paste, setPaste] = useState<string | null>(null);

  const after = (msg: string) => {
    toast.show(msg);
    refresh();
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quick.name.trim() || !teamId) return;
    const r = await importRoster(teamId, [{ name: quick.name.trim(), number: quick.number === '' ? null : Number(quick.number) }]);
    if (!r.ok) return toast.show(r.error || 'Échec', false);
    setQuick({ name: '', number: '' });
    after(r.added ? `${quick.name.trim()} ajouté` : 'Ce joueur est déjà dans cet effectif.');
  };

  const parsed = (paste ?? '').split('\n').map(parseLine).filter(Boolean) as { name: string; number: number | null }[];

  const importAll = async () => {
    if (!teamId || importing || !parsed.length) return;
    setImporting(true);
    try {
      const r = await importRoster(teamId, parsed);
      if (!r.ok) return toast.show(r.error || 'Import interrompu. Tu peux reprendre la même liste.', false);
      setPaste(null);
      after(`${r.added} ajouté(s) · ${parsed.length - (r.added ?? 0)} déjà dans l’effectif`);
    } finally { setImporting(false); }
  };

  const update = async (p: Player, patch: Record<string, unknown>) => {
    const r = await savePlayer({ id: p.id, ...patch });
    r.ok ? refresh() : toast.show(r.error || 'Échec', false);
  };

  return (
    <div className="max-w-6xl">
      {toast.node}
      <Head eyebrow="Joueurs" title="Les effectifs">
        Chaque joueur inscrit a sa fiche, sa carte à partager et ses stats en direct dès son premier match. Une photo nette (visage, fond uni) fait toute la différence sur les cartes.
      </Head>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        {/* liste des équipes */}
        <Card className="!p-2 lg:max-h-[75vh] lg:overflow-y-auto">
          {announced.length > 0 && <div className="px-3 pb-1 pt-2 font-cond text-[11px] font-bold uppercase tracking-[0.2em] text-amber">{EVENT.editions[ED].label}</div>}
          {allTeams.length === 0 && <p className="p-3 text-sm text-muted">Crée une équipe dans la rubrique Équipes pour préparer son effectif.</p>}
          {allTeams.map((id, i) => {
            const tm = t.teams.get(id)!;
            const n = [...t.players.values()].filter((p) => p.teamId === id).length;
            return (
              <div key={id}>
                {i === announced.length && <div className="px-3 pb-1 pt-4 font-cond text-[11px] font-bold uppercase tracking-[0.2em] text-chalk/35">Brouillons</div>}
                <button disabled={importing} onClick={() => { setTeamId(id); setPaste(null); setQuick({ name: '', number: '' }); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition ${teamId === id ? 'bg-white/[0.09] ring-1 ring-white/10' : 'hover:bg-white/[0.04]'}`}>
                  <TeamLogo team={tm} size={30} />
                  <span className="min-w-0 flex-1 truncate font-cond text-sm font-bold uppercase">{tm.name}</span>
                  <span className={`font-cond text-xs font-bold ${n >= 5 ? 'text-win' : 'text-amber'}`}>{n}</span>
                </button>
              </div>
            );
          })}
        </Card>

        {/* effectif */}
        <div className="space-y-5">
          {team && (
            <Card>
              <div className="mb-5 flex flex-wrap items-center gap-4">
                <TeamLogo team={team} size={56} ring />
                <div className="flex-1">
                  <div className="font-display text-3xl leading-none">{team.name}</div>
                  <div className="mt-1 font-cond text-xs font-bold uppercase tracking-wider text-chalk/50">
                    {roster.length} joueur{roster.length > 1 ? 's' : ''} · {roster.filter((p) => p.avatar).length} avec photo {roster.length < 5 && <span className="text-amber">· il en faut au moins 5</span>}
                  </div>
                </div>
                <button onClick={() => setPaste(paste === null ? '' : null)} className="inline-flex items-center gap-2 rounded-full bg-white/5 px-4 py-2 font-cond text-xs font-bold uppercase tracking-wider ring-1 ring-white/10 hover:bg-white/10">
                  <ClipboardPaste size={14} /> Coller une liste
                </button>
              </div>

              {paste !== null && (
                <div className="mb-5 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
                  <div className="mb-2 text-sm text-chalk/70">Colle la liste envoyée par le capitaine (WhatsApp, notes…), un joueur par ligne. Le numéro peut être avant ou après le nom.</div>
                  <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={6} placeholder={'4 Jean MOUKALA\n11 Ruth Ngoma\nGrâce Itoua, 23'} className={`${inputCls} font-mono`} />
                  {parsed.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {parsed.map((p, i) => (
                        <span key={i} className="rounded-full bg-white/5 px-3 py-1 text-xs ring-1 ring-white/10">
                          {p.number !== null && <b className="mr-1 text-amber">#{p.number}</b>}
                          {p.name}
                        </span>
                      ))}
                      <button disabled={importing} onClick={importAll} className="btn btn-primary ml-auto !py-2 text-sm">
                        Ajouter les {parsed.length}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <ul className="divide-y divide-white/5">
                {roster.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <label className="group relative cursor-pointer" title="Changer la photo">
                      <Avatar src={p.avatar} name={p.name} size={44} color={team.color} />
                      <span className="absolute inset-0 grid place-items-center rounded-full bg-black/60 opacity-0 transition group-hover:opacity-100">
                        <Camera size={16} />
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const r = await uploadImage(f, 'players');
                          r.ok && r.url ? update(p, { avatar_url: r.url }) : toast.show(r.error || 'Envoi impossible', false);
                        }}
                      />
                    </label>
                    <input defaultValue={p.number ?? ''} onBlur={(e) => e.target.value !== String(p.number ?? '') && update(p, { number: e.target.value === '' ? null : Number(e.target.value) })} inputMode="numeric" placeholder="#" className={`${inputCls} !w-14 text-center font-cond text-lg font-bold`} />
                    <input defaultValue={p.name} onBlur={(e) => e.target.value.trim() && e.target.value !== p.name && update(p, { name: e.target.value.trim() })} className={`${inputCls} min-w-[160px] flex-1`} />
                    <select defaultValue={p.position ?? ''} onChange={(e) => update(p, { position: e.target.value || null })} className={`${inputCls} !w-36`}>
                      {POSITIONS.map((x) => (
                        <option key={x} value={x} className="bg-ink">
                          {x || 'Poste ?'}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="px-2 py-2 text-sm text-amber underline" onClick={() => setLinking(linking === p.id ? null : p.id)}>
                      {p.archivePlayerId ? 'Fiche Édition I reliée' : 'Relier à l’Édition I'}
                    </button>
                    {linking === p.id && <label className="basis-full text-sm text-chalk/75">
                      Fiche historique de {p.name}
                      <select aria-label={`Fiche historique de ${p.name}`} className={inputCls} value={p.archivePlayerId ?? ''} onChange={async (event) => {
                        const id = Number(event.target.value) || null;
                        const result = await savePlayer({ id: p.id, archive_player_id: id });
                        if (!result.ok) return toast.show(result.error || 'Association impossible', false);
                        await refresh();
                        setLinking(null);
                      }}>
                        <option value="">Aucune fiche reliée</option>
                        {archives.map((old) => <option key={old.id} value={old.id}>{old.name} · {t.teams.get(old.teamId ?? -1)?.name ?? 'Équipe inconnue'} · #{old.number ?? '–'} · fiche {old.id}</option>)}
                      </select>
                    </label>}
                    <button
                      onClick={async () => {
                        if (!confirm(`Retirer ${p.name} de l’effectif ?`)) return;
                        const r = await deletePlayer(p.id);
                        r.ok ? after('Joueur retiré') : toast.show(r.error || 'Échec', false);
                      }}
                      className="rounded-full p-2 text-chalk/30 hover:bg-crimson/15 hover:text-crimson-hot"
                      aria-label="Retirer"
                    >
                      <Trash2 size={16} />
                    </button>
                  </li>
                ))}
              </ul>

              <form onSubmit={add} className="mt-4 flex flex-wrap gap-2 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-dashed ring-white/10">
                <input value={quick.number} onChange={(e) => setQuick({ ...quick, number: e.target.value.replace(/\D/g, '').slice(0, 2) })} inputMode="numeric" placeholder="#" className={`${inputCls} !w-14 text-center font-cond text-lg font-bold`} />
                <input value={quick.name} onChange={(e) => setQuick({ ...quick, name: e.target.value })} placeholder="Prénom NOM du joueur" className={`${inputCls} min-w-[180px] flex-1`} />
                <button disabled={!quick.name.trim()} className="btn btn-primary !py-2.5 text-sm">
                  <Plus size={16} /> Ajouter
                </button>
              </form>
            </Card>
          )}
          <Help>
            <p>Les modifications s’enregistrent quand tu quittes un champ. Le numéro sert à la table de marque : deux joueurs de la même équipe ne devraient pas avoir le même.</p>
            <p>Les photos prises au téléphone sont réduites automatiquement (quelques dizaines de Ko). Un joueur sans photo affiche ses initiales, jamais une fausse photo.</p>
          </Help>
        </div>
      </div>
    </div>
  );
}
