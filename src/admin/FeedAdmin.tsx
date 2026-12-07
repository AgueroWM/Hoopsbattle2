import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, EyeOff, ImagePlus, Link2, Send, Video, X } from 'lucide-react';
import type { Tournament } from '../data/types';
import { EVENT } from '../config/event';
import { moderate, usePhotos, type Photo } from '../lib/photos';
import { MAX_VIDEO_MB, fmtBytes, publish, unpublish, useFeed, type PostKind } from '../lib/feed';
import { currentLive } from '../lib/edition';
import { live } from '../lib/essai';
import { getLocal, setLocal } from '../lib/device';
import { Card, Field, Head, Help, inputCls, useToast } from './ui';

/* ------------------------------------------------------------------
   Feed (espace organisation) : publier en deux gestes, valider les photos du public.
------------------------------------------------------------------- */

const KINDS: { id: PostKind; label: string; icon: typeof ImagePlus }[] = [
  { id: 'image', label: 'Photo', icon: ImagePlus },
  { id: 'video', label: 'Vidéo courte', icon: Video },
  { id: 'youtube', label: 'Lien YouTube', icon: Link2 },
];

export default function FeedAdmin({ t }: { t: Tournament }) {
  const toast = useToast();
  const pending = usePhotos({ status: 'pending', limit: 60 });
  const feed = useFeed({});
  const [busy, setBusy] = useState<string | null>(null);

  const matchName = (id: number | null) => {
    const m = id !== null ? t.matches.find((x) => x.id === id) : undefined;
    const a = m?.teamA != null ? t.teams.get(m.teamA)?.name : null;
    const b = m?.teamB != null ? t.teams.get(m.teamB)?.name : null;
    return a && b ? `${a} – ${b}` : null;
  };
  const decide = async (p: Photo, ok: boolean) => {
    setBusy(p.id);
    const err = await moderate(p.id, ok);
    setBusy(null);
    if (err) return toast.show(err, false);
    toast.show(ok ? 'Validée : elle est dans le feed' : 'Refusée');
    void pending.refresh();
    void feed.refresh();
  };
  const remove = async (id: string) => {
    if (!confirm('Retirer cette publication du feed ?')) return;
    setBusy(id);
    const err = await unpublish(id);
    setBusy(null);
    if (err) return toast.show(err, false);
    toast.show('Retirée du feed');
    void feed.refresh();
  };
  const ed2 = feed.posts.filter((p) => p.editionId === null || p.editionId >= EVENT.currentEdition);

  return (
    <div className="max-w-6xl">
      {toast.node}
      <Head eyebrow="Le public" title="Feed">
        Ce que tu publies ici apparaît tout de suite dans le feed du site (menu « Feed ») et sur l’accueil. Les photos envoyées par le public attendent ta validation juste en dessous.
      </Head>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Composer t={t} onDone={() => void feed.refresh()} toast={toast.show} />

        <div className="space-y-3">
          <div className="font-cond text-xs font-bold uppercase tracking-[0.2em] text-chalk/45">Photos du public à valider · {pending.photos.length}</div>
          {pending.ready && !pending.photos.length && (
            <Card>
              <p className="text-sm text-chalk/55">Aucune photo en attente. Elles arrivent ici toutes seules, pendant les matchs.</p>
            </Card>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {pending.photos.map((p) => (
              <div key={p.id} className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10">
                <a href={p.url} target="_blank" rel="noreferrer">
                  <img src={p.url} alt="" className="aspect-square w-full object-cover" />
                </a>
                <div className="p-2.5">
                  <div className="truncate font-cond text-xs font-bold uppercase tracking-wider text-chalk/70">{p.name ? `📸 ${p.name}` : 'Anonyme'}</div>
                  <div className="truncate text-[11px] text-chalk/40">{matchName(p.matchId) ?? 'Match'}</div>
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
        </div>
      </div>

      <div className="mb-3 mt-10 font-cond text-xs font-bold uppercase tracking-[0.2em] text-chalk/45">Dans le feed · {EVENT.editions[EVENT.currentEdition].label}</div>
      {!ed2.length ? (
        <Card>
          <p className="text-sm text-chalk/55">Rien de publié pour l’instant. Le feed montre en attendant les vidéos de l’Édition I.</p>
        </Card>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
          {ed2.map((p) => (
            <div key={p.id} className="group relative aspect-square overflow-hidden rounded-xl" style={{ backgroundColor: p.color }}>
              {p.thumb && <img src={p.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />}
              <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 py-0.5 font-cond text-[9px] font-bold uppercase">{p.kind === 'image' ? (p.official ? 'Photo' : 'Public') : p.kind === 'youtube' ? 'YouTube' : 'Vidéo'}</span>
              <button onClick={() => void remove(p.id)} disabled={busy === p.id} className="absolute inset-x-1 bottom-1 flex items-center justify-center gap-1 rounded-lg bg-black/70 py-1 text-[10px] font-bold uppercase opacity-100 sm:opacity-0 sm:group-hover:opacity-100" aria-label="Retirer du feed">
                <EyeOff size={11} /> Retirer
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Composer({ t, onDone, toast }: { t: Tournament; onDone: () => void; toast: (text: string, ok?: boolean) => void }) {
  const [kind, setKind] = useState<PostKind>('image');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [yt, setYt] = useState('');
  const [caption, setCaption] = useState('');
  const lv = currentLive(t);
  const [matchId, setMatchId] = useState<number | null>(lv?.id ?? null);
  const [author, setAuthor] = useState(() => getLocal('hb_feed_signature', 'HOOPS BATTLE'));
  const [progress, setProgress] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  const matches = useMemo(() => t.matches.filter((m) => m.editionId === EVENT.currentEdition && m.teamA !== null && m.teamB !== null), [t]);

  const pick = (f?: File) => {
    if (!f) return;
    setErr(null);
    setFile(f);
    setPreview(URL.createObjectURL(f));
    if (f.type.startsWith('video')) setKind('video');
    else if (f.type.startsWith('image')) setKind('image');
  };
  const reset = () => {
    setFile(null);
    setPreview(null);
    setYt('');
    setCaption('');
    setProgress(null);
    if (input.current) input.current.value = '';
  };
  const ready = kind === 'youtube' ? yt.trim().length > 5 : !!file;
  const heavy = kind === 'video' && file && file.size > MAX_VIDEO_MB * 1e6;
  const mov = kind === 'video' && file && /quicktime|\.mov$/i.test(file.type || file.name);

  const go = async () => {
    if (!ready || progress !== null) return;
    setErr(null);
    setProgress(0);
    setLocal('hb_feed_signature', author.trim() || 'HOOPS BATTLE');
    const r = await publish({ kind, file: file ?? undefined, youtube: yt, caption, matchId, author }, setProgress);
    if (!r.ok) {
      setProgress(null);
      setErr(r.error);
      return;
    }
    toast(live() ? 'Publié : c’est dans le feed' : 'Publié (mode essai : sur cet appareil)');
    reset();
    onDone();
  };

  return (
    <Card className="space-y-4">
      <div className="font-display text-3xl leading-none">Publier</div>
      <div className="grid grid-cols-3 gap-2">
        {KINDS.map((k) => (
          <button key={k.id} onClick={() => (setKind(k.id), setErr(null), k.id === 'youtube' && (setFile(null), setPreview(null)))} className={`flex flex-col items-center gap-1.5 rounded-2xl p-3 ring-1 transition ${kind === k.id ? 'bg-white/[0.1] ring-ember' : 'bg-white/[0.03] ring-white/10 hover:bg-white/[0.06]'}`}>
            <k.icon size={20} className={kind === k.id ? 'text-ember' : 'text-chalk/50'} />
            <span className="font-cond text-xs font-bold uppercase tracking-wider">{k.label}</span>
          </button>
        ))}
      </div>

      {kind === 'youtube' ? (
        <Field label="Lien de la vidéo" hint="Une vidéo ou un Short YouTube. Recommandé pour les vidéos de plus de 30 secondes : YouTube adapte la qualité au réseau de chacun.">
          <input value={yt} onChange={(e) => setYt(e.target.value)} placeholder="youtube.com/shorts/…" className={inputCls} />
        </Field>
      ) : (
        <>
          <button onClick={() => input.current?.click()} className="relative grid min-h-44 w-full place-items-center overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-dashed ring-white/15 transition hover:bg-white/[0.06]">
            {preview && kind === 'image' && <img src={preview} alt="" className="max-h-72 w-full object-contain" />}
            {preview && kind === 'video' && <video src={preview} muted playsInline className="max-h-72 w-full object-contain" />}
            {!preview && (
              <span className="flex flex-col items-center gap-2 p-6 text-center text-sm text-chalk/55">
                {kind === 'image' ? <ImagePlus size={28} /> : <Video size={28} />}
                {kind === 'image' ? 'Choisir une photo (elle est allégée sur le téléphone avant l’envoi)' : `Choisir une vidéo MP4 (${MAX_VIDEO_MB} Mo au plus)`}
              </span>
            )}
          </button>
          <input ref={input} type="file" accept={kind === 'image' ? 'image/*' : 'video/mp4,video/quicktime,video/webm,video/*'} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          {file && <p className="text-xs text-chalk/50">{file.name} · {fmtBytes(file.size)}</p>}
          {heavy && <p className="rounded-xl bg-crimson/15 p-3 text-sm text-crimson-hot ring-1 ring-crimson/40">Trop lourde pour le feed ({fmtBytes(file!.size)}). Publie-la sur YouTube (en Short) et colle le lien : elle s’adaptera au réseau de chacun.</p>}
          {mov && !heavy && <p className="rounded-xl bg-amber/10 p-3 text-xs text-amber ring-1 ring-amber/30">Vidéo d’iPhone (.mov) : certains téléphones Android ne la liront pas. Si possible, publie-la sur YouTube et colle le lien.</p>}
        </>
      )}

      <Field label="Légende (facultatif)">
        <input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={140} placeholder="Le poster de la soirée 🔥" className={inputCls} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Match (facultatif)">
          <select value={matchId ?? ''} onChange={(e) => setMatchId(e.target.value ? Number(e.target.value) : null)} className={inputCls}>
            <option value="">Aucun</option>
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                {t.teams.get(m.teamA!)?.name} – {t.teams.get(m.teamB!)?.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Signé">
          <input value={author} onChange={(e) => setAuthor(e.target.value)} maxLength={30} className={inputCls} />
        </Field>
      </div>

      {err && <p className="text-sm text-crimson-hot">{err}</p>}
      {progress !== null && (
        <div className="h-2 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-amber to-ember transition-[width] duration-300" style={{ width: `${Math.max(4, progress * 100)}%` }} />
        </div>
      )}
      <button onClick={() => void go()} disabled={!ready || !!heavy || progress !== null} className="btn btn-primary w-full !py-3.5 disabled:opacity-50">
        <Send size={17} /> {progress !== null ? `Envoi… ${Math.round(progress * 100)} %` : 'Publier dans le feed'}
      </button>
      <Help title="Pour que ça passe même avec un petit réseau">
        <p>Les photos sont réduites sur le téléphone avant l’envoi (≈ 200 Ko au lieu de 4 Mo), avec une vignette de 30 Ko pour le feed.</p>
        <p>Les vidéos courtes (moins de 30 s) passent ici. Au-delà, YouTube : il adapte la qualité au réseau de chaque spectateur.</p>
        {!live() && <p className="text-amber">Mode essai : la publication reste sur cet appareil.</p>}
      </Help>
    </Card>
  );
}
