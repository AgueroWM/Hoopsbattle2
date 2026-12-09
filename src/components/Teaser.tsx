import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { createPortal } from 'react-dom';
import { Maximize2, Volume2, VolumeX, X } from 'lucide-react';
import { EVENT } from '../config/event';

/* ------------------------------------------------------------------
   LES VISUELS OFFICIELS DU TOURNOI (bande-annonce et affiche d'Omega Sport)
   Deux vidéos verticales façon « stories » : elles jouent en silence quand on les voit, le son à la demande,
   et l'affiche du programme. Fichiers dans public/teaser/ (vidéos H.264 720×1280, images WebP).
------------------------------------------------------------------- */

const CLIPS = [
  { src: '/teaser/teaser-1.mp4', poster: '/teaser/teaser-1.webp', label: 'La bande-annonce' },
  { src: '/teaser/teaser-2.mp4', poster: '/teaser/teaser-2.webp', label: 'On est de retour' },
];
export const AFFICHE_ALT =
  'Affiche officielle : qualifications les 12 et 13 décembre de 10 h à 21 h, grande finale le 19 décembre de 15 h à 21 h, au Terrain Omega Sport, centre-ville, en face du Zanzi.';

function Clip({ src, poster, label, active, onSound }: { src: string; poster: string; label: string; active: boolean; onSound: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  // preload="none" : rien n'est téléchargé avant que la vidéo arrive à l'écran et démarre
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) void v.play().catch(() => {});
        } else v.pause();
      },
      { threshold: 0.35 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.muted = !active;
    if (active) void v.play().catch(() => {});
  }, [active]);
  const full = () => {
    const v = ref.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!v) return;
    v.muted = false;
    onSound();
    if (v.requestFullscreen) void v.requestFullscreen().catch(() => v.webkitEnterFullscreen?.());
    else v.webkitEnterFullscreen?.();
  };
  return (
    <figure className="group relative aspect-[9/16] w-full overflow-hidden rounded-[1.6rem] bg-night ring-1 ring-white/10">
      <video
        ref={ref}
        src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        aria-label={label}
        className="h-full w-full object-cover"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/70 to-transparent" />
      <figcaption className="absolute bottom-3 left-4 font-cond text-xs font-extrabold uppercase tracking-[0.2em] text-chalk/85">{label}</figcaption>
      <div className="absolute right-3 top-3 flex gap-2">
        <button onClick={onSound} aria-label={active ? 'Couper le son' : 'Activer le son'} className="grid h-10 w-10 place-items-center rounded-full bg-black/45 text-chalk ring-1 ring-white/20 backdrop-blur transition hover:bg-black/65">
          {active ? <Volume2 size={17} /> : <VolumeX size={17} />}
        </button>
        <button onClick={full} aria-label="Plein écran" className="grid h-10 w-10 place-items-center rounded-full bg-black/45 text-chalk ring-1 ring-white/20 backdrop-blur transition hover:bg-black/65">
          <Maximize2 size={16} />
        </button>
      </div>
    </figure>
  );
}

/** affiche=false : l'affiche est déjà en ouverture de la page (accueil), on ne montre que les deux vidéos. */
export default function Teaser({ title = true, affiche = true }: { title?: boolean; affiche?: boolean }) {
  const [sound, setSound] = useState<number | null>(null); // un seul clip a le son à la fois
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    if (!zoom) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setZoom(false);
    window.addEventListener('keydown', k);
    // la page ne défile pas derrière l'affiche ouverte
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', k);
      document.body.style.overflow = before;
    };
  }, [zoom]);
  return (
    <div>
      {title && (
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="eyebrow mb-2">Visuels officiels · {EVENT.venue}</div>
            <h2 className="font-display text-4xl md:text-6xl">
              La <span className="text-fire">bande-annonce</span>
            </h2>
          </div>
          <a href={EVENT.instagram} target="_blank" rel="noreferrer" className="font-cond text-xs font-bold uppercase tracking-[0.25em] text-chalk/55 transition hover:text-amber">
            @omega_sport242 →
          </a>
        </div>
      )}
      {/* téléphone : on fait défiler comme des stories ; ordinateur : les trois côte à côte */}
      <div className={`no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:items-center md:gap-5 md:overflow-visible md:px-0 ${affiche ? 'md:grid-cols-[1fr_1fr_1.55fr]' : 'md:max-w-3xl md:grid-cols-2'}`}>
        {CLIPS.map((c, i) => (
          <motion.div
            key={c.src}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ delay: i * 0.08, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            className="w-[64vw] max-w-[300px] shrink-0 snap-center md:w-auto md:max-w-none"
          >
            <Clip {...c} active={sound === i} onSound={() => setSound((s) => (s === i ? null : i))} />
          </motion.div>
        ))}
        {affiche && (
        <motion.button
          onClick={() => setZoom(true)}
          initial={{ opacity: 0, y: 30, rotate: 0 }}
          whileInView={{ opacity: 1, y: 0, rotate: -1.5 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ delay: 0.16, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="group relative w-[86vw] max-w-[420px] shrink-0 snap-center overflow-hidden rounded-[1.6rem] text-left shadow-[0_30px_80px_-30px_rgba(255,122,31,0.6)] ring-1 ring-white/15 md:w-auto md:max-w-none"
          aria-label="Agrandir l’affiche"
        >
          <img src="/teaser/affiche-540.webp" srcSet="/teaser/affiche-540.webp 540w, /teaser/affiche.webp 1080w" sizes="(min-width: 768px) 40vw, 86vw" alt={AFFICHE_ALT} loading="lazy" className="aspect-square w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
          <span className="absolute bottom-3 right-3 rounded-full bg-black/55 px-3 py-1.5 font-cond text-[11px] font-bold uppercase tracking-[0.2em] text-chalk ring-1 ring-white/20 backdrop-blur">L’affiche · agrandir</span>
        </motion.button>
        )}
      </div>
      {/* l'affiche en grand, à la racine de la page : au-dessus du menu et de tout le reste */}
      {createPortal(
        <AnimatePresence>
          {zoom && (
            <motion.div
              className="fixed inset-0 z-[200] grid place-items-center bg-black/90 p-4 backdrop-blur"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setZoom(false)}
              role="dialog"
              aria-modal="true"
              aria-label="L’affiche du tournoi"
            >
              <motion.img src="/teaser/affiche.webp" alt={AFFICHE_ALT} initial={{ scale: 0.92 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="max-h-[88vh] w-auto max-w-full rounded-2xl" />
              <button onClick={() => setZoom(false)} aria-label="Fermer" className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-chalk ring-1 ring-white/20">
                <X size={20} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  );
}
