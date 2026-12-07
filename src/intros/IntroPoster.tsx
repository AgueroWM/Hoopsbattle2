import { useEffect } from 'react';
import { IntroTitle } from './IntroTitle';
import type { IntroProps } from './registry';

/** Repli quand la vidéo ne peut pas démarrer : l'image finale du film (la même que l'accueil) et le titre. */
export function IntroPoster({ onDone, onFirstFrame }: IntroProps) {
  useEffect(() => {
    onFirstFrame?.(0);
    const t = window.setTimeout(onDone, 2400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#050505] @container">
      <picture>
        <source media="(orientation: portrait)" srcSet="/intro/hero-9x16.webp" />
        <img src="/intro/hero-16x9.webp" alt="" className="absolute inset-0 h-full w-full object-cover" />
      </picture>
      <div className="absolute inset-x-0 top-[34%] -translate-y-1/2 px-[4cqw]">
        <IntroTitle show />
      </div>
    </div>
  );
}
