import { Link } from 'react-router';
import { EVENT } from '../config/event';

/** Bascule entre les deux pages sœurs : l'annuaire des joueurs et les classements. */
export function PlayersTabs({ active, edition }: { active: 'joueurs' | 'classements'; edition: number }) {
  const q = edition !== EVENT.currentEdition ? `?edition=${edition}` : '';
  const tab = (to: string, id: typeof active, label: string) => (
    <Link
      to={to + q}
      aria-current={active === id ? 'page' : undefined}
      className={`rounded-full px-5 py-2 font-cond text-sm font-extrabold uppercase tracking-widest transition ${active === id ? 'bg-amber text-ink' : 'text-chalk/65 hover:text-chalk'}`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Joueurs et classements" className="mt-5 inline-flex rounded-full bg-white/5 p-1 ring-1 ring-white/10">
      {tab('/joueurs', 'joueurs', 'Joueurs')}
      {tab('/classements', 'classements', 'Classements')}
    </nav>
  );
}
