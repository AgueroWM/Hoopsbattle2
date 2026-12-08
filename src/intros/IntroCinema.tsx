import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { IntroTitle } from './IntroTitle';
import type { IntroProps } from './registry';
import { vibrate } from '../lib/perf';

/**
 * « Cinéma » — plan pré-calculé dans Blender (blender/intro_cinema.py), lu comme une vidéo.
 * 4 s, 30 i/s. Repères (secondes) : projecteurs 0,33 / 0,6 / 0,87, rebonds 1,13 / 2,13 / 2,8, arrêt 3,67.
 * Le titre est en HTML par-dessus : net à toutes les tailles, et modifiable sans nouveau rendu.
 */
export const CINEMA_SRC = { land: '/intro/cinema-16x9.mp4', port: '/intro/cinema-9x16.mp4' };
const TITLE_AT = 2.1;
const START_TIMEOUT = 2200; // au-delà, la connexion est trop lente : on ouvre directement l'accueil

export default function IntroCinema({ onDone, onFirstFrame, onFallback, contained }: IntroProps) {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [portrait, setPortrait] = useState<boolean | null>(null);
  const [title, setTitle] = useState(false);
  const [playing, setPlaying] = useState(false);

  useLayoutEffect(() => {
    const el = box.current;
    if (el) setPortrait(el.clientHeight > el.clientWidth * 1.05);
  }, []);

  useEffect(() => {
    const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
    if (!contained && (nav.connection?.saveData || /(^|-)2g/.test(nav.connection?.effectiveType ?? ''))) {
      onFallback?.();
      return;
    }
    const v = video.current;
    if (!v || portrait === null) return;
    const t0 = performance.now();
    let started = false;
    let raf = 0;
    const guard = window.setTimeout(() => !started && onFallback?.(), START_TIMEOUT);
    const tick = () => {
      if (v.currentTime >= TITLE_AT) {
        setTitle(true);
        vibrate(18);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    const onPlaying = () => {
      if (started) return;
      started = true;
      setPlaying(true);
      onFirstFrame?.(performance.now() - t0);
      raf = requestAnimationFrame(tick);
    };
    let end = 0;
    const onEnded = () => {
      end = window.setTimeout(onDone, 450);
    };
    const onError = () => onFallback?.();
    v.addEventListener('playing', onPlaying);
    v.addEventListener('ended', onEnded);
    v.addEventListener('error', onError);
    v.play().catch(() => onFallback?.());
    return () => {
      clearTimeout(guard);
      clearTimeout(end);
      cancelAnimationFrame(raf);
      v.removeEventListener('playing', onPlaying);
      v.removeEventListener('ended', onEnded);
      v.removeEventListener('error', onError);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portrait]);

  return (
    <div ref={box} className="absolute inset-0 overflow-hidden bg-[#04060f] @container">
      {portrait !== null && (
        <video
          ref={video}
          src={portrait ? CINEMA_SRC.port : CINEMA_SRC.land}
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          className={`${contained ? 'object-cover' : 'hb-plan'} absolute inset-0 h-full w-full transition-opacity duration-300 ${playing ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      {/* grain de pellicule + vignette (ajoutés ici plutôt que dans la vidéo : elle reste légère) */}
      <div className="grain pointer-events-none absolute inset-0" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,transparent_45%,rgba(0,0,0,0.55)_100%)]" />
      {title && (
        <motion.div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(255,220,170,0.4),transparent_60%)]" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.9 }} />
      )}
      {/* plein écran : même cadrage et même place du titre que l'accueil ; vignette du Labo : cadrage normal */}
      <div className={`${contained ? 'top-[34%]' : 'hb-titre'} absolute inset-x-0 -translate-y-1/2 px-[4cqw]`}>
        <IntroTitle show={title} />
      </div>
    </div>
  );
}
