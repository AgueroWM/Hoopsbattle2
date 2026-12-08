import { Link } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight, ExternalLink, MonitorPlay, Smartphone, Tv, Clipboard } from 'lucide-react';
import type { Tournament } from '../data/types';
import { EVENT } from '../config/event';
import { edition, editionTeamIds } from '../lib/edition';
import { readiness, readinessScore } from './readiness';
import { Card, Head, Help, Status } from './ui';
import { ADMIN_PATH } from '../config/acces';

export default function Dashboard({ t }: { t: Tournament }) {
  const checks = readiness(t);
  const score = readinessScore(checks);
  const ed = edition(t, EVENT.currentEdition);
  const teams = editionTeamIds(t, EVENT.currentEdition);
  const next = checks.find((c) => c.state !== 'ok');

  // ce que le public voit en ce moment (calculé comme sur l'accueil)
  const publicStatus = ed.kickoff && +new Date(ed.kickoff) > Date.now() ? `un compte à rebours jusqu’au ${new Date(ed.kickoff).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : ed.datesKnown ? `« ${ed.label} · ${ed.dates} »` : '« Édition III · Dates bientôt annoncées »';

  return (
    <div className="max-w-6xl">
      <Head eyebrow={`${ed.label} · préparation`} title="Prêt pour le coup d’envoi ?">
        Chaque ligne est calculée à partir des vraies données du site : rien ne se coche à la main. Quand tout est vert, le tournoi peut commencer.
      </Head>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          {/* jauge */}
          <Card className="flex flex-wrap items-center gap-6">
            <div className="relative h-32 w-32 shrink-0">
              <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
                <motion.circle cx="18" cy="18" r="15.5" fill="none" stroke={score >= 80 ? '#29d391' : '#f7a823'} strokeWidth="3" strokeLinecap="round" initial={{ strokeDasharray: '0 97.4' }} animate={{ strokeDasharray: `${(score / 100) * 97.4} 97.4` }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }} />
              </svg>
              <div className="absolute inset-0 grid place-items-center text-center">
                <div>
                  <div className="font-display text-4xl leading-none">{score}%</div>
                  <div className="font-cond text-[10px] font-bold uppercase tracking-[0.2em] text-chalk/50">prêt</div>
                </div>
              </div>
            </div>
            <div className="min-w-[220px] flex-1">
              <div className="font-cond text-xs font-bold uppercase tracking-[0.2em] text-chalk/45">Prochaine étape</div>
              {next ? (
                <>
                  <div className="mt-1 font-display text-3xl">{next.title}</div>
                  <p className="mt-1 text-sm text-chalk/60">{next.detail}</p>
                  <Link to={`${ADMIN_PATH}/${next.section}`} className="btn btn-amber mt-4 !py-2.5 text-sm">
                    S’en occuper <ArrowRight size={16} />
                  </Link>
                </>
              ) : (
                <div className="mt-1 font-display text-3xl text-win">Tout est prêt. Bon tournoi !</div>
              )}
            </div>
          </Card>

          {/* liste */}
          <Card className="!p-0">
            <ul className="divide-y divide-white/5">
              {checks.map((c) => (
                <li key={c.id}>
                  <Link to={`${ADMIN_PATH}/${c.section}`} className="flex items-center gap-4 px-5 py-4 transition hover:bg-white/[0.03] md:px-6">
                    <div className="relative h-2 w-12 shrink-0 overflow-hidden rounded-full bg-white/10">
                      <div className={`absolute inset-y-0 left-0 rounded-full ${c.state === 'ok' ? 'bg-win' : 'bg-amber'}`} style={{ width: `${Math.round(c.progress * 100)}%` }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-cond text-base font-bold uppercase tracking-wide">{c.title}</span>
                        <Status state={c.state} />
                      </div>
                      <div className="truncate text-sm text-chalk/55">{c.detail}</div>
                    </div>
                    <div className="hidden shrink-0 text-right sm:block">
                      <div className="font-cond text-[11px] font-bold uppercase tracking-wider text-chalk/35">Qui</div>
                      <div className="font-cond text-sm font-bold text-chalk/70">{c.who}</div>
                    </div>
                    <ArrowRight size={16} className="shrink-0 text-chalk/30" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <div className="eyebrow">En ce moment, le public voit</div>
            <ul className="mt-3 space-y-2.5 text-sm text-chalk/75">
              <li>
                <b className="text-chalk">Accueil :</b> {publicStatus}
              </li>
              <li>
                <b className="text-chalk">Équipes :</b> {teams.length ? `${teams.length} équipe${teams.length > 1 ? 's' : ''} annoncée${teams.length > 1 ? 's' : ''}` : '« Le casting de l’Édition III arrive »'}
              </li>
              <li>
                <b className="text-chalk">Matchs :</b> {t.matches.some((m) => m.editionId === EVENT.currentEdition) ? 'le calendrier de l’Édition III' : '« Calendrier bientôt dévoilé »'}
              </li>
            </ul>
            <a href="/" target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 font-cond text-sm font-bold uppercase tracking-wider text-amber">
              Ouvrir le site <ExternalLink size={14} />
            </a>
          </Card>

          <Card>
            <div className="eyebrow">Le jour du match</div>
            <div className="mt-3 grid gap-2">
              {[
                { href: `${ADMIN_PATH}/jour`, icon: Clipboard, label: 'Saisie des stats', sub: 'console de match, dossards, au bord du terrain' },
                { href: '/ecran', icon: Tv, label: 'Écran géant', sub: 'ordinateur branché sur la TV' },
                { href: '/overlay', icon: MonitorPlay, label: 'Incrustation vidéo', sub: 'source navigateur dans OBS' },
                { href: '/live', icon: Smartphone, label: 'Live Center', sub: 'ce que voient les téléphones' },
              ].map((l) => (
                <a key={l.href} href={l.href} target={l.href.startsWith(ADMIN_PATH) ? undefined : "_blank"} rel="noreferrer" className="flex items-center gap-3 rounded-xl bg-white/[0.04] px-3 py-2.5 ring-1 ring-white/5 transition hover:bg-white/[0.08]">
                  <l.icon size={18} className="text-amber" />
                  <div className="min-w-0 flex-1">
                    <div className="font-cond text-sm font-bold uppercase tracking-wider">{l.label}</div>
                    <div className="text-xs text-chalk/45">{l.sub}</div>
                  </div>
                  <ExternalLink size={13} className="text-chalk/30" />
                </a>
              ))}
            </div>
            <p className="mt-3 text-xs text-chalk/45">La check-list complète du jour J est dans le fichier JOUR-J.md du projet.</p>
          </Card>

          <Help title="Comment lire cette page">
            <p>Le pourcentage pondère chaque étape : les équipes et les dates comptent plus que la diffusion.</p>
            <p>« Qui » indique la personne la mieux placée. Les capitaines peuvent t’envoyer logos et photos : tu les ajoutes en deux clics dans Équipes et Joueurs.</p>
          </Help>
        </div>
      </div>
    </div>
  );
}
