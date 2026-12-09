import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { Reveal } from './ui';

/** Les trois éditions côte à côte : d'où vient le tournoi, où il en est. `current` = 1, 2 ou 3 (numéro d'édition, pas l'identifiant de la base). */
const EDITIONS = [
  { n: 1, roman: 'I', to: '/edition-1', title: 'Là où tout a commencé', sub: 'Archive · vidéos et photos' },
  { n: 2, roman: 'II', to: '/edition-2', title: 'Standing ovation', sub: 'Hommage · champion, records, joueurs' },
  { n: 3, roman: 'III', to: '/', title: 'Décembre 2026', sub: 'En cours · 12, 13 et 19 décembre' },
];

export function EditionsStrip({ current }: { current: number }) {
  return (
    <div>
      <div className="eyebrow mb-4">Les éditions du tournoi</div>
      <div className="grid gap-3 md:grid-cols-3">
        {EDITIONS.map((e, i) => {
          const here = e.n === current;
          return (
            <Reveal key={e.n} delay={i * 0.06}>
              <Link
                to={e.to}
                aria-current={here ? 'page' : undefined}
                className={`group relative flex h-full items-center gap-4 overflow-hidden rounded-2xl p-5 ring-1 transition ${here ? 'bg-ember/10 ring-ember/40' : 'bg-white/[0.03] ring-white/10 hover:bg-white/[0.06] hover:ring-amber/40'}`}
              >
                <span className={`w-16 shrink-0 text-center font-display text-5xl ${here ? 'text-battle' : 'text-chalk/30 transition-colors group-hover:text-amber'}`}>{e.roman}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-cond text-[11px] font-bold uppercase tracking-[0.25em] text-chalk/50">Édition {e.roman}{here ? ' · ici' : ''}</span>
                  <span className="mt-0.5 block font-cond text-xl font-extrabold uppercase leading-tight">{e.title}</span>
                  <span className="mt-0.5 block truncate text-xs text-chalk/55">{e.sub}</span>
                </span>
                {!here && <ArrowRight size={17} className="shrink-0 text-amber transition-transform group-hover:translate-x-1" />}
              </Link>
            </Reveal>
          );
        })}
      </div>
    </div>
  );
}
