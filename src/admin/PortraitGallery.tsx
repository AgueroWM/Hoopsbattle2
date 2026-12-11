import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeftRight, Check, Loader2, Upload, X } from 'lucide-react';
import type { Player, Team, Tournament } from '../data/types';
import { supabase } from '../lib/supabase';
import { live } from '../lib/essai';
import { Avatar } from '../components/ui';
import { uploadImage } from './api';
import { LOTS, PORTRAITS, PORTRAITS_DIR, SITE_PORTRAITS, type LotId } from './portraitsCatalogue';

/* ------------------------------------------------------------------
   Changer la photo d'un joueur (admin Joueurs → toucher la photo, ou « Changer la photo »).
   Toutes les photos au même endroit, celles de l'équipe d'abord :
   - les 115 portraits du tournoi (bucket privé : le staff connecté les voit par des URL signées, courtes) ;
   - les photos déjà sur le site (portraits livrés avec le site, archives, photos envoyées).
   Valider un portrait : il est téléchargé, envoyé par le flux habituel vers hoops-media/players
   (même nom de fichier : une photo déjà envoyée est réutilisée), puis enregistré sur le joueur.
   Une photo du site est enregistrée telle quelle. « Importer » : une photo du téléphone, comme avant.
------------------------------------------------------------------- */

const BUCKET = 'portraits-hoops';
const PAGE = 24;
const SIGNED_SECONDS = 15 * 60;
const UPLOAD_DIR = PORTRAITS_DIR.split('/')[0];
const HASH = new RegExp(`/players/${UPLOAD_DIR}/([0-9a-f]{32})\\.webp`);
type Lot = LotId | 'autres' | 'site';
const SHORT: Record<Lot, string> = { mercenaires: 'Merc.', aqlt: 'AQLT', '0944': '9 h 44', '0945': '9 h 45', meute: 'Meute', autres: 'Autre', site: 'Site' };

/** Une photo : un portrait du tournoi (clé = nom du fichier) ou une photo du site (clé = son adresse). */
type Photo = { key: string; lot: Lot; n: number; s?: string; url?: string; teamId?: number };
type Filter = Lot | 'tous' | 'equipe';

/** La même photo, où qu'elle soit rangée : un portrait envoyé garde le nom de son fichier. */
const keyOf = (url: string) => url.match(HASH)?.[1] ?? url;
/** Joueur de l'édition en cours (les fiches d'archive ont des numéros plus petits). */
const current = (p: Player) => p.id >= 1000;

/** Les fichiers du dossier, par pages de 100. */
async function listPortraits(): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await supabase!.storage.from(BUCKET).list(PORTRAITS_DIR, { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw error;
    out.push(...data.filter((x) => x.name.endsWith('.webp')).map((x) => x.name.slice(0, -5)));
    if (data.length < 100) return out;
  }
}

export default function PortraitGallery({ t, player, team, onClose, onChosen, onSwapWith }: { t: Tournament; player: Player; team: Team; onClose: () => void; onChosen: (url: string) => Promise<boolean>; onSwapWith?: (other: Player) => Promise<boolean> }) {
  const [files, setFiles] = useState<string[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [choice, setFilter] = useState<Filter | null>(null);
  const [libres, setLibres] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const ready = live() && !!supabase;

  useEffect(() => {
    if (!ready) return;
    listPortraits().then(setFiles, () => setLoadError('Les portraits du tournoi n’ont pas pu se charger. Vérifie la connexion, puis rouvre la galerie.'));
  }, [ready]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', k);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', k);
      document.body.style.overflow = before;
    };
  }, [busy, onClose]);

  // qui a déjà chaque photo
  const used = useMemo(() => {
    const m = new Map<string, Player[]>();
    for (const p of t.players.values()) {
      if (!p.avatar) continue;
      const k = keyOf(p.avatar);
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return m;
  }, [t.players]);
  const owners = (k: string) => used.get(k) ?? [];
  /** Les autres joueurs de l'édition qui ont cette photo. */
  const holders = (k: string) => owners(k).filter((x) => current(x) && x.id !== player.id);

  // l'effectif, pour ranger les photos de l'équipe dans le même ordre
  const rank = useMemo(() => {
    const roster = [...t.players.values()].filter((p) => p.teamId === team.id).sort((a, b) => (a.number ?? 99) - (b.number ?? 99) || a.name.localeCompare(b.name, 'fr'));
    return new Map(roster.map((p, i) => [p.id, i]));
  }, [t.players, team.id]);

  const photos = useMemo<Photo[]>(() => {
    const known = new Map(PORTRAITS.map((p) => [p.f, p]));
    // sans le bucket (mode essai, connexion coupée) : les portraits déjà envoyés restent visibles
    const names = files ?? PORTRAITS.map((p) => p.f).filter((f) => used.has(f));
    const order: Lot[] = [...LOTS.map((l) => l.id), 'autres'];
    const portraits = names
      .map((f, i): Photo => {
        const k = known.get(f);
        return k ? { key: f, lot: k.lot, n: k.n, s: k.s, teamId: LOTS.find((l) => l.id === k.lot)?.teamId } : { key: f, lot: 'autres', n: i + 1 };
      })
      .sort((a, b) => order.indexOf(a.lot) - order.indexOf(b.lot) || a.n - b.n);
    // photos du site : portraits livrés avec le site, puis toutes celles des fiches (archives, photos envoyées)
    const site = new Map<string, Photo>();
    for (const s of SITE_PORTRAITS) site.set(s.url, { key: s.url, lot: 'site', n: 0, s: s.s, url: s.url, teamId: s.teamId });
    for (const p of t.players.values()) {
      const u = p.avatar;
      if (!u || !/^(\/|https?:)/.test(u) || HASH.test(u) || site.has(u)) continue;
      site.set(u, { key: u, lot: 'site', n: 0, url: u });
    }
    return [...portraits, ...[...site.values()].map((ph, i) => ({ ...ph, n: i + 1 }))];
  }, [files, used, t.players]);

  const inTeam = (ph: Photo) => ph.teamId === team.id || owners(ph.key).some((x) => current(x) && x.teamId === team.id);
  const teamRank = (ph: Photo) => Math.min(99, ...owners(ph.key).filter((x) => x.teamId === team.id).map((x) => rank.get(x.id) ?? 99));
  const inFilter = (ph: Photo, f: Filter) => (f === 'tous' ? true : f === 'equipe' ? inTeam(ph) : ph.lot === f);
  const free = (ph: Photo) => !holders(ph.key).length;
  const count = (f: Filter) => photos.filter((ph) => inFilter(ph, f) && (!libres || free(ph))).length;
  // l'équipe d'abord, sauf si elle n'a encore aucune photo
  const filter: Filter = choice ?? (photos.some(inTeam) ? 'equipe' : 'tous');
  const filtered = photos.filter((ph) => inFilter(ph, filter) && (!libres || free(ph)));
  if (filter === 'equipe') filtered.sort((a, b) => teamRank(a) - teamRank(b));
  const visible = filtered.slice(0, shown);
  // vignettes : l'adresse publique quand le portrait a déjà été envoyé, sinon une URL signée
  const thumb = (ph: Photo) => ph.url ?? urls[ph.key] ?? owners(ph.key)[0]?.avatar ?? null;
  const missing = ready ? visible.filter((ph) => !thumb(ph)).map((ph) => ph.key) : [];
  const missingKey = missing.join(',');

  useEffect(() => {
    if (!ready || !missingKey) return;
    const names = missingKey.split(',');
    supabase!.storage
      .from(BUCKET)
      .createSignedUrls(names.map((f) => `${PORTRAITS_DIR}/${f}.webp`), SIGNED_SECONDS)
      .then(({ data }) => {
        const add: Record<string, string> = {};
        (data ?? []).forEach((d, i) => d.signedUrl && (add[names[i]] = d.signedUrl));
        setUrls((u) => ({ ...u, ...add }));
      });
  }, [ready, missingKey]);

  const chips: { id: Filter; label: string }[] = [
    { id: 'equipe', label: 'Équipe' },
    { id: 'tous', label: 'Toutes' },
    ...LOTS,
    ...(photos.some((p) => p.lot === 'autres') ? [{ id: 'autres' as const, label: 'Autres' }] : []),
    { id: 'site', label: 'Photos du site' },
  ];
  const pickedPhoto = picked ? photos.find((ph) => ph.key === picked) ?? null : null;
  const pickedOthers = picked ? holders(picked) : [];
  // la photo est celle d'un coéquipier : le plus souvent, les deux photos sont inversées
  const mate = onSwapWith && pickedOthers.length === 1 && pickedOthers[0].teamId === player.teamId ? pickedOthers[0] : null;

  const run = async (job: () => Promise<boolean>) => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      if (await job()) onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Envoi impossible. Réessaie.');
    } finally {
      setBusy(false);
    }
  };

  const swapWith = () => run(() => onSwapWith!(mate!));

  const choose = () =>
    run(async () => {
      const ph = pickedPhoto;
      if (!ph) return false;
      if (ph.url) return onChosen(ph.url);
      const { data, error } = await supabase!.storage.from(BUCKET).download(`${PORTRAITS_DIR}/${ph.key}.webp`);
      if (error || !data) throw new Error('Photo introuvable dans la galerie. Réessaie.');
      const r = await uploadImage(new File([data], `${ph.key}.webp`, { type: 'image/webp' }), 'players', `${UPLOAD_DIR}/${ph.key}`);
      if (!r.ok || !r.url) throw new Error(r.error || 'Envoi impossible. Réessaie.');
      return onChosen(r.url);
    });

  const importFile = (f: File) =>
    run(async () => {
      const r = await uploadImage(f, 'players');
      if (!r.ok || !r.url) throw new Error(r.error || 'Envoi impossible. Réessaie.');
      return onChosen(r.url);
    });

  // portrait sans adresse publique hors du vrai site : impossible à choisir ici
  const canPick = (ph: Photo) => ready || !!thumb(ph);

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={`Choisir la photo de ${player.name}`} onClick={() => !busy && onClose()}>
      <div className="flex max-h-[94svh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl bg-ink ring-1 ring-white/10 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-white/10 p-4">
          <Avatar src={player.avatar} name={player.name} size={44} color={team.color} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-cond text-xs font-bold uppercase tracking-widest text-chalk/50">Changer la photo · {team.name}</div>
            <div className="truncate font-display text-2xl leading-none">{player.name}</div>
          </div>
          <button onClick={() => fileInput.current?.click()} disabled={busy} title="Importer une photo depuis l’appareil" className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 py-2 font-cond text-xs font-bold uppercase tracking-wide hover:bg-white/20">
            <Upload size={14} /> Importer
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label={`Importer une photo pour ${player.name}`}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importFile(f);
            }}
          />
          <button onClick={onClose} disabled={busy} aria-label="Fermer" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20">
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-white/10 px-4 py-3">
          {chips.map((l) => (
            <button
              key={l.id}
              onClick={() => (setFilter(l.id), setShown(PAGE))}
              aria-pressed={filter === l.id}
              className={`rounded-full px-3 py-1.5 font-cond text-xs font-bold uppercase tracking-wide ring-1 ${filter === l.id ? 'bg-amber text-ink ring-amber' : 'bg-white/[0.04] ring-white/10 hover:bg-white/10'}`}
            >
              {l.label} <span className="opacity-60">{count(l.id)}</span>
            </button>
          ))}
          <label className="ml-auto flex items-center gap-2 py-1 text-xs text-chalk/70">
            <input type="checkbox" checked={libres} onChange={(e) => (setLibres(e.target.checked), setShown(PAGE))} className="h-4 w-4 accent-[#f7a823]" />
            Seulement les photos libres
          </label>
        </div>

        <div className="min-h-[40svh] flex-1 overflow-y-auto p-4">
          {!ready && <p className="mb-3 text-xs text-chalk/55">Les 115 portraits du tournoi s’affichent sur le vrai site, connecté avec un compte staff. Ici : les photos déjà sur le site.</p>}
          {ready && loadError && <p className="mb-3 text-sm text-flame-hot">{loadError}</p>}
          {ready && !files && !loadError && (
            <p className="mb-3 flex items-center gap-2 text-sm text-chalk/60">
              <Loader2 size={16} className="animate-spin" /> Chargement des portraits du tournoi…
            </p>
          )}
          {!filtered.length && (ready ? files || loadError : true) && (
            <p className="text-sm text-chalk/70">{libres ? 'Toutes ces photos sont déjà attribuées. Décoche « Seulement les photos libres » pour les revoir.' : 'Aucune photo ici.'}</p>
          )}
          {filter === 'equipe' && filtered.length > 0 && <p className="mb-3 text-xs text-chalk/55">Les photos des joueurs de {team.name}, puis celles prévues pour l’équipe. Touche la photo d’un coéquipier pour les échanger.</p>}
          {LOTS.some((l) => l.id === filter && l.teamId && l.id !== 'meute') && <p className="mb-3 text-xs text-chalk/55">Le prénom affiché vient du mail de l’envoi, dans l’ordre des photos : vérifie le visage avant de valider.</p>}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {visible.map((ph) => {
              const all = owners(ph.key);
              const now = all.filter(current);
              const old = all.filter((x) => !current(x));
              const mine = now.some((x) => x.id === player.id);
              const others = now.filter((x) => x.id !== player.id);
              const on = picked === ph.key;
              const src = thumb(ph);
              const label = mine ? 'Photo actuelle' : others.length ? others.map((x) => x.name).join(', ') : old.length ? `Archive : ${old.map((x) => x.name).join(', ')}` : ph.s ? `${ph.s} ?` : null;
              return (
                <button
                  key={ph.key}
                  onClick={() => setPicked(on ? null : ph.key)}
                  disabled={!canPick(ph)}
                  aria-pressed={on}
                  aria-label={`Photo ${SHORT[ph.lot]} n° ${ph.n}${now.length ? ` (attribuée à ${now.map((x) => x.name).join(', ')})` : old.length ? ` (archive : ${old.map((x) => x.name).join(', ')})` : ''}`}
                  className={`relative overflow-hidden rounded-xl bg-white/5 ring-2 transition ${on ? 'ring-amber' : 'ring-transparent hover:ring-white/30'}`}
                >
                  <div className="aspect-[4/5]">{src ? <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" /> : <div className="h-full w-full animate-pulse bg-white/[0.06]" />}</div>
                  <span className="absolute left-1 top-1 rounded bg-black/70 px-1.5 py-0.5 font-cond text-[10px] font-bold uppercase tracking-wide text-chalk/90">
                    {SHORT[ph.lot]} {ph.n}
                  </span>
                  {on && (
                    <span className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-amber text-ink">
                      <Check size={14} />
                    </span>
                  )}
                  {label && (
                    <span className={`absolute inset-x-0 bottom-0 truncate px-1.5 py-1 text-left text-[10px] font-bold ${mine ? 'bg-amber text-ink' : others.length ? 'bg-win/90 text-ink' : old.length ? 'bg-white/80 text-ink' : 'bg-black/75 text-amber'}`}>{label}</span>
                  )}
                </button>
              );
            })}
          </div>
          {filtered.length > shown && (
            <button onClick={() => setShown((s) => s + PAGE)} className="btn btn-ghost mt-4 w-full !py-2.5 text-sm">
              Afficher plus de photos ({filtered.length - shown})
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-white/10 p-4">
          {pickedPhoto && thumb(pickedPhoto) && <img src={thumb(pickedPhoto)!} alt="" className="h-14 w-11 shrink-0 rounded-lg object-cover" />}
          <div className="min-w-0 flex-1 text-sm text-chalk/70">
            {busy
              ? 'Enregistrement…'
              : !picked
                ? 'Touche une photo pour la choisir, ou « Importer » pour une photo du téléphone.'
                : mate
                  ? `C’est la photo de ${mate.name} : « Échanger » donne cette photo à ${player.name} et l’actuelle de ${player.name} à ${mate.name}.`
                  : pickedOthers.length
                    ? `Déjà la photo de ${pickedOthers.map((x) => x.name).join(', ')} : elle sera aussi celle de ${player.name}.`
                    : `Photo choisie pour ${player.name}.`}
            {err && <span className="mt-1 block text-flame-hot">{err}</span>}
          </div>
          {mate && (
            <button onClick={() => void swapWith()} disabled={busy} className="btn btn-primary shrink-0 !py-2.5 text-sm">
              <ArrowLeftRight size={16} /> Échanger
            </button>
          )}
          <button onClick={() => void choose()} disabled={!picked || busy} className={`btn shrink-0 !py-2.5 text-sm ${mate ? 'btn-ghost' : 'btn-primary'}`}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {busy ? 'Envoi…' : 'Valider'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
