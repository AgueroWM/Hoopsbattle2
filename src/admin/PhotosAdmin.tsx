import { useState } from 'react';
import { Check, EyeOff, X } from 'lucide-react';
import type { Tournament } from '../data/types';
import { moderate, usePhotos, type Photo } from '../lib/photos';
import { Card, Head, useToast } from './ui';

/* Les photos envoyées par le public : on valide ou on refuse, d'un geste. */

export default function PhotosAdmin({ t }: { t: Tournament }) {
  const toast = useToast();
  const pending = usePhotos({ status: 'pending', limit: 60 });
  const approved = usePhotos({ status: 'approved', limit: 24 });
  const [busy, setBusy] = useState<string | null>(null);

  const decide = async (p: Photo, ok: boolean) => {
    setBusy(p.id);
    const err = await moderate(p.id, ok);
    setBusy(null);
    if (err) return toast.show(err, false);
    toast.show(ok ? 'Validée : elle est en ligne' : 'Retirée');
    void pending.refresh();
    void approved.refresh();
  };
  const label = (p: Photo) => {
    const m = p.matchId !== null ? t.matches.find((x) => x.id === p.matchId) : undefined;
    const a = m?.teamA != null ? t.teams.get(m.teamA)?.name : null;
    const b = m?.teamB != null ? t.teams.get(m.teamB)?.name : null;
    return a && b ? `${a} – ${b}` : 'Match';
  };

  return (
    <div className="max-w-5xl">
      {toast.node}
      <Head eyebrow="Le public" title="Photos">
        Les photos envoyées depuis les téléphones attendent ici. Validée, une photo apparaît sur la page du match, sur le Live, et peut passer sur l’écran géant (Régie → Photos).
      </Head>

      <div className="mb-2 font-cond text-xs font-bold uppercase tracking-[0.2em] text-chalk/45">À valider · {pending.photos.length}</div>
      {pending.ready && !pending.photos.length && (
        <Card>
          <p className="text-sm text-chalk/55">Aucune photo en attente. Elles arrivent ici toutes seules.</p>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {pending.photos.map((p) => (
          <div key={p.id} className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10">
            <a href={p.url} target="_blank" rel="noreferrer">
              <img src={p.url} alt="" className="aspect-square w-full object-cover" />
            </a>
            <div className="p-2.5">
              <div className="truncate font-cond text-xs font-bold uppercase tracking-wider text-chalk/70">{p.name ? `📸 ${p.name}` : 'Anonyme'}</div>
              <div className="truncate text-[11px] text-chalk/40">{label(p)}</div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <button onClick={() => void decide(p, true)} disabled={busy === p.id} className="flex items-center justify-center gap-1 rounded-xl bg-win py-2 font-cond text-xs font-extrabold uppercase text-ink disabled:opacity-50">
                  <Check size={14} strokeWidth={3} /> Valider
                </button>
                <button onClick={() => void decide(p, false)} disabled={busy === p.id} className="flex items-center justify-center gap-1 rounded-xl bg-white/10 py-2 font-cond text-xs font-extrabold uppercase disabled:opacity-50">
                  <X size={14} /> Refuser
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {approved.photos.length > 0 && (
        <>
          <div className="mb-2 mt-10 font-cond text-xs font-bold uppercase tracking-[0.2em] text-chalk/45">En ligne</div>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
            {approved.photos.map((p) => (
              <div key={p.id} className="group relative overflow-hidden rounded-xl">
                <img src={p.url} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                <button onClick={() => confirm('Retirer cette photo du site ?') && void decide(p, false)} className="absolute inset-x-1 bottom-1 flex items-center justify-center gap-1 rounded-lg bg-black/70 py-1 text-[10px] font-bold uppercase opacity-100 sm:opacity-0 sm:group-hover:opacity-100" aria-label="Retirer cette photo">
                  <EyeOff size={11} /> Retirer
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
