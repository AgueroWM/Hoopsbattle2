import { AlertesDirection } from '../admin/AlertesDirection';
import { useEffect, useState } from 'react';
import { Link, NavLink, useParams } from 'react-router';
import type { Session } from '@supabase/supabase-js';
import { CalendarClock, CalendarDays, Camera, ClipboardList, ExternalLink, Flame, KeyRound, LayoutDashboard, LogOut, RotateCcw, Shield, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { enterEssai, essai, leaveEssai, live } from '../lib/essai';
import { getLocal, setLocal } from '../lib/device';
import { dbHealth, mapTeam, mapPlayer } from '../data/source';
import { useTournament } from '../data/store';
import type { Team, Player } from '../data/types';
import { EVENT } from '../config/event';
import { edition } from '../lib/edition';
import { hasDemoChanges, resetDemo } from '../admin/api';
import { readiness, readinessScore } from '../admin/readiness';
import Dashboard from '../admin/Dashboard';
import EditionAdmin from '../admin/EditionAdmin';
import TeamsAdmin from '../admin/TeamsAdmin';
import PlayersAdmin from '../admin/PlayersAdmin';
import ScheduleAdmin from '../admin/ScheduleAdmin';
import RegieAdmin from '../admin/RegieAdmin';
import StaffAdmin from '../admin/StaffAdmin';
import MatchDay from '../admin/MatchDay';
import FeedAdmin from '../admin/FeedAdmin';
import SlamDunkAdmin from '../admin/SlamDunkAdmin';
import { inputCls } from '../admin/ui';
import { on } from '../config/features';

/* ------------------------------------------------------------------
   Espace organisation (/admin)
   Tout ce qu'il faut pour préparer et faire tourner l'édition, sans ouvrir Supabase.
   - base branchée : Direction (tout) et Statisticiens (tout sauf « Accès »)
   - sans base : mode démo, les changements restent sur cet appareil
------------------------------------------------------------------- */

export const SECTIONS = [
  { id: '', label: 'Pilotage', icon: LayoutDashboard, help: 'Où en est la préparation' },
  { id: 'jour', label: 'Saisie des stats', icon: ClipboardList, help: 'Console, score, dossards' },
  { id: 'edition', label: 'Édition', icon: CalendarDays, help: 'Dates, coup d’envoi, lieu' },
  { id: 'equipes', label: 'Équipes', icon: Shield, help: 'Inscrire, annoncer, révéler' },
  { id: 'joueurs', label: 'Joueurs', icon: Users, help: 'Effectifs et photos' },
  { id: 'calendrier', label: 'Calendrier', icon: CalendarClock, help: 'Matchs, horaires, direct' },
  { id: 'slam-dunk', label: 'Slam dunk', icon: Flame, help: 'Concours, vote, direct' },
  { id: 'feed', label: 'Feed', icon: Camera, help: 'Publier, valider les envois' },
  { id: 'staff', label: 'Accès', icon: KeyRound, help: 'Qui a accès' },
] as const;

/** Les statisticiens voient l'essentiel : la saisie des stats d'abord, rien sur la préparation ni les accès. */
const STATS_SECTIONS = [
  { id: '', label: 'Saisie des stats', icon: ClipboardList, help: 'Console, score, dossards' },
  // « Feed » seulement si le feed ou les photos du public sont ouverts (cachés dans la version provisoire)
  ...SECTIONS.filter((s) => ['equipes', 'joueurs', 'calendrier', 'slam-dunk', ...(on('feed') || on('photosPublic') ? ['feed'] : [])].includes(s.id)),
];

/** Version provisoire (8 décembre) : c'est le statisticien qui a l'accès, la partie Direction est fermée.
    Un compte Direction voit alors l'espace statisticien. Remettre `true` pour la rouvrir. */
const DIRECTION_OUVERTE = false;

/** admin = Direction (tout) ; stats = Statisticien (tout sauf « Accès ») ; staff = table de marque / modération */
type Role = 'admin' | 'stats' | 'staff' | 'none';
export const ROLE_LABEL: Record<Role, string> = { admin: 'Direction', stats: 'Statisticien', staff: 'Table de marque', none: '' };

/** Mode essai : voir l'espace comme la Direction ou comme un statisticien */
const essaiRole = (): Role => (DIRECTION_OUVERTE && getLocal<string>('hb_essai_role', 'admin') !== 'stats' ? 'admin' : 'stats');

async function fetchRole(): Promise<Role> {
  const r = await supabase!.rpc('my_role');
  if (!r.error) return r.data === 'admin' ? 'admin' : r.data === 'stats' ? 'stats' : r.data ? 'staff' : 'none';
  // ancienne base (sans my_role) : on se rabat sur is_admin / is_staff
  const [a, s] = await Promise.all([supabase!.rpc('is_admin'), supabase!.rpc('is_staff')]);
  return a.data === true ? 'admin' : s.data === true ? 'staff' : 'none';
}

export default function Admin({ children }: { children?: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!live());
  const [access, setAccess] = useState<{ userId: string; role: Role } | null>(null);
  const role = session && access?.userId === session.user.id ? access.role : null;
  const { t } = useTournament();

  useEffect(() => {
    if (!live() || !supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!live() || !session) { setAccess(null); return; }
    let active = true;
    const accept = (role: Role) => { if (active) setAccess({ userId: session.user.id, role }); };
    fetchRole().then(accept, () => accept('none'));
    return () => { active = false; };
  }, [session]);

  if (!ready) return <Center>Chargement…</Center>;
  // base branchée mais pas encore prête : on explique quoi faire au lieu d'afficher une erreur
  if (!supabase && !essai() && !import.meta.env.DEV) return <Center>Espace organisation indisponible.</Center>;
  if (live() && !session) return <Login />;
  if (live() && role === null) return <Center>Vérification des droits…</Center>;
  if (live() && role !== 'admin' && role !== 'stats')
    return (
      <Center>
        <div className="font-display text-4xl">Réservé à l’organisation</div>
        <p className="mt-3 max-w-md text-sm text-chalk/65">
          Le compte {session?.user.email} {role === 'staff' ? 'a accès à la console de match (table de marque), pas à l’espace organisation.' : 'n’a pas encore d’accès.'} La Direction peut changer son rôle dans « Accès ».
        </p>
        <div className="mt-6 flex gap-3">
          {role === 'staff' && (
            <Link to="/staff" className="btn btn-primary">
              Console de match
            </Link>
          )}
          <button onClick={() => supabase!.auth.signOut()} className="btn btn-ghost">
            Se déconnecter
          </button>
        </div>
      </Center>
    );
  if (live() && t && dbHealth() === 'schema-missing') return <SetupNeeded />;
  if (children) return <>{children}</>;
  const shown: Role = live() ? (!DIRECTION_OUVERTE && role === 'admin' ? 'stats' : (role as Role)) : essaiRole();
  return <Shell email={live() ? session?.user.email : 'Mode essai'} role={shown} />;
}

function SetupNeeded() {
  return (
    <Center>
      <div className="eyebrow mb-3">Base de données</div>
      <div className="font-display text-4xl md:text-5xl">La base est branchée, mais encore vide</div>
      <p className="mt-4 max-w-lg text-sm text-chalk/70">
        Le site est relié au projet Supabase de l’Édition II, mais ses tables n’existent pas encore. En attendant, le site public affiche l’archive de l’Édition I : rien n’est cassé.
      </p>
      <ol className="mt-6 max-w-lg space-y-2 text-left text-sm text-chalk/80">
        <li>
          1. Supabase → <b>SQL Editor</b> → coller et lancer <code className="text-amber">supabase/nouveau-projet/01_schema.sql</code>
        </li>
        <li>
          2. Puis <code className="text-amber">02_archive_edition1.sql</code> (l’historique de l’Édition I)
        </li>
        <li>
          3. Créer ton compte, puis lancer <code className="text-amber">03_premier_compte_direction.sql</code> avec ton email
        </li>
      </ol>
      <p className="mt-5 text-xs text-chalk/45">Le détail pas à pas est dans supabase/nouveau-projet/README.md.</p>
    </Center>
  );
}

function Shell({ email, role }: { email?: string; role: Role }) {
  const sections = role === 'admin' ? SECTIONS : STATS_SECTIONS;
  const { section = '' } = useParams();
  const { t: published, refresh } = useTournament();
  const [drafts, setDrafts] = useState<{ teams: Team[]; players: Player[] }>({ teams: [], players: [] });
  const [draftError, setDraftError] = useState(false);
  const editRosters = section === 'equipes' || section === 'joueurs';
  useEffect(() => {
    if (!live() || !supabase || !editRosters) return;
    let active = true;
    supabase.rpc('draft_rosters').then(({ data, error }) => {
      if (!active) return;
      setDraftError(!!error);
      if (!error && data) setDrafts({ teams: data.teams.map(mapTeam), players: data.players.map(mapPlayer) });
    });
    return () => { active = false; };
  }, [editRosters, published?.teams, published?.players]);
  const t = published && editRosters && supabase ? {
    ...published,
    teams: new Map([...drafts.teams.map((team) => [team.id, team] as const), ...published.teams]),
    players: new Map([...drafts.players.map((player) => [player.id, player] as const), ...published.players]),
  } : published;
  const [demoDirty, setDemoDirty] = useState(hasDemoChanges);
  useEffect(() => {
    const on = () => setDemoDirty(hasDemoChanges());
    window.addEventListener('hb-admin-change', on);
    return () => window.removeEventListener('hb-admin-change', on);
  }, []);
  const ed = edition(t, EVENT.currentEdition);
  const score = t ? readinessScore(readiness(t)) : 0;

  return (
    <div className="min-h-dvh bg-ink text-chalk lg:grid lg:grid-cols-[260px_1fr]">
      {/* barre latérale */}
      <aside className="sticky top-0 z-30 border-b border-white/10 bg-[#070a14]/95 backdrop-blur lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 px-5 py-4 lg:flex-col lg:items-start lg:py-6">
          <Link to="/" className="flex items-center gap-2.5">
            <img src="/brand/logo-badge.webp" alt="" className="h-9 w-9 rounded-full bg-white object-contain" />
            <div className="font-display text-xl leading-none">
              HOOPS <span className="text-crimson">BATTLE</span>
              <div className="font-cond text-[10px] font-bold tracking-[0.3em] text-amber">ORGANISATION</div>
            </div>
          </Link>
          {role === 'admin' && <div className="flex items-center gap-2 rounded-full bg-white/5 px-3 py-1.5 ring-1 ring-white/10 lg:mt-5 lg:w-full lg:rounded-2xl lg:px-4 lg:py-3">
            <div className="relative h-8 w-8 shrink-0 lg:h-11 lg:w-11">
              <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="4" />
                <circle cx="18" cy="18" r="15.5" fill="none" stroke={score >= 80 ? '#29d391' : '#f7a823'} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${(score / 100) * 97.4} 97.4`} />
              </svg>
              <span className="absolute inset-0 grid place-items-center font-cond text-[10px] font-extrabold lg:text-xs">{score}%</span>
            </div>
            <div className="hidden lg:block">
              <div className="font-display text-lg leading-none">{ed.label}</div>
              <div className="font-cond text-[11px] font-bold uppercase tracking-wider text-chalk/50">préparation</div>
            </div>
          </div>}
        </div>
        <nav className="no-scrollbar flex gap-1 overflow-x-auto px-3 pb-3 lg:shrink-0 lg:flex-col lg:overflow-visible lg:px-3">
          {sections.map((s) => (
            <NavLink
              key={s.id}
              to={`/admin${s.id ? `/${s.id}` : ''}`}
              end
              className={({ isActive }) => `group flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 transition ${isActive ? 'bg-white/[0.09] text-chalk ring-1 ring-white/10' : 'text-chalk/60 hover:bg-white/[0.04] hover:text-chalk'}`}
            >
              <s.icon size={18} className="shrink-0" />
              <span>
                <span className="block font-cond text-sm font-bold uppercase tracking-wider">{s.label}</span>
                <span className="hidden text-[11px] text-chalk/40 lg:block">{s.help}</span>
              </span>
            </NavLink>
          ))}
        </nav>
        <div className="flex flex-wrap gap-3 border-t border-white/5 px-4 py-3 text-sm lg:mt-auto lg:block lg:space-y-1 lg:px-6">
          {(role === 'admin'
            ? [
                ['/', 'Voir le site'],
                ['/staff', 'Console (saisie des stats)'],
                ['/overlay', 'Incrustation OBS'],
                ['/live?demo=1', 'Répétition du direct'],
                ['/labo', 'Labo et prototypes'],
                ['/labo/options', 'Version épurée (options)'],
              ]
            : [
                ['/', 'Voir le site'],
                ['/staff', 'Console (saisie des stats)'],
              ]
          ).map(([to, label]) => (
            <a key={to} href={to} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-chalk/50 hover:text-chalk">
              <ExternalLink size={13} /> {label}
            </a>
          ))}
          {email && (
            <button onClick={() => (live() ? supabase?.auth.signOut() : leaveEssai())} className="mt-3 flex items-center gap-2 text-chalk/40 hover:text-chalk">
              <LogOut size={13} /> {email}
              {ROLE_LABEL[role] && <span className="rounded-full bg-white/10 px-2 py-0.5 font-cond text-[10px] font-bold uppercase tracking-wider text-chalk/60">{ROLE_LABEL[role]}</span>}
            </button>
          )}
        </div>
      </aside>

      <main className="min-w-0 px-5 pb-24 pt-6 md:px-10 md:pt-10">
        {editRosters && draftError && <p role="status" className="mb-4 text-amber">Brouillons momentanément indisponibles. <button className="underline" onClick={refresh}>Réessayer</button></p>}
        {!supabase && (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber/10 px-4 py-3 ring-1 ring-amber/30">
            <div className="text-sm">
              <b className="font-cond uppercase tracking-wider text-amber">Mode démo</b>
              <span className="text-chalk/75"> · Tout ce que tu fais ici s’applique au site, mais <b>uniquement sur cet appareil</b>. Rien n’est publié. Pour passer en vrai : « Accès ».</span>
            </div>
            {demoDirty && (
              <button
                onClick={() => {
                  if (confirm('Effacer toutes les modifications de démo faites sur cet appareil ?')) resetDemo();
                }}
                className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 font-cond text-xs font-bold uppercase tracking-wider hover:bg-white/20"
              >
                <RotateCcw size={13} /> Tout effacer
              </button>
            )}
          </div>
        )}
        {essai() && DIRECTION_OUVERTE && (
          <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-cond text-xs font-bold uppercase tracking-widest text-chalk/50">Mode essai · voir comme</span>
            {(['admin', 'stats'] as const).map((r) => (
              <button
                key={r}
                onClick={() => {
                  setLocal('hb_essai_role', r);
                  location.href = '/admin';
                }}
                className={`rounded-full px-3 py-1 font-cond text-xs font-bold uppercase tracking-wider ring-1 ${role === r ? 'bg-amber text-ink ring-amber' : 'bg-white/[0.04] ring-white/10 hover:bg-white/[0.08]'}`}
              >
                {ROLE_LABEL[r]}
              </button>
            ))}
          </div>
        )}
        {t && <AlertesDirection t={t} />}
        {!t ? (
          <div className="text-chalk/50">Chargement des données…</div>
        ) : section === '' ? (
          role === 'admin' ? <Dashboard t={t} /> : <MatchDay t={t} />
        ) : section === 'jour' ? (
          <MatchDay t={t} />
        ) : section === 'edition' ? (
          <EditionAdmin t={t} />
        ) : section === 'equipes' ? (
          <TeamsAdmin t={t} />
        ) : section === 'joueurs' ? (
          <PlayersAdmin t={t} />
        ) : section === 'calendrier' ? (
          <ScheduleAdmin t={t} />
        ) : section === 'slam-dunk' ? (
          <SlamDunkAdmin t={t} />
        ) : section === 'regie' ? (
          <RegieAdmin t={t} />
        ) : section === 'feed' || section === 'photos' ? (
          <FeedAdmin t={t} />
        ) : section === 'staff' && role !== 'admin' ? (
          <div className="max-w-xl">
            <div className="eyebrow mb-2">Accès</div>
            <div className="font-display text-4xl">Réservé à la Direction</div>
            <p className="mt-3 text-sm text-chalk/65">Les comptes et les rôles se gèrent uniquement par la Direction. Tout le reste de cet espace t’est ouvert.</p>
          </div>
        ) : section === 'staff' ? (
          <StaffAdmin />
        ) : (
          <div>Section inconnue.</div>
        )}
      </main>
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-col items-center justify-center bg-ink px-6 text-center text-chalk">{children}</div>;
}

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Center>
      <form
        className="w-full max-w-sm rounded-3xl bg-white/[0.04] p-8 text-left ring-1 ring-white/10"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          const { error } = await supabase!.auth.signInWithPassword({ email, password });
          if (error) setErr(error.status === 400 ? 'Email ou mot de passe incorrect.' : 'Connexion indisponible. Réessaie dans un instant.');
          setBusy(false);
        }}
      >
        <div className="eyebrow">Espace organisation</div>
        <div className="mb-5 mt-1 font-display text-4xl">Connexion</div>
        <div className="space-y-3">
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Adresse email du compte organisation" placeholder="Email" className={inputCls} />
          <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Mot de passe" placeholder="Mot de passe" className={inputCls} />
        </div>
        {err && <p className="mt-3 text-sm text-crimson-hot">{err}</p>}
        <button disabled={busy} className="btn btn-primary mt-5 w-full">
          {busy ? 'Connexion…' : 'Entrer'}
        </button>
        <div className="mt-6 border-t border-white/10 pt-5">
          <button type="button" onClick={() => enterEssai('/admin')} className="btn btn-ghost w-full !py-2.5 text-sm">
            Essayer sans compte (mode essai)
          </button>
          <p className="mt-2 text-center text-[11px] leading-snug text-chalk/45">Tout s’ouvre sur cet appareil seulement, avec l’archive de l’Édition I. Rien n’est envoyé à la base.</p>
        </div>
        <Link to="/" className="mt-4 block text-center text-xs text-chalk/40 hover:text-chalk">
          Retour au site
        </Link>
      </form>
    </Center>
  );
}
