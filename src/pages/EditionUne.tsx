import { useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight, Camera, Play } from 'lucide-react';
import { EVENT } from '../config/event';
import { EDITION_1 } from '../config/edition-1';
import { Reveal } from '../components/ui';
import { Chapter } from '../components/Story';
import { EditionsStrip } from '../components/EditionsStrip';
import { embedOf } from '../lib/stream';

/** Archive de l'Édition I : la page existe dès maintenant ; ses vidéos et photos arrivent (src/config/edition-1.ts). */
export default function EditionUne() {
  const { videos, photos } = EDITION_1;
  return (
    <div className="overflow-x-clip">
      {/* ============ OUVERTURE ============ */}
      <section className="grain court-lines relative flex min-h-[78svh] items-end overflow-hidden pb-16 pt-28 md:items-center md:pb-20">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_35%,rgba(255,122,31,0.22),transparent_55%),radial-gradient(ellipse_at_10%_90%,rgba(247,168,35,0.1),transparent_60%)]" />
        {/* un ballon dessiné au trait, qui tourne lentement : le premier ballon du tournoi */}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute -right-[22vw] top-[18%] w-[78vw] md:-right-[4vw] md:top-1/2 md:w-[36rem] md:-translate-y-1/2"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
        >
          <svg viewBox="0 0 200 200" className="w-full animate-[hb-spin_90s_linear_infinite] text-ember/25" fill="none" stroke="currentColor" strokeWidth="1.4">
            <circle cx="100" cy="100" r="96" />
            <path d="M100 4v192M4 100h192" />
            <path d="M32 32c26 20 40 44 40 68s-14 48-40 68M168 32c-26 20-40 44-40 68s14 48 40 68" />
          </svg>
        </motion.div>
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-transparent" />
        <div className="relative mx-auto w-full max-w-7xl px-4 md:px-8">
          <motion.div className="eyebrow mb-5 flex items-center gap-3" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
            <span className="h-px w-10 bg-amber" /> Archive · {EDITION_1.label}
          </motion.div>
          <motion.h1 className="max-w-4xl font-display text-[17vw] leading-[0.85] md:text-[8.5rem]" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}>
            Là où tout
            <br />
            <span className="text-fire">a commencé</span>
          </motion.h1>
          <motion.p className="mt-6 max-w-xl text-lg text-chalk/75 md:text-xl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
            La toute première édition du {EVENT.brand}, à {EVENT.city}. On rassemble ses images : les vidéos et les photos arrivent ici très bientôt.
          </motion.p>
        </div>
      </section>

      {/* ============ LES VIDÉOS ============ */}
      <section className="mx-auto max-w-7xl px-4 py-16 md:px-8 md:py-24">
        <Chapter n="01" label="Les vidéos" />
        <Reveal>
          <h2 className="max-w-3xl font-display text-5xl md:text-7xl">
            {videos.length ? (
              <>
                Revivre <span className="text-blaze">l’Édition I</span>
              </>
            ) : (
              <>
                Les images <span className="text-blaze">arrivent</span>
              </>
            )}
          </h2>
        </Reveal>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {videos.length
            ? videos.map((v, i) => (
                <Reveal key={v.youtubeId} delay={i * 0.05}>
                  <VideoTile id={v.youtubeId} title={v.title} />
                </Reveal>
              ))
            : ['La bande-annonce', 'Les plus belles actions', 'La finale'].map((label, i) => (
                <Reveal key={label} delay={i * 0.06}>
                  <div className="hb-wait relative grid aspect-video place-items-center overflow-hidden rounded-2xl ring-1 ring-white/10">
                    <div className="flex flex-col items-center gap-3 text-center">
                      <span className="grid h-14 w-14 place-items-center rounded-full bg-white/[0.06] text-chalk/40 ring-1 ring-white/10">
                        <Play size={22} className="translate-x-0.5" />
                      </span>
                      <span className="font-cond text-sm font-bold uppercase tracking-[0.2em] text-chalk/55">{label}</span>
                      <span className="font-cond text-[11px] font-bold uppercase tracking-[0.3em] text-amber/70">Bientôt</span>
                    </div>
                  </div>
                </Reveal>
              ))}
        </div>
        {photos.length > 0 && (
          <div className="mt-16">
            <Chapter n="02" label="Les photos" />
            <div className="columns-2 gap-3 md:columns-3">
              {photos.map((p) => (
                <img key={p.src} src={p.src} alt={p.alt} loading="lazy" className="mb-3 w-full rounded-2xl ring-1 ring-white/10" />
              ))}
            </div>
          </div>
        )}
        <Reveal>
          <a href={EVENT.instagram} target="_blank" rel="noreferrer" className="panel mt-12 flex flex-col items-start gap-4 p-6 transition hover:bg-white/[0.07] md:flex-row md:items-center md:justify-between md:p-8">
            <div>
              <div className="eyebrow mb-2">Tu y étais ?</div>
              <div className="font-display text-3xl md:text-4xl">Tes vidéos de l’Édition I ont leur place ici</div>
              <p className="mt-2 max-w-xl text-sm text-chalk/65">Envoie-les à Omega Sport sur Instagram : on les ajoute à l’archive.</p>
            </div>
            <span className="btn btn-ghost shrink-0">
              <Camera size={17} /> @omega_sport242
            </span>
          </a>
        </Reveal>
      </section>

      {/* ============ LES ÉDITIONS ============ */}
      <section className="mx-auto max-w-7xl px-4 pb-8 md:px-8">
        <EditionsStrip current={1} />
        <div className="mt-12 flex justify-center">
          <Link to="/" className="btn btn-primary">
            Place à l’Édition III <ArrowRight size={18} />
          </Link>
        </div>
      </section>
    </div>
  );
}

/** Une vidéo YouTube : la vignette d'abord, le lecteur seulement au clic (rien ne se charge avant). */
function VideoTile({ id, title }: { id: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <figure className="overflow-hidden rounded-2xl bg-night ring-1 ring-white/10">
      <div className="relative aspect-video">
        {playing ? (
          <iframe src={embedOf(id)} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="absolute inset-0 h-full w-full" />
        ) : (
          <button onClick={() => setPlaying(true)} className="group absolute inset-0 block" aria-label={`Lire : ${title}`}>
            <img src={`https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
            <span className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
            <span className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-flame text-white shadow-[0_10px_30px_-6px_rgba(238,79,20,0.9)] transition-transform group-hover:scale-110">
              <Play size={22} className="translate-x-0.5 fill-current" />
            </span>
          </button>
        )}
      </div>
      <figcaption className="px-4 py-3 font-cond text-sm font-bold uppercase tracking-wider text-chalk/80">{title}</figcaption>
    </figure>
  );
}
