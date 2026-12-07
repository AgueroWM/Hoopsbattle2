import { Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { chosenIntro, introInfo, INTROS, type IntroId } from '../intros/registry';
import { on } from '../config/features';

const SEEN_KEY = 'hb_intro_seen_v3';
const homeEntry = typeof window !== 'undefined' && location.pathname === '/';
let closedOnThisPage = false;

/**
 * Ouverture : une fois par session sur l'accueil, passable à tout moment, jamais bloquante.
 * La version jouée est celle choisie dans le Labo (/labo/intro) ; `?intro=cinema|shoot` en force une.
 * Si elle ne peut pas se jouer : sans 3D, « Tire pour entrer » laisse la place à « Cinéma » ; si la vidéo est trop lente,
 * on ouvre directement l'accueil, qui commence sur la même image (rien n'est perdu).
 */
/** L'intro va-t-elle se jouer sur cette page ? (même règle que ci-dessous, utilisable par l'accueil) */
export function introWillShow() {
  if (!homeEntry || closedOnThisPage) return false;
  if (new URLSearchParams(location.search).has('intro')) return true; // forcé depuis le Labo
  if (!on('introFilm')) return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    return !sessionStorage.getItem(SEEN_KEY);
  } catch {
    return false;
  }
}
/** Envoyé quand l'intro se ferme : l'accueil (même image) prend le relais. */
export const INTRO_DONE = 'hb-intro-done';

export default function Intro() {
  const [variant, setVariant] = useState<IntroId>(() => {
    const q = new URLSearchParams(location.search).get('intro');
    return INTROS.some((i) => i.id === q) ? (q as IntroId) : chosenIntro();
  });
  const [show, setShow] = useState(introWillShow);

  const close = useCallback(() => {
    closedOnThisPage = true;
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      // La fermeture reste valable pour la page courante.
    }
    setShow(false);
    window.dispatchEvent(new Event(INTRO_DONE));
  }, []);

  useEffect(() => {
    if (!show) return;
    document.documentElement.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => (e.key === 'Escape' || e.key === 'Enter') && close();
    window.addEventListener('keydown', key);
    // filet de sécurité : jamais plus de 12 s, quoi qu'il arrive
    const guard = window.setTimeout(close, 12000);
    return () => {
      document.documentElement.style.overflow = '';
      window.removeEventListener('keydown', key);
      clearTimeout(guard);
    };
  }, [show, close]);

  const { Component } = introInfo(variant);
  const interactive = variant === 'shoot';

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="intro"
          className="fixed inset-0 z-[100] bg-ink"
          initial={{ opacity: 1 }}
          exit={variant === 'cinema' ? { opacity: 0 } : { opacity: 0, scale: 1.04, filter: 'blur(8px)' }}
          transition={{ duration: variant === 'cinema' ? 0.9 : 0.7, ease: [0.16, 1, 0.3, 1] }}
          onClick={interactive ? undefined : close}
          role="dialog"
          aria-label="Introduction"
        >
          <Suspense fallback={null}>
            <Component key={variant} onDone={close} onFallback={() => (variant === 'shoot' ? setVariant('cinema') : close())} />
          </Suspense>
          <button
            onClick={(e) => {
              e.stopPropagation();
              close();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-5 z-10 rounded-full bg-white/10 px-5 py-2.5 font-cond text-sm font-bold uppercase tracking-widest text-chalk/80 ring-1 ring-white/15 backdrop-blur hover:bg-white/20"
          >
            Passer ›
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
