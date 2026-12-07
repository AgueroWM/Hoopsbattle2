import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ArrowUp, BadgeCheck, Camera, Gauge, Play, Share2, Volume2, VolumeX, WifiOff, X } from 'lucide-react';
import { useTournament } from '../data/store';
import { EVENT } from '../config/event';
import { ago, fmtBytes, fmtDuration, setSaverPref, useFeed, useNetwork, type Filter, type Post } from '../lib/feed';
import { photosOpen } from '../lib/photos';
import { currentLive } from '../lib/edition';
import { PhotoSend } from '../components/Photos';
import { YouTubeMark } from '../components/Stream';
import { Layers } from '../components/FeedStrip';
import { essai } from '../lib/essai';
import { on } from '../config/features';
import NotFound from './NotFound';

/* ------------------------------------------------------------------
   /feed — le tournoi en photos et en vidéos.
   Tout le protocole « réseau moyen » est dans lib/feed.ts ; ici : l'affichage.
------------------------------------------------------------------- */

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'tout', label: 'Tout' },
  { id: 'photos', label: 'Photos' },
  { id: 'videos', label: 'Vidéos' },
  { id: 'archive', label: 'Édition I' },
];

export default function Feed() {
  if (!on('feed')) return <NotFound />;
  return <FeedPage />;
}

function FeedPage() {
  const [filter, setFilter] = useState<Filter>('tout');
  const f = useFeed({ filter });
  const net = useNetwork();
  const { t } = useTournament();
  const sentinel = useRef<HTMLDivElement>(null);
  const [sent, setSent] = useState(0);
  const { hash } = useLocation();
  // arrivée depuis l'accueil ou un lien partagé : on se place sur la publication
  const jumped = useRef('');
  useEffect(() => {
    if (!hash || jumped.current === hash || !f.posts.length) return;
    const el = document.getElementById(hash.slice(1));
    if (!el) return;
    jumped.current = hash;
    requestAnimationFrame(() => el.scrollIntoView({ block: 'center' }));
  }, [hash, f.posts.length]);

  // la page suivante se charge un peu avant d'arriver en bas
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && void f.loadMore(), { rootMargin: '900px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [f.loadMore]);

  useEffect(() => {
    const onSent = (e: Event) => setSent((e as CustomEvent<number>).detail);
    window.addEventListener('hb-outbox-sent', onSent);
    return () => window.removeEventListener('hb-outbox-sent', onSent);
  }, []);

  // envoyer sa photo : pendant un match (ou juste après) ; partout en mode essai
  const sendMatch = useMemo(() => {
    if (!t || !on('photosPublic')) return null;
    const lv = currentLive(t);
    if (lv) return lv;
    return [...t.matches].reverse().find((m) => photosOpen(m, EVENT.currentEdition) && m.editionId === EVENT.currentEdition) ?? (essai() ? t.matches.find((m) => m.editionId === EVENT.currentEdition) : null) ?? null;
  }, [t]);

  const ed2 = f.posts.filter((p) => p.editionId === null || p.editionId >= EVENT.currentEdition);
  const archive = f.posts.filter((p) => p.editionId !== null && p.editionId < EVENT.currentEdition);

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-24 md:px-8 md:pt-32">
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <div className="eyebrow mb-3">Feed · {EVENT.editions[EVENT.currentEdition].label}</div>
          <h1 className="font-display text-6xl md:text-8xl">
            Le tournoi, <span className="text-fire">en images</span>
          </h1>
          <p className="mt-4 max-w-xl text-chalk/70">Photos et vidéos du terrain, publiées par l’organisation et par les tribunes. Léger : ça s’ouvre même quand le réseau est faible.</p>
        </div>
        {sendMatch && (
          <div className="w-full max-w-sm">
            <PhotoSend matchId={sendMatch.id} />
          </div>
        )}
      </div>

      {/* filtres + réseau */}
      <div className="sticky top-16 z-30 -mx-4 mt-8 flex items-center gap-2 overflow-x-auto bg-ink/80 px-4 py-3 backdrop-blur-xl md:top-20 md:mx-0 md:rounded-full md:px-3 no-scrollbar">
        {FILTERS.map((x) => (
          <button
            key={x.id}
            onClick={() => setFilter(x.id)}
            className={`shrink-0 rounded-full px-4 py-2 font-cond text-sm font-bold uppercase tracking-wider transition ${filter === x.id ? 'bg-gradient-to-r from-amber to-ember text-ink shadow-[0_8px_24px_-10px_rgba(255,122,31,0.9)]' : 'bg-white/[0.05] text-chalk/65 ring-1 ring-white/10 hover:text-chalk'}`}
          >
            {x.label}
          </button>
        ))}
        <span className="flex-1" />
        <button
          onClick={() => setSaverPref(net.pref === 'auto' ? (net.saver ? 'off' : 'on') : net.pref === 'on' ? 'off' : 'auto')}
          className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 font-cond text-xs font-bold uppercase tracking-wider ring-1 transition ${net.saver ? 'bg-ember/15 text-ember ring-ember/40' : 'bg-white/[0.04] text-chalk/55 ring-white/10'}`}
          title={`Économie de data : ${net.saver ? 'activée' : 'désactivée'}${net.pref === 'auto' ? ' (automatique selon le réseau)' : ''}. Activée, les vidéos ne se lancent qu’au toucher, en version légère.`}
          aria-pressed={net.saver}
        >
          <Gauge size={14} /> Éco data
          <span className={`h-1.5 w-1.5 rounded-full ${net.saver ? 'bg-ember' : 'bg-chalk/30'}`} />
        </button>
      </div>

      <AnimatePresence>
        {!net.online && (
          <motion.div className="mt-3 flex items-center gap-2 rounded-2xl bg-white/[0.05] px-4 py-3 text-sm ring-1 ring-white/10" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <WifiOff size={16} className="text-amber" /> Hors ligne : voici les dernières publications enregistrées sur ton téléphone. La suite arrive dès que le réseau revient.
          </motion.div>
        )}
        {sent > 0 && (
          <motion.button onClick={() => setSent(0)} className="mt-3 flex w-full items-center gap-2 rounded-2xl bg-win/15 px-4 py-3 text-left text-sm ring-1 ring-win/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <BadgeCheck size={16} className="text-win" /> Le réseau est revenu : {sent > 1 ? `tes ${sent} photos sont parties` : 'ta photo est partie'}. Elle{sent > 1 ? 's' : ''} apparaîtr{sent > 1 ? 'ont' : 'a'} après validation.
          </motion.button>
        )}
      </AnimatePresence>

      {/* nouvelles publications arrivées en direct : on ne fait pas sauter la page */}
      <AnimatePresence>
        {f.fresh.length > 0 && (
          <motion.div className="pointer-events-none fixed inset-x-0 top-20 z-40 flex justify-center md:top-24" initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }}>
            <button
              onClick={() => {
                f.showFresh();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="pointer-events-auto flex items-center gap-2 rounded-full bg-gradient-to-r from-crimson to-ember px-4 py-2 font-cond text-sm font-extrabold uppercase tracking-wider shadow-[0_12px_40px_-10px_rgba(255,90,50,0.9)]"
            >
              <ArrowUp size={16} /> {f.fresh.length} nouvelle{f.fresh.length > 1 ? 's' : ''} publication{f.fresh.length > 1 ? 's' : ''}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-6">
        {f.state === 'loading' && !f.posts.length && <Skeletons />}
        {f.state === 'offline' && !f.posts.length && (
          <div className="panel p-8 text-center">
            <WifiOff className="mx-auto text-amber" />
            <div className="mt-3 font-display text-3xl">Pas de réseau</div>
            <p className="mt-2 text-sm text-chalk/60">Le feed s’affichera dès que le téléphone capte. Rien à recharger : il revient tout seul.</p>
          </div>
        )}

        {f.state !== 'loading' && filter !== 'archive' && ed2.length === 0 && (
          <div className="panel relative overflow-hidden p-6 md:p-8">
            <div className="absolute inset-0 bg-[radial-gradient(80%_120%_at_100%_0%,rgba(255,122,31,0.16),transparent_60%)]" />
            <div className="relative">
              <div className="eyebrow">{EVENT.editions[EVENT.currentEdition].label}</div>
              <div className="mt-1 font-display text-3xl md:text-5xl">Les premières images arrivent le {EVENT.editions[EVENT.currentEdition].dates.split(',')[0]} décembre</div>
              <p className="mt-3 max-w-xl text-sm text-chalk/65">
                Pendant les matchs, l’organisation publie ici les meilleures actions, et chacun peut envoyer sa photo des tribunes. En attendant, revivez l’{EVENT.editions[EVENT.currentEdition - 1]?.label ?? 'édition précédente'} juste en dessous.
              </p>
            </div>
          </div>
        )}

        {ed2.length > 0 && <Grid posts={ed2} />}

        {archive.length > 0 && (
          <section className="mt-12">
            {filter !== 'archive' && (
              <div className="mb-4 flex items-end justify-between gap-3">
                <div>
                  <div className="eyebrow">Archive</div>
                  <h2 className="font-display text-4xl md:text-5xl">Revivre l’{EVENT.editions[EVENT.currentEdition - 1]?.label}</h2>
                </div>
                <Link to="/edition-1" className="hidden items-center gap-1 font-cond text-sm font-bold uppercase tracking-wider text-amber md:flex">
                  L’hommage <ArrowRight size={14} />
                </Link>
              </div>
            )}
            <Grid posts={archive} />
          </section>
        )}

        <div ref={sentinel} className="h-px" />
        {f.more && <Skeletons n={3} />}
        {f.done && f.posts.length > 6 && <p className="mt-10 text-center font-cond text-xs font-bold uppercase tracking-[0.3em] text-chalk/35">Tu as tout vu</p>}
      </div>
    </div>
  );
}

function Grid({ posts }: { posts: Post[] }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {posts.map((p, i) => (
        <PostCard key={p.id} p={p} eager={i < 2} />
      ))}
    </div>
  );
}

function Skeletons({ n = 6 }: { n?: number }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-3xl bg-white/[0.03] ring-1 ring-white/10">
          <div className="aspect-[4/5] animate-pulse bg-white/[0.05]" />
          <div className="space-y-2 p-4">
            <div className="h-3 w-1/3 animate-pulse rounded bg-white/[0.07]" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-white/[0.05]" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- une publication ---------------- */

export function PostCard({ p, eager = false }: { p: Post; eager?: boolean }) {
  const { t } = useTournament();
  const m = p.matchId !== null ? t?.matches.find((x) => x.id === p.matchId) : undefined;
  const a = m?.teamA != null ? t?.teams.get(m.teamA) : undefined;
  const b = m?.teamB != null ? t?.teams.get(m.teamB) : undefined;
  const archive = p.editionId !== null && p.editionId < EVENT.currentEdition;
  const share = async () => {
    const url = `${location.origin}/feed#p${p.id}`;
    try {
      if (navigator.share) await navigator.share({ title: 'HOOPS BATTLE', text: p.caption ?? 'Sur le feed HOOPS BATTLE', url });
      else await navigator.clipboard.writeText(url);
    } catch {
      /* partage annulé */
    }
  };
  return (
    <motion.article
      id={`p${p.id}`}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -40px 0px' }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      className="group overflow-hidden rounded-3xl bg-white/[0.03] ring-1 ring-white/10 transition-shadow duration-500 [content-visibility:auto] hover:shadow-[0_30px_70px_-35px_rgba(255,122,31,0.55)] hover:ring-ember/30"
    >
      <Media p={p} eager={eager} />
      <div className="flex items-start gap-3 p-4">
        {p.official && !archive ? (
          <img src="/brand/logo-badge.webp" alt="" className="h-9 w-9 shrink-0 rounded-full bg-white object-contain p-0.5" />
        ) : (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-amber to-ember text-ink">
            <Camera size={16} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 font-cond text-sm font-extrabold uppercase tracking-wider">
            <span className="truncate">{p.official && !archive ? p.author ?? 'HOOPS BATTLE' : p.author ?? 'Les tribunes'}</span>
            {p.official && !archive && <BadgeCheck size={14} className="shrink-0 text-ember" />}
            {archive && <span className="shrink-0 rounded-full bg-amber/15 px-2 py-0.5 text-[10px] text-amber">Édition I</span>}
          </div>
          {p.caption && <p className="mt-1 text-sm leading-snug text-chalk/85">{p.caption}</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-chalk/45">
            {!archive && <span>{p.local === 'sending' ? 'Envoi…' : ago(p.createdAt)}</span>}
            {a && b && (
              <Link to={`/match/${m!.id}`} className="rounded-full bg-white/[0.06] px-2 py-0.5 font-cond font-bold uppercase tracking-wider text-chalk/65 hover:text-chalk">
                {a.name} – {b.name}
              </Link>
            )}
          </div>
        </div>
        <button onClick={() => void share()} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-chalk/50 transition hover:bg-white/10 hover:text-chalk" aria-label="Partager">
          <Share2 size={16} />
        </button>
      </div>
    </motion.article>
  );
}

/** La place est réservée (bon format, bonne couleur) avant que quoi que ce soit n'arrive : rien ne saute. */
const frame = (p: Post) => ({ aspectRatio: String(Math.min(16 / 9, Math.max(9 / 16, p.ratio))), backgroundColor: p.color });

function Media({ p, eager }: { p: Post; eager: boolean }) {
  if (p.kind === 'video') return <VideoMedia p={p} />;
  if (p.kind === 'youtube') return <YouTubeMedia p={p} />;
  return <ImageMedia p={p} eager={eager} />;
}

function ImageMedia({ p, eager }: { p: Post; eager: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="relative block w-full overflow-hidden" style={frame(p)} aria-label="Voir la photo en grand">
        <Layers p={p} eager={eager} className="group-hover:scale-[1.03]" />
      </button>
      {open && <Viewer p={p} onClose={() => setOpen(false)} />}
    </>
  );
}

function Viewer({ p, onClose }: { p: Post; onClose: () => void }) {
  const net = useNetwork();
  const [hd, setHd] = useState(!net.saver);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return createPortal(
    <motion.div className="fixed inset-0 z-[130] grid place-items-center bg-black/92 p-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} role="dialog" aria-label="Photo">
      <div className="relative max-h-[86vh] max-w-full" onClick={(e) => e.stopPropagation()}>
        {/* la vignette d'abord (déjà en cache), la photo entière par-dessus quand elle arrive */}
        <img src={p.thumb || p.full} alt="" className={`max-h-[86vh] max-w-full rounded-2xl object-contain ${full ? 'invisible' : ''}`} />
        {hd && p.full !== p.thumb && <img src={p.full} alt={p.caption ?? ''} onLoad={() => setFull(true)} className={`absolute inset-0 h-full w-full rounded-2xl object-contain transition-opacity duration-500 ${full ? 'opacity-100' : 'opacity-0'}`} />}
        {!hd && (
          <button onClick={() => setHd(true)} className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-4 py-2 font-cond text-xs font-bold uppercase tracking-wider">
            Voir en haute qualité
          </button>
        )}
        {hd && !full && p.full !== p.thumb && <span className="absolute right-3 top-3 h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />}
      </div>
      <button onClick={onClose} className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/10" aria-label="Fermer">
        <X />
      </button>
      {(p.caption || p.author) && <div className="absolute bottom-6 left-1/2 max-w-[90vw] -translate-x-1/2 truncate rounded-full bg-black/60 px-4 py-1.5 font-cond text-sm font-bold uppercase tracking-wider">{p.caption ?? `📸 ${p.author}`}</div>}
    </motion.div>,
    document.body,
  );
}

/* --- vidéo : une seule joue à la fois, jamais de téléchargement sans raison --- */
let playing: HTMLVideoElement | null = null;

function VideoMedia({ p }: { p: Post }) {
  const net = useNetwork();
  const ref = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(true);
  const [lite, setLite] = useState(net.saver || net.slow);
  const [waiting, setWaiting] = useState(false);
  const stalls = useRef(0);
  const played = useRef(false);
  // lecture automatique : seulement en colonne unique (téléphone), sur un bon réseau, une vidéo à la fois
  const auto = !net.saver && !net.slow && typeof window !== 'undefined' && window.innerWidth < 640;
  const src = lite && p.lite ? p.lite : p.full;

  // réseau rapide : la vidéo démarre (sans le son) quand elle est bien à l'écran, s'arrête quand elle sort
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        const v = ref.current;
        if (e.intersectionRatio >= 0.7 && auto) setStarted(true);
        if (v && e.intersectionRatio < 0.3 && !v.paused) v.pause();
        if (v && e.intersectionRatio >= 0.7 && auto && v.paused && started) void v.play().catch(() => {});
      },
      { threshold: [0, 0.3, 0.7] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [auto, started]);

  useEffect(() => {
    const v = ref.current;
    if (!started || !v) return;
    if (playing && playing !== v) playing.pause();
    playing = v;
    // le son n'est permis qu'après un geste : sinon on relance sans le son
    void v.play().catch(() => {
      v.muted = true;
      setMuted(true);
      void v.play().catch(() => {});
    });
  }, [started, src]);

  // la lecture bloque deux fois : on passe sur la version légère, au même moment de la vidéo
  const onWaiting = () => {
    setWaiting(true);
    if (!played.current) return; // l'attente du premier démarrage est normale
    stalls.current += 1;
    if (stalls.current >= 2 && !lite && p.lite && ref.current) {
      const at = ref.current.currentTime;
      setLite(true);
      requestAnimationFrame(() => {
        if (ref.current) ref.current.currentTime = at;
      });
    }
  };

  return (
    <div ref={box} className="relative w-full overflow-hidden bg-black" style={frame(p)}>
      {!started ? (
        <button onClick={() => (setStarted(true), setMuted(false))} className="absolute inset-0 block w-full text-left" aria-label="Lire la vidéo">
          <Layers p={p} className="group-hover:scale-[1.03]" />
          <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
          <span className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-gradient-to-br from-crimson to-ember shadow-[0_0_50px_rgba(255,90,40,0.6)] transition group-hover:scale-110">
            <Play size={26} fill="white" className="ml-1" />
          </span>
          <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-2.5 py-1 font-cond text-[11px] font-bold uppercase tracking-wider text-chalk/85">
            {fmtDuration(p.duration)}
            {p.bytes && (lite ? p.bytes.lite : p.bytes.full) ? ` · ${fmtBytes(lite && p.lite ? p.bytes.lite : p.bytes.full)}` : ''}
          </span>
        </button>
      ) : (
        <>
          <video
            ref={ref}
            key={src}
            src={src}
            poster={p.thumb || undefined}
            muted={muted}
            loop
            playsInline
            preload="none"
            onWaiting={onWaiting}
            onPlaying={() => {
              setWaiting(false);
              played.current = true;
            }}
            onClick={() => {
              const v = ref.current;
              if (!v) return;
              if (v.paused) {
                if (playing && playing !== v) playing.pause();
                playing = v;
                void v.play();
              } else setMuted((m) => !m);
            }}
            className="absolute inset-0 h-full w-full object-cover"
          />
          {waiting && <span className="absolute left-1/2 top-1/2 h-9 w-9 -translate-x-1/2 -translate-y-1/2 animate-spin rounded-full border-2 border-white/25 border-t-white" />}
          <button onClick={() => setMuted((m) => !m)} className="absolute bottom-3 right-3 grid h-9 w-9 place-items-center rounded-full bg-black/60" aria-label={muted ? 'Activer le son' : 'Couper le son'}>
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          {lite && p.lite && <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2 py-0.5 font-cond text-[10px] font-bold uppercase tracking-wider text-chalk/70">Version légère</span>}
        </>
      )}
    </div>
  );
}

function YouTubeMedia({ p }: { p: Post }) {
  const [on, setOn] = useState(false);
  return (
    <div className="relative w-full overflow-hidden bg-black" style={frame(p)}>
      {on ? (
        <iframe src={`https://www.youtube-nocookie.com/embed/${p.full}?autoplay=1&rel=0&modestbranding=1&playsinline=1`} title={p.caption ?? 'Vidéo YouTube'} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="absolute inset-0 h-full w-full" />
      ) : (
        <button onClick={() => setOn(true)} className="absolute inset-0 block w-full" aria-label="Lire la vidéo YouTube">
          <Layers p={p} className="group-hover:scale-[1.03]" />
          <span className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
          <span className="absolute left-1/2 top-1/2 grid h-14 w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-2xl bg-[#ff0033] shadow-[0_0_40px_rgba(255,0,51,0.5)] transition group-hover:scale-110">
            <Play size={24} fill="white" className="ml-0.5" />
          </span>
          <span className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 font-cond text-[11px] font-bold uppercase tracking-wider text-chalk/85">
            <YouTubeMark className="h-3.5 w-3.5 text-[#ff0033]" /> S’adapte à ton réseau
          </span>
        </button>
      )}
    </div>
  );
}

