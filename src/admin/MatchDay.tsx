import { Link } from 'react-router';
import { Camera, ClipboardList, Flame, PencilLine, Radio, Tv } from 'lucide-react';
import { usePhotos } from '../lib/photos';
import type { Match, Tournament } from '../data/types';
import { EVENT } from '../config/event';
import { on } from '../config/features';
import { fmtDay, fmtTime } from '../lib/format';
import { TeamLogo } from '../components/ui';
import { Card, Head } from './ui';
import { ADMIN_PATH, CONSOLE_PATH } from '../config/acces';

/* ------------------------------------------------------------------
   « Saisie des stats » : la page d'accueil des statisticiens (et un onglet de la Direction).
   Tous les matchs de l'édition, jour par jour, avec un seul bouton : ouvrir la console.
   La console fait tout : dossards, cinq de départ, coup d'envoi, chaque action, corrections, fin du match.
------------------------------------------------------------------- */

export default function MatchDay({ t }: { t: Tournament }) {
  const mine = t.matches.filter((m) => m.editionId === EVENT.currentEdition).sort((a, b) => +new Date(a.start) - +new Date(b.start));
  const live = mine.filter((m) => m.status === 'live');
  const waiting = usePhotos({ status: 'pending', limit: 60 }).photos.length;
  // les matchs jour par jour
  const days: { key: string; label: string; matches: Match[] }[] = [];
  for (const m of mine) {
    const key = new Date(m.start).toDateString();
    let d = days.find((x) => x.key === key);
    if (!d) days.push((d = { key, label: fmtDay(m.start), matches: [] }));
    d.matches.push(m);
  }
  const today = new Date().toDateString();

  return (
    <div className="max-w-3xl">
      <Head eyebrow="Table de marque" title="Saisie des stats">
        Choisis le match et ouvre sa console : chaque action saisie met à jour le score, les fiches joueurs et les classements, en direct sur tous les téléphones.
      </Head>

      <div className="space-y-6">
        {waiting > 0 && on('photosPublic') && (
          <Link to={`${ADMIN_PATH}/feed`} className="flex items-center gap-3 rounded-2xl bg-amber/12 px-4 py-3 ring-1 ring-amber/40">
            <Camera size={18} className="text-amber" />
            <span className="flex-1 font-cond text-sm font-extrabold uppercase tracking-wider">{waiting} photo{waiting > 1 ? 's' : ''} du public à valider</span>
            <span className="font-cond text-xs font-bold uppercase text-amber">Voir →</span>
          </Link>
        )}
        {live.length > 0 && <Group title="En direct" matches={live} t={t} hot />}
        {days.map((d) => (
          <Group key={d.key} title={d.key === today ? `Aujourd’hui · ${d.label}` : d.label} matches={d.matches.filter((m) => m.status !== 'live')} t={t} />
        ))}
        {!mine.length && (
          <Card>
            <div className="font-display text-2xl">Aucun match programmé</div>
            <p className="mt-1 text-sm text-chalk/60">Les matchs apparaîtront ici dès qu’ils seront dans le calendrier.</p>
            <Link to={`${ADMIN_PATH}/calendrier`} className="btn btn-ghost mt-4 !py-2 text-sm">
              Ouvrir le calendrier
            </Link>
          </Card>
        )}

        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <Shortcut to={`${ADMIN_PATH}/slam-dunk`} icon={Flame} label="Slam dunk" sub="Piloter le concours" />
          <Shortcut href="/live" icon={Radio} label="Le live" sub="Ce que voit le public" />
        </div>
      </div>
    </div>
  );
}

function Group({ title, matches, t, hot = false }: { title: string; matches: Match[]; t: Tournament; hot?: boolean }) {
  if (!matches.length) return null;
  return (
    <section>
      <div className={`mb-2 font-cond text-xs font-extrabold uppercase tracking-[0.25em] ${hot ? 'text-flame-hot' : 'text-chalk/45'}`}>{title}</div>
      <div className="space-y-2.5">
        {matches.map((m) => {
          const a = m.teamA !== null ? t.teams.get(m.teamA) : undefined;
          const b = m.teamB !== null ? t.teams.get(m.teamB) : undefined;
          const ready = a && b;
          return (
            <Card key={m.id} className={`flex flex-wrap items-center gap-4 ${hot ? 'ring-1 ring-flame/50' : ''} ${m.status === 'finished' ? 'opacity-80' : ''}`}>
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <TeamLogo team={a} size={36} />
                <div className="min-w-0">
                  <div className="truncate font-cond text-lg font-extrabold uppercase">
                    {a?.name ?? 'À définir'} <span className="text-chalk/40">–</span> {b?.name ?? 'À définir'}
                  </div>
                  <div className="text-xs text-chalk/50">
                    {m.round ? `${m.round} · ` : ''}
                    {m.status === 'scheduled' ? fmtTime(m.start) : m.status === 'live' ? `En cours · ${m.scoreA} – ${m.scoreB}` : `Terminé · ${m.scoreA} – ${m.scoreB}`}
                  </div>
                </div>
                <TeamLogo team={b} size={36} />
              </div>
              {m.status === 'finished' ? (
                <a href={`${CONSOLE_PATH}?match=${m.id}`} className="btn btn-ghost !py-2 text-xs">
                  <PencilLine size={14} /> Corriger
                </a>
              ) : ready ? (
                <a href={`${CONSOLE_PATH}?match=${m.id}`} className={`btn ${hot ? 'btn-primary' : 'btn-amber'} !py-2.5 text-sm`}>
                  <ClipboardList size={16} /> {m.status === 'live' ? 'Reprendre la saisie' : 'Ouvrir la console'}
                </a>
              ) : (
                <span className="font-cond text-[11px] font-bold uppercase tracking-wider text-chalk/40">En attente des qualifiés</span>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}

function Shortcut({ to, href, icon: Icon, label, sub }: { to?: string; href?: string; icon: typeof Tv; label: string; sub: string }) {
  const body = (
    <>
      <Icon size={20} className="text-amber" />
      <div className="mt-2 font-cond text-sm font-extrabold uppercase tracking-wider">{label}</div>
      <div className="hidden text-xs text-chalk/50 sm:block">{sub}</div>
    </>
  );
  const cls = 'block rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10 transition hover:bg-white/[0.07]';
  return to ? (
    <Link to={to} className={cls}>
      {body}
    </Link>
  ) : (
    <a href={href} target="_blank" rel="noreferrer" className={cls}>
      {body}
    </a>
  );
}
