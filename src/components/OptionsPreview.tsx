import { Link, useLocation } from 'react-router';
import { SlidersHorizontal } from 'lucide-react';
import { previewChanges } from '../config/features';
import { essai } from '../lib/essai';

/** Rappel discret : cet appareil voit un aperçu des options (/labo/options), pas le site public. */
export default function OptionsPreview() {
  const { pathname } = useLocation();
  const n = previewChanges().length;
  if (!n || /^\/(ecran|overlay|staff|admin|labo\/options)/.test(pathname)) return null;
  const withEssai = essai();
  return (
    <div className={`pointer-events-none fixed left-3 z-[69] md:left-4 ${withEssai ? 'top-[calc(env(safe-area-inset-top)+6.5rem)] md:top-auto md:bottom-16' : 'top-[calc(env(safe-area-inset-top)+4.1rem)] md:top-auto md:bottom-4'}`}>
      <Link
        to="/labo/options"
        className="pointer-events-auto flex items-center gap-2 rounded-full bg-night/90 py-1.5 pl-3 pr-3 font-cond text-[10px] font-extrabold uppercase tracking-widest text-amber ring-1 ring-amber/40 backdrop-blur md:text-xs"
      >
        <SlidersHorizontal size={13} /> Aperçu · {n} option{n > 1 ? 's' : ''} changée{n > 1 ? 's' : ''}
      </Link>
    </div>
  );
}
