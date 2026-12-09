import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Crown, FlaskConical, Play, WifiOff } from 'lucide-react';
import { useTournament } from '../data/store';
import { DUNK_FORMAT, createDemoShow, demoDunkers, dunkEngine, dunkTotal, fmtNote, formatJury, formatMax, formatOf, leaderOf, parentDemoShow, ranking, roundLabel, roundsOf, secondsLeft, useDunk, type DemoShow, type DunkEngine, type DunkFormat, type DunkPassage } from '../lib/dunk';
import { useRegie } from '../lib/regie';
import { vibrate } from '../lib/perf';
import { CountdownRing, DunkerFace, RevealBoard, SlamName, VotePad, dunkerOf, useDunkVote } from '../components/Dunk';
import Stream, { TEST_STREAM, YouTubeMark } from '../components/Stream';
import { EVENT } from '../config/event';

/* ------------------------------------------------------------------
   /slam-dunk — le concours vu du téléphone. Le public est le 5e juge.
   /slam-dunk?demo : un concours fictif qui se joue tout seul (dunkeurs et foule simulés)
------------------------------------------------------------------- */

export default function SlamDunk() {
  const [q] = useSearchParams();
  const demo = q.has('demo');
  // dans la démo complète, le téléphone (iframe) emprunte le concours de la page parente
  const lent = useMemo(() => (demo ? parentDemoShow() : null), [demo]);
  const own = useMemo(() => (demo && !lent ? createDemoShow() : null), [demo, lent]);
  const show = lent ?? own;
  const { t } = useTournament();
  const dunkers = demoDunkers(t, EVENT.currentEdition);
  const cast = dunkers.join(',');
  // démo sur ce téléphone seul : avec de vrais visages dès que les joueurs sont chargés
  useEffect(() => {
    if (!own) return;
    void own.engine.effacer();
    return own.start(15, cast ? cast.split(',').map(Number) : []);
  }, [own, cast]);
  const engine = useMemo(() => show?.engine ?? dunkEngine(), [show]);
  return <DunkPhoneView engine={engine} demo={demo} show={show} />;
}

/** Le sacre du champion (décidé par la régie, ou par la démo) et le format du concours. */
function useChampion(show: DemoShow | null): [boolean, DunkFormat] {
  const regie = useRegie();
  const [demoOn, setDemoOn] = useState(() => show?.champion ?? false);
  useEffect(() => {
    if (!show) return;
    setDemoOn(show.champion);
    return show.listen(() => setDemoOn(show.champion));
  }, [show]);
  return show ? [demoOn, DUNK_FORMAT] : [regie.mode === 'dunk' && !!regie.champion, formatOf(regie.dunk)];
}

/** Ce que voit un spectateur sur son téléphone. */
function DunkPhoneView({ engine, demo, show }: { engine: DunkEngine; demo: boolean; show: DemoShow | null }) {
  const d = useDunk(engine);
  const { t } = useTournament();
  // la démo garde le format par défaut (4 juges + le public)
  const [championOn, f0] = useChampion(show);
  const f = demo ? DUNK_FORMAT : f0;
  const champion = championOn && !d.running ? leaderOf(d.passages) : null;
  // dès que le concours a commencé, le passage doit tenir sur un écran de téléphone : en-tête réduit
  const compact = !!d.current;

  return (
    <div className="relative mx-auto max-w-xl px-4 pb-28 pt-24 md:pt-32">
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[38rem] bg-[radial-gradient(ellipse_at_50%_0%,rgba(238,79,20,0.28),transparent_65%)]" />
      {compact ? (
        <h1 className="font-display text-3xl leading-none">
          SLAM DUNK <span className="text-flame">CONTEST</span>
        </h1>
      ) : (
        <>
          <div className="eyebrow">Hoops Battle · Édition III</div>
          <h1 className="mt-1 font-display text-[3.4rem] leading-[0.88] md:text-7xl">
            SLAM DUNK
            <br />
            <span className="text-flame">CONTEST</span>
          </h1>
          <p className="mt-3 font-cond text-lg font-bold uppercase tracking-wider text-chalk/75">{f.public ? `${formatJury(f)}. Ta note compte comme celle d’un juge.` : `${formatJury(f)} notent chaque dunk, en direct.`}</p>
        </>
      )}

      {engine.kind !== 'live' && compact && (
        <div className="mt-2 font-cond text-xs font-bold uppercase tracking-widest text-amber">{demo ? 'Démonstration · tout est simulé' : 'Mode essai · cet appareil seulement'}</div>
      )}
      {engine.kind !== 'live' && !compact && (
        <div className="mt-5 flex items-start gap-3 rounded-2xl bg-amber/12 p-4 text-sm text-amber ring-1 ring-amber/35">
          <FlaskConical size={18} className="mt-0.5 shrink-0" />
          <div>
            {demo ? (
              <>
                <b>Démonstration.</b> Dunkeurs, notes des juges et votes de la foule sont simulés. Ton vote compte dans la simulation : essaie.
              </>
            ) : (
              <>
                <b>Mode essai.</b> Ce concours n’existe que sur cet appareil. Pilote-le depuis l’espace organisation (Régie écran), dans un autre onglet.
              </>
            )}
          </div>
        </div>
      )}
      {d.offline && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs text-chalk/60 ring-1 ring-white/10">
          <WifiOff size={14} /> Connexion instable : on réessaie tout seul.
        </div>
      )}

      <LiveStrip demo={demo} />

      <div className={compact ? 'mt-3' : 'mt-6'}>
        {d.state === 'loading' && <div className="panel grid h-72 place-items-center text-sm text-chalk/50">Connexion au concours…</div>}
        {d.state === 'setup' && <NotYet f={f} />}
        {d.state === 'offline' && (
          <div className="panel p-6 text-center">
            <div className="font-display text-3xl">Pas de réseau</div>
            <p className="mt-2 text-sm text-chalk/60">Le concours n’a pas pu se charger.</p>
            <button onClick={() => void d.refresh()} className="btn btn-primary mt-5">
              Réessayer
            </button>
          </div>
        )}
        {d.state === 'ready' && (champion ? <ChampionCard c={champion} /> : d.current ? <Stage key={d.current.id} p={d.current} d={d} f={f} /> : <NotYet started={false} f={f} />)}
      </div>

      {d.state === 'ready' && <Standings passages={d.passages} t={t} />}
      {d.state === 'ready' && d.current && <HowItWorks compact f={f} />}
    </div>
  );
}

type Dunk = ReturnType<typeof useDunk>;

/** Le direct YouTube du concours, replié pour ne pas gêner le vote (et ne rien charger sans le demander). */
function LiveStrip({ demo }: { demo: boolean }) {
  const regie = useRegie();
  const { t } = useTournament();
  const [open, setOpen] = useState(false);
  const match = t?.matches.find((m) => m.status === 'live' && m.editionId === EVENT.currentEdition);
  const source = demo ? TEST_STREAM : regie.stream || match?.stream || null;
  if (!demo && !source && !EVENT.youtube.channelId) return null;
  return open ? (
    <div className="mt-4">
      <Stream source={source} live demo={demo} compact />
      <button onClick={() => setOpen(false)} className="mt-2 font-cond text-xs font-bold uppercase tracking-widest text-chalk/55">Replier le direct</button>
    </div>
  ) : (
    <button onClick={() => setOpen(true)} className="mt-4 flex w-full items-center gap-3 rounded-2xl bg-[#ff0033]/12 px-4 py-3 text-left ring-1 ring-[#ff0033]/35">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#ff0033] text-white"><YouTubeMark className="h-4 w-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-cond text-sm font-extrabold uppercase tracking-wider">Regarder le direct</span>
        <span className="block text-xs text-chalk/60">{demo ? 'Démo : un flux de test YouTube' : 'Le concours en vidéo, au-dessus du vote'}</span>
      </span>
      <span className="font-cond text-xs font-bold uppercase text-chalk/60">Ouvrir</span>
    </button>
  );
}

/** Le passage en cours (ou le dernier résultat), étape par étape. */
function Stage({ p, d, f }: { p: DunkPassage; d: Dunk; f: DunkFormat }) {
  const { t } = useTournament();
  const who = dunkerOf(t, p);
  const now = d.now();
  const left = secondsLeft(p, now);
  // révélé depuis plus de 20 s (page ouverte après coup) : pas d'animation
  const [instant] = useState(() => p.status === 'revele' && (!p.revealedAt || now - p.revealedAt > 20000));
  const voteOpen = p.status === 'vote' && left > 0;
  const { mine, sending, err, vote } = useDunkVote(d.engine, p, voteOpen);
  const box = useRef<HTMLElement>(null);
  const asking = voteOpen && mine === null;
  useEffect(() => {
    // on fait défiler cette page seulement (scrollIntoView ferait aussi défiler la page parente de la démo complète)
    if (asking && box.current) window.scrollTo({ top: box.current.getBoundingClientRect().top + window.scrollY - 80, behavior: 'smooth' });
  }, [asking]);

  return (
    <section ref={box} className="panel relative scroll-mt-20 overflow-hidden p-5 text-[15px] sm:p-7" aria-live="polite">
      <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full opacity-40 blur-3xl" style={{ background: who.team?.color ?? '#ee4f14' }} />
      <div className="relative flex items-center justify-between">
        <span className="rounded-full bg-white/8 px-3 py-1 font-cond text-xs font-extrabold uppercase tracking-[0.2em] text-amber ring-1 ring-white/10">{roundLabel(p.round)}</span>
        <PhaseTag p={p} voteOpen={voteOpen} />
      </div>

      <div className={`relative flex items-center gap-4 ${asking ? 'mt-3' : 'mt-5'}`}>
        <div className={asking ? 'text-[7px]' : 'text-[11px]'}>
          <DunkerFace {...who} />
        </div>
        <div className="min-w-0">
          <div className="font-cond text-xs font-bold uppercase tracking-[0.25em] text-chalk/50">{p.status === 'revele' ? 'Résultat' : 'Au dunk'}</div>
          <SlamName name={who.name} className={`break-words font-display leading-[0.9] ${asking ? 'text-3xl' : 'text-[2.6rem]'}`} />
          {who.team && <div className="mt-1 font-cond text-sm font-bold uppercase tracking-wider text-chalk/60">{who.team.name}</div>}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={`${p.status}-${voteOpen}-${mine !== null}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }} className={`relative ${asking ? 'mt-4' : 'mt-6'}`}>
          {p.status === 'annonce' && (
            <div className="rounded-2xl bg-white/[0.04] p-5 text-center ring-1 ring-white/10">
              <div className="mx-auto mb-3 h-3 w-3 animate-ping rounded-full bg-amber" />
              <div className="font-display text-3xl">Prépare-toi</div>
              <p className="mt-1 text-sm text-chalk/60">{f.public ? 'Le vote s’ouvre juste après le dunk. Tu auras quelques secondes pour noter, de 5 à 10.' : 'Les juges notent juste après le dunk. Le résultat s’affiche ici.'}</p>
            </div>
          )}

          {p.status === 'vote' && mine === null && voteOpen && (
            <div>
              <div className="flex items-center gap-4">
                <div className="text-[8px]">
                  <CountdownRing left={left} total={p.voteSeconds} />
                </div>
                <div>
                  <div className="font-display text-3xl leading-none">À toi de noter</div>
                  <p className="mt-1 text-sm text-chalk/60">Un seul vote par téléphone. Choisis bien.</p>
                </div>
              </div>
              <div className="mt-4">
                <VotePad onVote={(n) => void vote(n)} sending={sending} />
              </div>
              {err && <p className="mt-3 text-sm text-flame-hot">{err}</p>}
            </div>
          )}

          {p.status === 'vote' && mine === null && !voteOpen && <Waiting title="Vote clos" text="Les juges notent. Le résultat arrive." />}

          {(p.status === 'vote' || p.status === 'juges') && mine !== null && (
            <div className="rounded-2xl bg-win/10 p-5 ring-1 ring-win/35">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-win text-ink">
                  <Check size={24} strokeWidth={3} />
                </span>
                <div>
                  <div className="font-display text-3xl leading-none">{mine > 0 ? `Ta note : ${mine}` : 'Vote enregistré'}</div>
                  <p className="mt-1 text-sm text-chalk/65">Enregistrée. Le résultat tombe ici dans un instant.</p>
                </div>
              </div>
              {voteOpen && <p className="mt-3 font-cond text-xs font-bold uppercase tracking-widest text-chalk/45">Fin du vote dans {Math.ceil(left)} s</p>}
            </div>
          )}

          {p.status === 'juges' && (
            <div className="mt-4 text-[9px] sm:text-[11px]">
              <div className="mb-3 text-center font-cond text-sm font-bold uppercase tracking-[0.25em] text-chalk/55">Les juges délibèrent…</div>
              <RevealBoard p={p} hidden format={f} />
            </div>
          )}

          {p.status === 'revele' && (
            <div className="text-[9px] sm:text-[11px]">
              <RevealBoard p={p} instant={instant} format={f} />
              {mine !== null && mine > 0 && (
                <p className="mt-4 text-center font-cond text-sm font-bold uppercase tracking-wider text-chalk/60">
                  Ta note : <span className="text-chalk">{mine}</span> · moyenne du public : <span className="text-flame-hot">{fmtNote(p.publicNote)}</span>
                </p>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}

/** Le vainqueur, sacré par la régie à la fin de la finale. */
function ChampionCard({ c }: { c: NonNullable<ReturnType<typeof leaderOf>> }) {
  const { t } = useTournament();
  const who = dunkerOf(t, c.top);
  const tied = c.tie ? c.board.filter((p) => dunkTotal(p) === dunkTotal(c.top)) : [];
  useEffect(() => vibrate([40, 80, 40, 80, 120]), []);
  return (
    <motion.section initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }} className="panel relative overflow-hidden p-6 text-center" aria-live="polite">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(247,168,35,0.35),transparent_70%)]" />
      <div className="relative">
        <Crown size={34} className="mx-auto text-amber" />
        <div className="mt-2 font-cond text-xs font-extrabold uppercase tracking-[0.3em] text-amber">Slam dunk · {roundLabel(c.round)}</div>
        {c.tie ? (
          <>
            <div className="mt-2 font-display text-6xl leading-none">Égalité</div>
            <p className="mt-3 text-sm text-chalk/70">
              {tied.map((p) => dunkerOf(t, p).name).join(' et ')} : {fmtNote(dunkTotal(c.top))} chacun. Le jury départage.
            </p>
          </>
        ) : (
          <>
            <div className="mt-2 font-display text-6xl leading-none">Champion</div>
            <div className="mx-auto mt-5 w-fit text-[13px]">
              <DunkerFace {...who} />
            </div>
            <div className="mt-4 break-words font-display text-4xl leading-[0.9]">{who.name}</div>
            {who.team && <div className="mt-1 font-cond text-sm font-bold uppercase tracking-wider text-chalk/60">{who.team.name}</div>}
            <div className="mt-4 font-display text-5xl leading-none text-amber tabular-nums">
              {fmtNote(dunkTotal(c.top))}
              <span className="ml-1 text-2xl text-chalk/40">pts</span>
            </div>
          </>
        )}
      </div>
    </motion.section>
  );
}

function PhaseTag({ p, voteOpen }: { p: DunkPassage; voteOpen: boolean }) {
  const [label, cls] =
    p.status === 'annonce'
      ? ['Annonce', 'bg-white/10 text-chalk']
      : p.status === 'vote' && voteOpen
        ? ['Vote ouvert', 'bg-flame text-chalk animate-pulse']
        : p.status === 'revele'
          ? ['Résultat', 'bg-amber text-ink']
          : ['Vote clos', 'bg-white/10 text-chalk/70'];
  return <span className={`rounded-full px-3 py-1 font-cond text-xs font-extrabold uppercase tracking-[0.2em] ${cls}`}>{label}</span>;
}

function Waiting({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.04] p-5 text-center ring-1 ring-white/10">
      <div className="font-display text-3xl">{title}</div>
      <p className="mt-1 text-sm text-chalk/60">{text}</p>
    </div>
  );
}

function NotYet({ started = false, f }: { started?: boolean; f: DunkFormat }) {
  return (
    <div className="space-y-5">
      <div className="panel p-6">
        <div className="font-display text-3xl">{started ? 'Prochain passage' : 'Le concours n’a pas encore commencé'}</div>
        <p className="mt-2 text-sm text-chalk/65">Garde cette page ouverte : dès qu’un dunkeur est annoncé, il apparaît ici{f.public ? ', et le vote s’ouvre tout seul sur ton téléphone' : ', puis ses notes'}.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link to="/slam-dunk?demo" className="btn btn-ghost !py-2.5 text-sm">
            <Play size={16} /> Voir une démonstration
          </Link>
          <Link to="/slam-dunk/demo" className="btn btn-ghost hidden !py-2.5 text-sm lg:inline-flex">
            Démo complète : écran géant + téléphone
          </Link>
        </div>
      </div>
      <HowItWorks f={f} />
    </div>
  );
}

function HowItWorks({ compact = false, f }: { compact?: boolean; f: DunkFormat }) {
  const juges = f.juges > 1 ? `Les ${f.juges} juges révèlent leurs notes` : 'Le juge révèle sa note';
  const steps = [
    ['Le dunk', 'Le dunkeur est annoncé ici, en direct.'],
    ...(f.public ? [['Ton vote', 'Le vote s’ouvre quelques secondes : note de 5 à 10, un vote par téléphone.']] : []),
    ['Le verdict', `${juges}${f.public ? ', puis la moyenne du public' : ''}. Total sur ${formatMax(f)}.`],
  ];
  return (
    <div className={compact ? 'mt-10' : ''}>
      {compact && <div className="eyebrow mb-3">Comment ça marche</div>}
      <ol className="grid gap-2.5">
        {steps.map(([h, s], i) => (
          <li key={h} className="flex items-start gap-3 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/8">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-flame font-display text-xl leading-none">{i + 1}</span>
            <div>
              <div className="font-cond text-base font-extrabold uppercase tracking-wider">{h}</div>
              <div className="text-sm text-chalk/60">{s}</div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Classement par tour (la finale en premier). */
function Standings({ passages, t }: { passages: DunkPassage[]; t: ReturnType<typeof useTournament>['t'] }) {
  const rounds = roundsOf(passages);
  if (!rounds.length) return null;
  return (
    <div className="mt-10 space-y-8">
      {rounds.map((r) => (
        <section key={r}>
          <div className="eyebrow mb-3">Classement · {roundLabel(r)}</div>
          <ol className="overflow-hidden rounded-2xl ring-1 ring-white/10">
            {ranking(passages, r).map((p, i) => {
              const who = dunkerOf(t, p);
              return (
                <li key={p.id} className={`flex items-center gap-3 px-4 py-3 ${i === 0 ? 'bg-amber/12' : 'bg-white/[0.03]'} ${i ? 'border-t border-white/8' : ''}`}>
                  <span className={`w-6 text-center font-display text-2xl leading-none ${i === 0 ? 'text-amber' : 'text-chalk/40'}`}>{i === 0 ? <Crown size={20} className="mx-auto" /> : i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-cond text-base font-extrabold uppercase tracking-wide">{who.name}</div>
                    <div className="text-xs text-chalk/50">
                      Juges {fmtNote((p.judgeNotes ?? []).reduce((a, b) => a + b, 0))}{p.publicNote !== null && ` · Public ${fmtNote(p.publicNote)}`}
                    </div>
                  </div>
                  <div className="font-display text-3xl leading-none tabular-nums">{fmtNote(dunkTotal(p))}</div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
