import { useEffect } from 'react';
import { Link } from 'react-router';

export default function NotFound() {
  // page introuvable : jamais dans Google
  useEffect(() => {
    document.title = 'Page introuvable · HOOPS BATTLE';
    document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')?.setAttribute('content', 'noindex, nofollow');
  }, []);
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <div className="font-display text-[30vw] leading-none text-white/5 md:text-[16rem]">AIR BALL</div>
      <p className="-mt-6 font-cond text-xl font-bold uppercase tracking-widest text-chalk/70">Cette page n’a touché ni le cercle ni la planche.</p>
      <Link to="/" className="btn btn-primary mt-8">Retour au terrain</Link>
    </div>
  );
}
