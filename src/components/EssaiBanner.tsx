import { useLocation } from 'react-router';
import { FlaskConical, X } from 'lucide-react';
import { essai, leaveEssai } from '../lib/essai';
import { ADMIN_PATH } from '../config/acces';

/** Rappel permanent : en mode essai, rien de ce qu'on fait ne part dans la base. */
export default function EssaiBanner() {
  const { pathname } = useLocation();
  // l'écran géant et la page du concours affichent déjà leur propre mention
  if (!essai() || /^\/(ecran|slam-dunk|overlay|staff)/.test(pathname)) return null;
  return (
    <div className={`pointer-events-none fixed inset-x-0 z-[70] flex justify-center px-3 ${pathname.startsWith(ADMIN_PATH) ? 'bottom-[calc(env(safe-area-inset-bottom)+0.75rem)]' : 'top-[calc(env(safe-area-inset-top)+4.1rem)] md:top-auto md:bottom-4'}`}>
      <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-amber py-1 pl-3 pr-1 font-cond text-[10px] font-extrabold uppercase tracking-widest text-ink shadow-[0_10px_30px_-8px_rgba(0,0,0,0.8)] md:text-xs">
        <FlaskConical size={13} />
        <span>Mode essai · rien n’est envoyé</span>
        <button onClick={leaveEssai} className="flex items-center gap-1 rounded-full bg-ink px-2.5 py-1 text-amber" aria-label="Quitter le mode essai">
          Quitter <X size={12} />
        </button>
      </div>
    </div>
  );
}
