import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { motion, useInView } from 'motion/react';
import { Check, Flame, Link2, Megaphone, Trophy, Tv, Users } from 'lucide-react';
import { useTournament } from '../data/store';
import type { Team, Tournament } from '../data/types';
import { EVENT } from '../config/event';
import { edition, editionTeamIds } from '../lib/edition';
import { finalOf, winnerOf } from '../lib/stats';
import { getLocal, setLocal } from '../lib/device';
import { copyLink } from '../lib/share';
import { publicUrl } from '../lib/live';
import { TeamLogo, Reveal } from '../components/ui';
import { QrCode } from '../components/Broadcast';
import { TribuneDuel, useSimDuel } from '../components/TribuneDuel';

/* ------------------------------------------------------------------
   /tribunes — « La Battle des Tribunes » (PROTOTYPE · Édition III)
   Le tournoi se joue aussi dans les gradins : chaque fan choisit sa tribune,
   ses actions sur le site lui rapportent des points, l'écran géant montre le duel.
   Ici : ce qui est réel (ton choix, tes votes, tes pronostics) est calculé pour de vrai ;
   ce qui ne peut pas encore l'être (le classement, le duel) est marqué « Simulation ».
------------------------------------------------------------------- */

const KEY = 'hb_tribune';
type Choice = { teamId: number; at: string; changed: boolean };

export const BAREME = [
  { icon: '🔥', label: 'Réaction envoyée pendant un match de ton équipe', pts: '1 pt', note: 'max 60 par match' },
  { icon: '🗳️', label: 'Vote pour l’homme du match', pts: '5 pts', note: '1 par match' },
  { icon: '🎯', label: 'Pronostic juste', pts: '20 pts', note: 'avant le coup d’envoi' },
  { icon: '📍', label: 'Présent au terrain (QR de l’écran géant scanné sur place)', pts: '30 pts', note: '1 par jour de match' },
  { icon: '📲', label: 'Carte de joueur ou film de match partagé', pts: '10 pts', note: 'max 3 par jour' },
];

/** Ce que cet appareil a déjà fait, réellement (votes et pronostics stockés localement). */
function myActivity(t: Tournament) {
  let votes = 0;
  let good = 0;
  let pending = 0;
  let keys: string[] = [];
  try { keys = Object.keys(localStorage); } catch { /* L’historique local est facultatif. */ }
  for (const k of keys) {
    if (k.startsWith('hb_vote_') && getLocal<number | null>(k, null) !== null) votes++;
    const pm = k.match(/^hb_pred_(\d+)$/);
    if (pm) {
      const m = t.matches.find((x) => x.id === Number(pm[1]));
      const pick = getLocal<number | null>(k, null);
      if (!m || pick === null) continue;
      if (m.status !== 'finished') pending++;
      else if (winnerOf(m) === pick) good++;
    }
  }
  return { votes, good, pending, points: votes * 5 + good * 20 };
}

/** Points simulés, stables d'un affichage à l'autre (dérivés de l'identifiant). */
const simPoints = (id: number) => 2400 + ((id * 7919) % 9000);

export default function Tribunes() {
  const { t } = useTournament();
  const tt = t!;
  const [params] = useSearchParams();
  const ED = EVENT.currentEdition;
  const announced = editionTeamIds(tt, ED);
  const preview = announced.length < 2;
  const prevIds = [...new Set(tt.matches.filter((m) => m.editionId === ED - 1).flatMap((m) => [m.teamA, m.teamB]))].filter((x): x is number => x !== null && tt.teams.has(x));
  const pool = (preview ? prevIds : announced).map((id) => tt.teams.get(id)!).filter(Boolean);
  const invite = Number(params.get('rejoindre')) || null;
  const inviteTeam = invite ? tt.teams.get(invite) : null;

  // le duel d'exemple : la dernière finale (vraies équipes, chiffres simulés)
  const f = finalOf(tt, ED - 1);
  const duelA = (f && tt.teams.get(f.teamA ?? -1)) || pool[0];
  const duelB = (f && tt.teams.get(f.teamB ?? -1)) || pool[1];

  const [choice, setChoice] = useState<Choice | null>(() => getLocal<Choice | null>(KEY, null));
  const mine = choice ? tt.teams.get(choice.teamId) ?? null : null;
  const act = useMemo(() => myActivity(tt), [tt]);
  const pick = (team: Team) => {
    if (choice?.teamId === team.id) return;
    if (choice && choice.changed && !confirm('Tu as déjà changé de tribune une fois. Le règlement de l’Édition III ne permettra qu’un seul changement. Continuer quand même (prototype) ?')) return;
    const c: Choice = { teamId: team.id, at: new Date().toISOString(), changed: !!choice };
    setLocal(KEY, c);
    setChoice(c);
  };

  return (
    <div className="overflow-x-clip pb-10">
      <Hero a={duelA} b={duelB} />

      {/* principe */}
      <section className="mx-auto max-w-7xl px-4 py-16 md:px-8 md:py-24">
        <Reveal>
          <div className="eyebrow">Le principe</div>
          <h2 className="mt-2 font-display text-5xl md:text-7xl">
            Quatre temps, <span className="text-flame">une seule tribune</span>
          </h2>
        </Reveal>
        <div className="mt-10 grid gap-4 md:grid-cols-4">
          {[
            { icon: Users, t: 'Choisis ta tribune', d: 'Une seule par téléphone. Tu peux changer une fois, pas plus : on ne retourne pas sa veste en pleine finale.' },
            { icon: Flame, t: 'Fais du bruit', d: 'Chaque 🔥 envoyé pendant un match de ton équipe, chaque vote, chaque pronostic juste rapporte des points à ta tribune.' },
            { icon: Tv, t: 'Le duel à l’écran', d: 'Quand ton équipe joue, l’écran géant montre ta tribune contre celle d’en face. Le terrain voit qui pousse le plus fort.' },
            { icon: Trophy, t: 'Meilleur public', d: 'À la finale, la tribune n°1 est sacrée Meilleur public de l’Édition III, en grand sur l’écran géant.' },
          ].map((x, i) => (
            <Reveal key={x.t} delay={i * 0.08}>
              <div className="panel h-full p-6">
                <div className="flex items-center gap-3">
                  <span className="font-display text-4xl text-flame">{i + 1}</span>
                  <x.icon className="text-amber" size={22} />
                </div>
                <div className="mt-4 font-display text-3xl">{x.t}</div>
                <p className="mt-2 text-sm text-chalk/65">{x.d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* choisir */}
      <section id="choisir" className="mx-auto max-w-7xl scroll-mt-24 px-4 md:px-8">
        <Reveal>
          <div className="eyebrow">{preview ? `Aperçu avec les équipes de l’${edition(tt, ED - 1).label}` : `${edition(tt, ED).label}`}</div>
          <h2 className="mt-2 font-display text-5xl md:text-7xl">Choisis ta tribune</h2>
          {preview && <p className="mt-3 max-w-2xl text-chalk/60">Les tribunes de l’{edition(tt, ED).label} ouvriront avec l’annonce des équipes. En attendant, essaie avec celles de l’{edition(tt, ED - 1).label} : ton choix reste sur ce téléphone.</p>}
        </Reveal>
        {inviteTeam && !mine && (
          <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl p-4 ring-1 ring-white/15" style={{ background: `linear-gradient(90deg, ${inviteTeam.color}55, transparent)` }}>
            <TeamLogo team={inviteTeam} size={40} />
            <div className="flex-1 font-cond text-lg font-bold uppercase">Un ami t’invite dans la tribune {inviteTeam.name}</div>
            <button onClick={() => pick(inviteTeam)} className="btn btn-primary !py-2 text-sm">
              Rejoindre
            </button>
          </div>
        )}
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
            {pool.map((team) => {
              const on = mine?.id === team.id;
              return (
                <button key={team.id} onClick={() => pick(team)} className={`group relative flex items-center gap-3 overflow-hidden rounded-2xl p-3 text-left ring-1 transition ${on ? 'ring-2 ring-amber' : 'ring-white/10 hover:ring-white/25'}`} style={{ background: on ? `linear-gradient(120deg, ${team.color}66, rgba(255,255,255,0.03))` : 'rgba(255,255,255,0.035)' }}>
                  <TeamLogo team={team} size={40} />
                  <span className="min-w-0 flex-1 font-cond text-sm font-extrabold uppercase leading-tight">{team.name}</span>
                  {on && <Check size={18} className="shrink-0 text-amber" />}
                </button>
              );
            })}
          </div>
          <SupporterCard team={mine} choice={choice} act={act} />
        </div>
      </section>

      {/* le duel sur l'écran géant */}
      <section className="mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-28">
        <Reveal>
          <div className="eyebrow">Sur l’écran géant</div>
          <h2 className="mt-2 font-display text-5xl md:text-7xl">
            Le terrain voit <span className="text-flame">qui pousse</span>
          </h2>
          <p className="mt-3 max-w-2xl text-chalk/60">Pendant le match, la régie peut afficher le duel des deux tribunes. Les couleurs se repoussent en direct, les foules sautent quand leur camp envoie du feu.</p>
        </Reveal>
        {duelA && duelB && <BigScreenDuel a={duelA} b={duelB} label={f ? `finalistes de l’${edition(tt, ED - 1).label}` : 'équipes de l’édition'} />}
      </section>

      {/* classement */}
      <section className="mx-auto max-w-7xl px-4 md:px-8">
        <Reveal>
          <div className="eyebrow">Le classement</div>
          <h2 className="mt-2 font-display text-5xl md:text-7xl">La course au Meilleur public</h2>
        </Reveal>
        <Leaderboard teams={pool.slice(0, 8)} mine={mine?.id ?? null} />
      </section>

      {/* barème */}
      <section className="mx-auto max-w-7xl px-4 py-20 md:px-8">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <Reveal>
            <div className="panel p-6 md:p-8">
              <div className="eyebrow">Le barème (proposition)</div>
              <ul className="mt-4 divide-y divide-white/5">
                {BAREME.map((x) => (
                  <li key={x.label} className="flex items-center gap-4 py-3">
                    <span className="text-2xl">{x.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm text-chalk/85">{x.label}</div>
                      <div className="text-xs text-chalk/40">{x.note}</div>
                    </div>
                    <span className="font-display text-2xl text-amber">{x.pts}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="panel h-full p-6 md:p-8">
              <div className="eyebrow">Pour que ce soit juste</div>
              <ul className="mt-4 space-y-3 text-sm text-chalk/70">
                <li>· Un téléphone = une tribune. Les points sont comptés par la base, jamais par le téléphone : impossible de tricher en bricolant la page.</li>
                <li>· Plafonds par match : une tribune de 30 personnes motivées peut battre une tribune de 200 qui dort.</li>
                <li>· Le bonus « présent au terrain » se gagne en scannant le QR de l’écran géant : il récompense ceux qui viennent.</li>
                <li>· Le classement est public, en direct, et figé au coup de sifflet final de la finale.</li>
              </ul>
              <div className="mt-6 rounded-2xl bg-white/[0.04] p-4 text-xs text-chalk/50 ring-1 ring-white/10">
                Prototype : ton choix de tribune, tes votes et tes pronostics sont réels et restent sur ce téléphone. Le duel et le classement sont simulés tant que la base de l’Édition III n’est pas branchée.
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  );
}

/* ---------------- hero ---------------- */
function Hero({ a, b }: { a?: Team; b?: Team }) {
  const sim = useSimDuel(3);
  return (
    <section className="@container relative flex min-h-[88svh] items-end overflow-hidden pb-14 pt-28 md:items-center md:pb-0">
      {a && b && (
        <div className="absolute inset-0 opacity-90" style={{ fontSize: '1cqw' }}>
          <TribuneDuel a={a} b={b} share={sim.share} bare />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-ink/30" />
      <div className="relative mx-auto w-full max-w-7xl px-4 md:px-8">
        <motion.div className="eyebrow" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}>
          Nouveau · {EVENT.editions[EVENT.currentEdition].label} · Prototype
        </motion.div>
        <motion.h1 className="mt-3 font-display text-[clamp(3.6rem,13vw,11rem)] leading-[0.84]" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}>
          La battle
          <br />
          des <span className="text-amber">tribunes</span>
        </motion.h1>
        <motion.p className="mt-5 max-w-xl text-lg text-chalk/80 md:text-xl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
          Le tournoi se joue aussi dans les gradins. Choisis ta tribune, fais-la gagner depuis ton téléphone. À la finale, une seule repart avec le titre de <b className="text-chalk">Meilleur public</b>.
        </motion.p>
        <motion.div className="mt-8 flex flex-wrap gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.55 }}>
          <a href="#choisir" className="btn btn-primary">
            <Megaphone size={17} /> Choisir ma tribune
          </a>
          <span className="inline-flex items-center rounded-full bg-black/40 px-4 py-2 font-cond text-xs font-bold uppercase tracking-[0.2em] text-chalk/70 ring-1 ring-white/15 backdrop-blur">Fond animé : simulation</span>
        </motion.div>
      </div>
    </section>
  );
}

/* ---------------- carte de supporter (réelle, sur cet appareil) ---------------- */
function SupporterCard({ team, choice, act }: { team: Team | null; choice: Choice | null; act: ReturnType<typeof myActivity> }) {
  const [copied, setCopied] = useState(false);
  if (!team || !choice)
    return (
      <div className="grid min-h-[300px] place-items-center rounded-3xl border border-dashed border-white/15 p-8 text-center text-sm text-chalk/50">
        Choisis une équipe : ta carte de supporter apparaît ici.
      </div>
    );
  const link = publicUrl(`/tribunes?rejoindre=${team.id}`);
  return (
    <motion.div key={team.id} initial={{ rotateY: -25, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ type: 'spring', damping: 16, stiffness: 120 }} style={{ perspective: 900 }}>
      <div className="relative overflow-hidden rounded-3xl p-6 shadow-[0_30px_80px_-30px_black] ring-1 ring-white/15" style={{ background: `linear-gradient(150deg, ${team.color}, #0a0f1f 75%)` }}>
        <TeamLogo team={team} size={220} className="absolute -right-16 -top-12 opacity-20 blur-[1px]" />
        <div className="relative">
          <div className="font-cond text-xs font-extrabold uppercase tracking-[0.35em] text-white/80">Carte de supporter · {EVENT.editions[EVENT.currentEdition].label}</div>
          <div className="mt-6 font-cond text-sm font-bold uppercase tracking-[0.3em] text-white/70">Tribune</div>
          <div className="font-display text-5xl leading-[0.9]">{team.name}</div>
          <div className="mt-1 text-xs text-white/60">Depuis le {new Date(choice.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
          <div className="mt-6 grid grid-cols-3 gap-2 text-center">
            {[
              [act.votes, 'votes'],
              [act.good, 'pronos justes'],
              [act.points, 'points'],
            ].map(([v, l]) => (
              <div key={l} className="rounded-xl bg-black/25 py-2.5">
                <div className="stat-num text-3xl">{v}</div>
                <div className="font-cond text-[10px] font-bold uppercase tracking-wider text-white/60">{l}</div>
              </div>
            ))}
          </div>
          <div className="mt-5 flex items-center gap-4">
            <QrCode value={link} size={84} className="!rounded-xl !p-1.5" />
            <div className="min-w-0 flex-1">
              <div className="font-cond text-sm font-extrabold uppercase">Recrute ta tribune</div>
              <div className="text-xs text-white/65">Chaque ami qui scanne rejoint {team.name}.</div>
              <button
                onClick={async () => {
                  await copyLink(link);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 font-cond text-xs font-bold uppercase tracking-wider hover:bg-white/25"
              >
                {copied ? <Check size={13} /> : <Link2 size={13} />} {copied ? 'Lien copié' : 'Copier le lien'}
              </button>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-3 text-xs text-chalk/45">
        Points calculés avec tes vrais votes et pronostics faits sur ce téléphone{act.pending ? ` (${act.pending} pronostic${act.pending > 1 ? 's' : ''} en attente de résultat)` : ''}. Les 🔥 compteront à partir de l’Édition III.
      </p>
    </motion.div>
  );
}

/* ---------------- aperçu écran géant (simulation) ---------------- */
function BigScreenDuel({ a, b, label }: { a: Team; b: Team; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: '-10% 0px' });
  const sim = useSimDuel(7, inView);
  return (
    <div ref={ref} className="mt-10">
      <div className="@container relative aspect-video overflow-hidden rounded-3xl ring-1 ring-white/10">
        <div className="absolute inset-0" style={{ fontSize: '1cqw' }}>
          <TribuneDuel a={a} b={b} share={sim.share} fireA={sim.fireA} fireB={sim.fireB} sim />
        </div>
      </div>
      <p className="mt-3 text-sm text-chalk/45">
        Exemple avec les {label} : équipes réelles, chiffres simulés. En vrai, chaque 🔥 vient d’un téléphone dans les gradins.
      </p>
    </div>
  );
}

/* ---------------- classement (simulation) ---------------- */
function Leaderboard({ teams, mine }: { teams: Team[]; mine: number | null }) {
  const rows = [...teams].map((t) => ({ t, p: simPoints(t.id) })).sort((x, y) => y.p - x.p);
  const max = rows[0]?.p || 1;
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: '-10% 0px' });
  const [go, setGo] = useState(false);
  useEffect(() => {
    if (inView) setGo(true);
  }, [inView]);
  return (
    <div ref={ref} className="relative mt-8 overflow-hidden rounded-3xl bg-white/[0.03] p-4 ring-1 ring-white/10 md:p-6">
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <span className="-rotate-12 select-none font-display text-[18vw] leading-none text-white/[0.035] md:text-[10rem]">SIMULATION</span>
      </div>
      <div className="relative mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-amber/15 px-3 py-1 font-cond text-xs font-extrabold uppercase tracking-[0.2em] text-amber ring-1 ring-amber/40">Chiffres simulés · aperçu de l’interface</span>
        <span className="text-xs text-chalk/40">Le vrai classement démarre avec l’Édition III.</span>
      </div>
      <ol className="relative space-y-2">
        {rows.map((r, i) => (
          <li key={r.t.id} className={`relative flex items-center gap-3 overflow-hidden rounded-2xl px-3 py-2.5 ${mine === r.t.id ? 'ring-2 ring-amber' : ''}`}>
            <motion.div className="absolute inset-y-0 left-0 rounded-2xl" style={{ background: `linear-gradient(90deg, ${r.t.color}aa, ${r.t.color}22)` }} initial={{ width: 0 }} animate={{ width: go ? `${(r.p / max) * 100}%` : 0 }} transition={{ delay: 0.1 + i * 0.08, duration: 1.1, ease: [0.16, 1, 0.3, 1] }} />
            <span className={`relative w-7 text-center font-display text-2xl ${i === 0 ? 'text-amber' : 'text-chalk/60'}`}>{i + 1}</span>
            <TeamLogo team={r.t} size={34} className="relative" />
            <span className="relative min-w-0 flex-1 truncate font-cond text-base font-extrabold uppercase">
              {r.t.name}
              {mine === r.t.id && <span className="ml-2 text-xs text-amber">· ta tribune</span>}
            </span>
            {i === 0 && <Trophy size={18} className="relative text-amber" />}
            <span className="stat-num relative text-xl">{r.p.toLocaleString('fr-FR')}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
