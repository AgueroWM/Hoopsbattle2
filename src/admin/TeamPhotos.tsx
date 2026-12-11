import { useEffect, useState } from 'react';
import { ArrowLeftRight, Images, Loader2, RotateCcw } from 'lucide-react';
import type { Player, Team } from '../data/types';

/* ------------------------------------------------------------------
   Remettre les bonnes photos sur les bons joueurs d'une équipe (admin Joueurs → « Échanger les photos »).
   Toutes les photos de l'équipe en grand : on touche deux joueurs, leurs photos s'échangent.
   Le dernier échange s'annule d'un geste. « Changer » : ouvrir toutes les photos.
------------------------------------------------------------------- */

export type PhotoOwner = { id: number; name: string; avatar: string | null };

export default function TeamPhotos({ roster, team, onSwap, onGallery }: { roster: Player[]; team: Team; onSwap: (a: PhotoOwner, b: PhotoOwner) => Promise<boolean>; onGallery: (p: Player) => void }) {
  const [first, setFirst] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ a: number; b: number } | null>(null);
  // l'échange s'affiche tout de suite, avant le rechargement des données
  const [shown, setShown] = useState<Record<number, string | null>>({});
  const key = roster.map((p) => `${p.id}:${p.avatar ?? ''}`).join('|');
  useEffect(() => setShown({}), [key]);

  const photo = (p: Player) => (p.id in shown ? shown[p.id] : p.avatar);
  const owner = (id: number): PhotoOwner | null => {
    const p = roster.find((x) => x.id === id);
    return p ? { id: p.id, name: p.name, avatar: photo(p) } : null;
  };

  const swap = async (aId: number, bId: number) => {
    const a = owner(aId);
    const b = owner(bId);
    if (!a || !b || busy) return false;
    setBusy(true);
    try {
      if (!(await onSwap(a, b))) return false;
      setShown((s) => ({ ...s, [a.id]: b.avatar, [b.id]: a.avatar }));
      return true;
    } finally {
      setBusy(false);
    }
  };

  const tap = async (id: number) => {
    if (busy) return;
    if (first === null) return setFirst(id);
    if (first === id) return setFirst(null);
    const a = first;
    setFirst(null);
    if (await swap(a, id)) setLast({ a, b: id });
  };

  const undo = async () => {
    if (last && (await swap(last.a, last.b))) setLast(null);
  };

  const firstName = first !== null ? roster.find((p) => p.id === first)?.name : null;
  const lastNames = last ? [roster.find((p) => p.id === last.a)?.name, roster.find((p) => p.id === last.b)?.name] : null;

  return (
    <div className="space-y-4">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {roster.map((p) => {
          const src = photo(p);
          const on = first === p.id;
          return (
            <li key={p.id} className="relative">
              <button
                type="button"
                onClick={() => void tap(p.id)}
                disabled={busy}
                aria-pressed={on}
                aria-label={on ? `${p.name} sélectionné` : first !== null ? `Échanger la photo avec ${p.name}` : `Sélectionner ${p.name}`}
                className={`block w-full overflow-hidden rounded-2xl bg-white/[0.04] text-left ring-2 transition ${on ? 'ring-amber' : first !== null ? 'ring-white/20 hover:ring-amber/70' : 'ring-transparent hover:ring-white/25'}`}
              >
                <div className="relative aspect-[4/5]" style={{ background: team.color }}>
                  {src ? (
                    <img src={src} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="grid h-full w-full place-items-center font-display text-5xl text-white/70">
                      {p.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
                      <span className="absolute bottom-2 font-cond text-[11px] font-bold uppercase tracking-wider text-white/70">Pas de photo</span>
                    </div>
                  )}
                  {on && <span className="absolute inset-0 grid place-items-center bg-amber/25 font-cond text-sm font-extrabold uppercase tracking-wider text-chalk">Sélectionné</span>}
                </div>
                <div className="px-2.5 py-2">
                  <div className="truncate font-cond text-sm font-extrabold uppercase">{p.name}</div>
                  <div className="font-cond text-[11px] font-bold uppercase tracking-wider text-chalk/45">{p.number !== null ? `#${p.number}` : 'Sans numéro'}</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onGallery(p)}
                disabled={busy}
                aria-label={`Changer la photo de ${p.name}`}
                className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1.5 font-cond text-[11px] font-bold uppercase tracking-wide text-chalk ring-1 ring-white/15 hover:bg-black/85"
              >
                <Images size={12} className="text-amber" /> Changer
              </button>
            </li>
          );
        })}
      </ul>

      {/* consigne et « Annuler » : collées en bas de l'écran, toujours sous le pouce */}
      <div className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center gap-3 rounded-2xl bg-[#2a1a05]/95 px-4 py-3 text-sm shadow-[0_10px_40px_-10px_black] ring-1 ring-amber/40 backdrop-blur">
        <ArrowLeftRight size={18} className="shrink-0 text-amber" />
        <p className="min-w-0 flex-1 text-chalk/85">
          {busy ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 size={14} className="animate-spin" /> Échange en cours…
            </span>
          ) : firstName ? (
            <>
              <b>{firstName}</b> : touche maintenant le joueur avec qui échanger la photo.
            </>
          ) : (
            'Touche deux joueurs : leurs photos s’échangent. Pour une autre photo (toutes les photos, ou une du téléphone), touche « Changer ».'
          )}
        </p>
        {last && lastNames && !busy && (
          <button onClick={() => void undo()} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-cond text-xs font-bold uppercase tracking-wide hover:bg-white/20">
            <RotateCcw size={13} /> Annuler {lastNames[0]} ↔ {lastNames[1]}
          </button>
        )}
      </div>
    </div>
  );
}
