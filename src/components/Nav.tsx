import { NavLink, Link, useLocation } from 'react-router';
import { Home, CalendarDays, Users, Shield, Radio, Trophy, Images } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTournament } from '../data/store';
import { dbHealth } from '../data/source';
import { supabase } from '../lib/supabase';
import { currentLive } from '../lib/edition';
import { EVENT } from '../config/event';
import { on } from '../config/features';
import { ADMIN_PATH } from '../config/acces';

/** pages plein écran sans menu : console staff, écran géant, incrustation YouTube */
export const isBare = (path: string) =>
  path === ADMIN_PATH || path.startsWith(`${ADMIN_PATH}/`) || /^\/(ecran|overlay|match\/\d+\/film)(\/|$)/.test(path);

const HOME = { to: '/', label: 'Accueil', icon: Home };
const MATCHS = { to: '/matchs', label: 'Matchs', icon: CalendarDays };
const LIVE = { to: '/live', label: 'Live', icon: Radio };
const FEED = { to: '/feed', label: 'Feed', icon: Images };
const JOUEURS = { to: '/joueurs', label: 'Joueurs', icon: Users };
const EQUIPES = { to: '/equipes', label: 'Équipes', icon: Shield };
const CLASSEMENTS = { to: '/classements', label: 'Classements', icon: Trophy };
// téléphone : 5 places ; avec le feed, Équipes passe par Joueurs (annuaire par équipe) et l'accueil
const LINKS = on('feed') ? [HOME, MATCHS, LIVE, FEED, JOUEURS] : [HOME, MATCHS, LIVE, JOUEURS, EQUIPES];
// ordinateur : tout est là (les classements aussi, sauf option contraire)
const DESKTOP_LINKS = [HOME, MATCHS, LIVE, ...(on('feed') ? [FEED] : []), JOUEURS, ...(on('menuClassements') ? [CLASSEMENTS] : []), EQUIPES];

export function TopNav() {
  const { t } = useTournament();
  const live = t && currentLive(t);
  const [scrolled, setScrolled] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  if (isBare(loc.pathname)) return null;

  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${scrolled ? 'bg-ink/80 shadow-[0_10px_40px_-20px_black] backdrop-blur-xl' : 'bg-transparent'}`}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 md:h-20 md:px-8">
        <Link to="/" className="group flex items-center gap-3" aria-label="Accueil HOOPS BATTLE">
          {/* logo entier, fond transparent : rien n'est rogné */}
          <img src="/brand/logo-hb.webp" alt="" width={400} height={303} className="h-10 w-auto drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)] transition-transform duration-500 group-hover:rotate-[-6deg] md:h-12" />
          <span className="font-display text-xl tracking-wide md:text-2xl">
            HOOPS <span className="text-battle">BATTLE</span>
          </span>
        </Link>
        <nav className="hidden items-center gap-1 md:flex">
          {DESKTOP_LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === '/'}
              className={({ isActive }) =>
                `relative rounded-full px-4 py-2 font-cond text-sm font-bold uppercase tracking-[0.14em] transition-colors ${isActive ? 'text-chalk' : 'text-chalk/55 hover:text-chalk'}`
              }
            >
              {({ isActive }) => (
                <>
                  {l.to === '/live' && live && <span className="live-dot absolute right-1.5 top-1.5" />}
                  {l.label}
                  {isActive && <span className="absolute inset-x-4 -bottom-0.5 h-0.5 rounded-full bg-gradient-to-r from-amber to-ember" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2 lg:gap-4">
          {live ? (
            <Link to="/live" className="hb-ring hb-ring-fast btn btn-primary !px-4 !py-2 text-sm"><span className="live-dot !bg-white" /> En direct</Link>
          ) : (
            <span className="hidden font-cond text-sm font-bold uppercase tracking-widest text-chalk/75 lg:inline">{EVENT.editions[EVENT.currentEdition].label}</span>
          )}
        </div>
      </div>
    </header>
  );
}

export function MobileDock() {
  const { t } = useTournament();
  const live = t && currentLive(t);
  const loc = useLocation();
  if (isBare(loc.pathname)) return null;
  return (
    <nav className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 md:hidden" aria-label="Navigation principale">
      <div className="mx-auto flex max-w-md items-center justify-between rounded-[1.6rem] border border-white/10 bg-ink/85 px-2 py-1.5 shadow-[0_20px_50px_-15px_black] backdrop-blur-xl">
        {LINKS.map((l) => {
          const center = l.to === '/live';
          return (
            <NavLink key={l.to} to={l.to} end={l.to === '/'} className="flex flex-1 justify-center">
              {({ isActive }) =>
                center ? (
                  <span className={`relative -mt-7 grid h-16 w-16 place-items-center rounded-full ${live ? 'is-live bg-gradient-to-br from-flame to-[#ff5a3d] shadow-[0_10px_30px_-5px_rgba(238,79,20,0.8)]' : 'bg-gradient-to-br from-amber to-[#ff8a1f] shadow-[0_10px_30px_-8px_rgba(247,168,35,0.8)]'} ring-4 ring-ink`}>
                    {/* le bouton « émet » : des ondes partent du cercle, plus vite pendant un match en direct */}
                    <span className="hb-wave" aria-hidden />
                    {live && <span className="hb-wave" aria-hidden />}
                    <span className="hb-gloss" aria-hidden />
                    <span className={`relative flex flex-col items-center ${live ? 'text-white' : 'text-ink'}`}>
                      <Antenna />
                      <span className="font-cond text-[10px] font-extrabold uppercase tracking-wider">Live</span>
                    </span>
                  </span>
                ) : (
                  <span className={`flex flex-col items-center gap-0.5 rounded-2xl px-3 py-1.5 transition-colors ${isActive ? 'text-ember-hot' : 'text-chalk/50'}`}>
                    <l.icon size={20} strokeWidth={isActive ? 2.4 : 1.8} />
                    <span className="font-cond text-[10px] font-bold uppercase tracking-wider">{l.label}</span>
                  </span>
                )
              }
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

export function Footer() {
  const loc = useLocation();
  const { t } = useTournament();
  if (isBare(loc.pathname)) return null;
  return (
    <footer className="relative mt-24 border-t border-white/10 bg-night/60 pb-32 pt-14 md:pb-14">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 md:grid-cols-[1.4fr_1fr_1fr] md:px-8">
        <div>
          <div className="font-display text-4xl">
            HOOPS <span className="text-battle">BATTLE</span>
          </div>
          <p className="mt-3 max-w-sm text-sm text-muted">
            {EVENT.tagline}. Le tournoi de basket de {EVENT.city}, ses stats officielles et ses cartes joueurs.
          </p>
          <div className="mt-6 flex items-center gap-4">
            {EVENT.partners.map((p) => (
              <img key={p.name} src={p.logo} alt={p.name} className="h-10 w-auto rounded-md bg-white p-1 opacity-80 transition hover:opacity-100" />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2 font-cond text-sm font-bold uppercase tracking-widest text-chalk/70">
          {DESKTOP_LINKS.map((l) => (
            <Link key={l.to} to={l.to} className="hover:text-amber">
              {l.label}
            </Link>
          ))}
          <Link to="/edition-2" className="text-amber/80 hover:text-amber">
            Hommage Édition II
          </Link>
          <Link to="/edition-1" className="text-amber/80 hover:text-amber">
            Archive Édition I
          </Link>
        </div>
        <div className="text-sm text-muted">
          <div className="eyebrow mb-3">Diffusion</div>
          <p>
            Tous les matchs en direct sur{' '}
            {EVENT.youtube.url ? (
              <a href={EVENT.youtube.url} target="_blank" rel="noreferrer" className="text-chalk hover:text-amber">YouTube</a>
            ) : (
              <span className="text-chalk">YouTube</span>
            )}
            <br />
            <a href={EVENT.instagram} target="_blank" rel="noreferrer" className="text-chalk hover:text-amber">@omega_sport242</a> sur Instagram et Facebook
          </p>
          <p className="mt-4 text-xs opacity-60">
            {t?.source === 'cache' ? 'Hors ligne · dernière version reçue' : t?.source === 'demo' && supabase && dbHealth() === 'unreachable' ? 'Hors ligne · archive de l’Édition II' : t?.source === 'demo' ? 'Archive de l’Édition II' : t?.statsUnavailable ? 'Statistiques momentanément indisponibles' : t ? 'Données en direct' : 'Chargement'} · © {new Date().getFullYear()} HOOPS BATTLE
          </p>
        </div>
      </div>
    </footer>
  );
}

/** L'antenne du bouton Live : un point et deux ondes de chaque côté, qui s'allument l'une après l'autre. */
function Antenna() {
  return (
    <svg viewBox="0 0 32 20" width={30} height={19} fill="none" stroke="currentColor" strokeWidth={2.3} strokeLinecap="round" aria-hidden>
      <circle className="hb-sig-dot" cx="16" cy="10" r="2.7" fill="currentColor" stroke="none" />
      <path className="hb-sig-1" d="M11.47 5.47A6.4 6.4 0 0 0 11.47 14.53M20.53 5.47A6.4 6.4 0 0 1 20.53 14.53" />
      <path className="hb-sig-2" d="M8.58 2.58A10.5 10.5 0 0 0 8.58 17.42M23.42 2.58A10.5 10.5 0 0 1 23.42 17.42" />
    </svg>
  );
}
