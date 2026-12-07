import { useRef, useState } from 'react';
import { Eye, ImagePlus, Pencil, Plus, RotateCcw, Sparkles, Tv, X } from 'lucide-react';
import type { Team, Tournament } from '../data/types';
import { EVENT } from '../config/event';
import { editionTeamIds } from '../lib/edition';
import { teamCode } from '../data/source';
import { useTournament } from '../data/store';
import { sendRegie } from '../lib/regie';
import { TeamLogo } from '../components/ui';
import { TeamReveal } from '../components/TeamReveal';
import { saveTeam, setAnnounced, uploadImage } from './api';
import { Card, ColorPicker, Field, Head, Help, inputCls, useToast } from './ui';

type Draft = { id?: number; name: string; short: string; shortTouched: boolean; color: string; logo: string };
const EMPTY: Draft = { name: '', short: '', shortTouched: false, color: '#e0185a', logo: '' };

export default function TeamsAdmin({ t }: { t: Tournament }) {
  const ED = EVENT.currentEdition;
  const { refresh } = useTournament();
  const toast = useToast();
  const announced = editionTeamIds(t, ED);
  const official = t.editionTeams.get(ED) || [];
  const drafts = [...t.teams.values()].filter((team) => team.id >= 1000 && !announced.includes(team.id));
  const [draft, setDraft] = useState<Draft | null>(null);
  const [announceNow, setAnnounceNow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const formRef = useRef<HTMLDivElement>(null);

  const edit = (tm?: Team) => {
    setAnnounceNow(false);
    setDraft(tm ? { id: tm.id, name: tm.name, short: tm.short, shortTouched: true, color: tm.color, logo: tm.logo || '' } : { ...EMPTY });
    setPreviewKey((k) => k + 1);
    setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  const after = (msg: string) => {
    toast.show(msg);
    refresh();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || !draft.name.trim()) return;
    setBusy(true);
    const r = await saveTeam({ ...(draft.id ? { id: draft.id } : {}), name: draft.name.trim(), short_name: (draft.short || teamCode(draft.name)).toUpperCase().slice(0, 4), color: draft.color, logo_url: draft.logo || null });
    if (r.ok && r.id && !draft.id && announceNow) {
      const result = await setAnnounced(ED, r.id, true, official);
      if (!result.ok) {
        setBusy(false);
        setDraft(null);
        await refresh();
        return toast.show('Équipe enregistrée en brouillon. Son annonce a échoué.', false);
      }
    }
    setBusy(false);
    if (!r.ok) return toast.show(r.error || 'Échec', false);
    setDraft(null);
    after(draft.id ? 'Équipe mise à jour' : announceNow ? 'Équipe créée et annoncée' : 'Équipe créée');
  };

  const preview: Team | null = draft && draft.name ? { id: draft.id ?? 0, name: draft.name, short: (draft.short || teamCode(draft.name)).toUpperCase(), color: draft.color, logo: draft.logo || null } : null;

  return (
    <div className="max-w-6xl">
      {toast.node}
      <Head
        eyebrow="Équipes · Édition II"
        title="Le casting"
        right={
          <button onClick={() => edit()} className="btn btn-primary">
            <Plus size={16} /> Nouvelle équipe
          </button>
        }
      >
        Une équipe <b className="text-chalk">annoncée</b> apparaît aussitôt sur l’accueil et la page Équipes. Tu peux l’annoncer en grand sur l’écran géant, et en story Instagram le même jour.
      </Head>

      {/* équipes annoncées */}
      <Card>
        <div className="mb-4 flex items-center justify-between">
          <div className="font-cond text-sm font-bold uppercase tracking-[0.2em] text-chalk/60">Annoncées · {announced.length}</div>
        </div>
        {announced.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-chalk/55">
            Aucune équipe annoncée. Prépare une nouvelle équipe en brouillon, puis publie son effectif.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {announced.map((id) => {
              const tm = t.teams.get(id)!;
              const roster = [...t.players.values()].filter((p) => p.teamId === id).length;
              return (
                <div key={id} className="group relative overflow-hidden rounded-2xl bg-white/[0.04] p-4 ring-1 ring-white/10">
                  <div className="absolute inset-y-0 left-0 w-1" style={{ background: tm.color }} />
                  <div className="flex items-center gap-3">
                    <TeamLogo team={tm} size={52} ring />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-display text-2xl leading-none">{tm.name}</div>
                      <div className="mt-1 font-cond text-xs font-bold uppercase tracking-wider text-chalk/45">
                        {tm.short} · {roster} joueur{roster > 1 ? 's' : ''} {!tm.logo && <span className="text-amber">· sans logo</span>}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <button
                      onClick={async () => {
                        const r = await sendRegie({ mode: 'team', teamId: id, title: `Nouvelle équipe · ${EVENT.editions[ED].label}` });
                        toast.show(r.ok ? 'Révélation envoyée à l’écran géant' : r.error || 'Échec', r.ok);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-crimson/15 px-3 py-1.5 font-cond text-xs font-bold uppercase tracking-wider text-crimson-hot ring-1 ring-crimson/30 hover:bg-crimson/25"
                    >
                      <Tv size={13} /> Révéler sur l’écran
                    </button>
                    <button onClick={() => edit(tm)} className="inline-flex items-center gap-1.5 rounded-full bg-white/5 px-3 py-1.5 font-cond text-xs font-bold uppercase tracking-wider text-chalk/70 ring-1 ring-white/10 hover:bg-white/10">
                      <Pencil size={13} /> Modifier
                    </button>
                    {official.includes(id) && (
                      <button
                        onClick={async () => {
                          if (!confirm(`Retirer « ${tm.name} » des équipes annoncées ?`)) return;
                          const r = await setAnnounced(ED, id, false, official);
                          r.ok ? after('Équipe retirée') : toast.show(r.error || 'Échec', false);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-cond text-xs font-bold uppercase tracking-wider text-chalk/40 hover:text-crimson-hot"
                      >
                        <X size={13} /> Retirer
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* formulaire + aperçu de la révélation */}
      {draft && (
        <div ref={formRef} className="mt-5 grid scroll-mt-6 grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_1.1fr]">
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <div className="font-display text-3xl">{draft.id ? 'Modifier l’équipe' : 'Nouvelle équipe'}</div>
              <button onClick={() => setDraft(null)} className="rounded-full p-2 text-chalk/50 hover:bg-white/10 hover:text-chalk" aria-label="Fermer">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={submit} className="space-y-4">
              <Field label="Nom de l’équipe">
                <input autoFocus required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value, short: draft.shortTouched ? draft.short : teamCode(e.target.value) })} placeholder="Ex. : Les Mercenaires" className={inputCls} />
              </Field>
              <Field label="Code (3 lettres)" hint="Affiché sur le score incrusté et l’écran géant, comme en NBA.">
                <input value={draft.short} maxLength={4} onChange={(e) => setDraft({ ...draft, short: e.target.value.toUpperCase(), shortTouched: true })} className={`${inputCls} font-cond text-lg font-bold uppercase tracking-widest`} />
              </Field>
              <Field label="Couleur">
                <ColorPicker value={draft.color} onChange={(c) => setDraft({ ...draft, color: c })} />
              </Field>
              <Field label="Logo" hint="Carré, fond uni de préférence. Une photo de téléphone est réduite automatiquement.">
                <div className="flex items-center gap-3">
                  <TeamLogo team={preview ?? { id: 0, name: '?', short: '?', color: draft.color, logo: draft.logo || null }} size={56} />
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white/5 px-4 py-2 font-cond text-sm font-bold uppercase tracking-wider ring-1 ring-white/10 hover:bg-white/10">
                    <ImagePlus size={15} /> Choisir une image
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const r = await uploadImage(file, 'teams');
                        if (r.ok && r.url) setDraft((d) => (d ? { ...d, logo: r.url! } : d));
                        else toast.show(r.error || 'Envoi impossible', false);
                      }}
                    />
                  </label>
                  {draft.logo && (
                    <button type="button" onClick={() => setDraft({ ...draft, logo: '' })} className="text-xs text-chalk/40 hover:text-crimson-hot">
                      Retirer
                    </button>
                  )}
                </div>
              </Field>
              {!draft.id && (
                <label className="flex items-center gap-2 text-sm text-chalk/75">
                  <input type="checkbox" checked={announceNow} onChange={(e) => setAnnounceNow(e.target.checked)} className="h-4 w-4 accent-[#f7a823]" /> L’annoncer tout de suite sur le site
                </label>
              )}
              <button disabled={busy || !draft.name.trim()} className="btn btn-primary">
                <Sparkles size={16} /> {busy ? 'Enregistrement…' : draft.id ? 'Enregistrer' : announceNow ? 'Créer et annoncer' : 'Créer'}
              </button>
            </form>
          </Card>
          <Card className="self-start overflow-hidden !p-0">
            <div className="flex items-center justify-between border-b border-white/5 px-5 py-3">
              <span className="font-cond text-xs font-bold uppercase tracking-[0.2em] text-chalk/45">
                <Eye size={13} className="mr-1.5 inline" /> Aperçu · la révélation sur l’écran géant
              </span>
              <button onClick={() => setPreviewKey((k) => k + 1)} className="inline-flex items-center gap-1 font-cond text-xs font-bold uppercase tracking-wider text-amber">
                <RotateCcw size={13} /> Rejouer
              </button>
            </div>
            <div className="@container relative aspect-video bg-ink">
              {preview ? (
                <div key={previewKey} className="absolute inset-0" style={{ fontSize: '1cqw' }}>
                  <TeamReveal team={preview} label={`Nouvelle équipe · ${EVENT.editions[ED].label}`} />
                </div>
              ) : (
                <div className="absolute inset-0 grid place-items-center text-sm text-chalk/40">Tape un nom d’équipe pour voir l’aperçu</div>
              )}
            </div>
          </Card>
        </div>
      )}

      {drafts.length > 0 && <Card className="mt-5">
        <h2 className="font-display text-3xl">Équipes en brouillon</h2>
        <p className="mt-2 text-sm text-chalk/70">L’annonce publie aussi les fiches des joueurs inscrits dans cette équipe.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">{drafts.map((tm) => (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white/5 p-3" key={tm.id}>
            <strong className="flex-1">{tm.name}</strong>
            <button onClick={() => edit(tm)} className="btn btn-ghost">Modifier</button>
            <button className="btn btn-primary" onClick={async () => {
              const r = await setAnnounced(ED, tm.id, true, official);
              r.ok ? after('Équipe et effectif publiés') : toast.show(r.error || 'Échec', false);
            }}>Publier</button>
          </div>
        ))}</div>
      </Card>}

      <div className="mt-5">
        <Help title="Idée d’annonce">
          <p>Annonce une équipe par jour pendant deux semaines : à chaque fois, clique « Révéler sur l’écran » pendant un live, ou fais une capture de l’aperçu pour la story Instagram. Le site se met à jour au même moment.</p>
        </Help>
      </div>
    </div>
  );
}
