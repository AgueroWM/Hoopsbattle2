import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { FlaskConical, Maximize, RotateCcw, Smartphone } from 'lucide-react';
import { useTournament } from '../data/store';
import { EVENT } from '../config/event';
import { createDemoShow, demoDunkers, lendDemoShow, secondsLeft, useDunk } from '../lib/dunk';
import DunkScreen from '../components/DunkScreen';

/* ------------------------------------------------------------------
   /slam-dunk/demo — la démo complète du concours, pour la présenter sur un ordinateur :
   l'écran géant à gauche, le téléphone d'un spectateur à droite (une iframe de /slam-dunk?demo).
   Les deux vivent le MÊME concours fictif : un vote donné sur le téléphone fait monter le compteur de l'écran.
   Tout est simulé (dunkeurs, juges, foule) et affiché comme tel.
------------------------------------------------------------------- */

const STEPS = [
  { id: 'annonce', title: 'Annonce', text: 'La régie annonce le dunkeur : il s’affiche sur l’écran géant et sur tous les téléphones.' },
  { id: 'vote', title: 'Vote du public', text: 'Le vote s’ouvre quelques secondes. Chaque spectateur note de 5 à 10, un vote par téléphone.' },
  { id: 'juges', title: 'Les juges', text: 'Vote clos. Les 4 juges donnent leurs notes à la régie.' },
  { id: 'revele', title: 'Le verdict', text: 'Les cartes se retournent une à une, puis la moyenne du public. Total sur 50.' },
  { id: 'champion', title: 'Le sacre', text: 'Après la finale, la régie sacre le champion, sur l’écran et sur les téléphones.' },
] as const;

export default function DunkDemo() {
  const { t } = useTournament();
  const show = useMemo(() => createDemoShow(), []);
  const [run, setRun] = useState(0);
  const [champion, setChampion] = useState(false);
  const screen = useRef<HTMLDivElement>(null);

  // le téléphone (iframe) emprunte ce concours
  useEffect(() => {
    lendDemoShow(show);
    return () => lendDemoShow(null);
  }, [show]);
  useEffect(() => show.listen(() => setChampion(show.champion)), [show]);
  // de vrais joueurs de l'édition (photo, équipe) jouent les dunkeurs ; tout le reste est simulé
  const cast = demoDunkers(t, EVENT.currentEdition).join(',');
  useEffect(() => {
    void show.engine.effacer();
    return show.start(15, cast ? cast.split(',').map(Number) : []);
  }, [show, run, cast]);

  const d = useDunk(show.engine);
  const p = d.running ?? d.current;
  const phase = champion ? 'champion' : !p ? null : p.status === 'vote' && secondsLeft(p, d.now()) <= 0 ? 'juges' : p.status;

  return (
    <div className="mx-auto max-w-[96rem] px-4 pb-16 pt-24 md:px-8 md:pt-28">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Slam dunk · {EVENT.city}</div>
          <h1 className="mt-1 font-display text-5xl leading-[0.9] md:text-6xl">
            Le public, <span className="text-blaze">5e juge</span>
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-2 rounded-full bg-amber/12 px-3.5 py-2 font-cond text-xs font-extrabold uppercase tracking-widest text-amber ring-1 ring-amber/35">
            <FlaskConical size={14} /> Démonstration · tout est simulé
          </span>
          <button onClick={() => setRun((r) => r + 1)} className="btn btn-ghost !py-2 text-sm">
            <RotateCcw size={15} /> Recommencer
          </button>
          <button onClick={() => void screen.current?.requestFullscreen?.()} className="btn btn-ghost hidden !py-2 text-sm lg:inline-flex">
            <Maximize size={15} /> Écran en plein écran
          </button>
        </div>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-8">
        {/* l'écran géant */}
        <figure className="min-w-0">
          <div className="[container-type:inline-size]">
            <div ref={screen} className="relative aspect-video w-full overflow-hidden rounded-2xl bg-ink text-chalk shadow-[0_2rem_5rem_-2rem_rgba(0,0,0,0.9)] ring-1 ring-white/10 [font-size:1cqw] [&:fullscreen]:rounded-none [&:fullscreen]:[font-size:min(1vw,1.78vh)]">
              <div className="court-lines absolute inset-0 opacity-40" />
              <div className="grain absolute inset-0" />
              <header className="absolute inset-x-0 top-0 z-[6] flex items-center justify-between px-[3em] pt-[2em]">
                <div className="flex items-center gap-[1em]">
                  <img src="/brand/logo-badge.webp" alt="" className="h-[4.2em] w-[4.2em] rounded-full bg-white object-contain ring-[0.2em] ring-amber/60" />
                  <div className="font-display text-[2.6em] leading-none tracking-wide">
                    HOOPS <span className="text-crimson">BATTLE</span>
                    <div className="mt-[0.15em] font-cond text-[0.42em] font-bold tracking-[0.35em] text-amber">SLAM DUNK CONTEST · {EVENT.city.toUpperCase()}</div>
                  </div>
                </div>
                <span className="rounded-full bg-amber px-[1em] py-[0.3em] font-cond text-[1.1em] font-extrabold uppercase tracking-widest text-ink">Démo</span>
              </header>
              {t && <DunkScreen t={t} engine={show.engine} champion={champion} />}
            </div>
          </div>
          <figcaption className="mt-3 font-cond text-xs font-bold uppercase tracking-widest text-chalk/45">L’écran géant du terrain</figcaption>
        </figure>

        {/* le téléphone d'un spectateur */}
        <figure className="hidden lg:block">
          <div className="relative h-[608px] w-[281px] overflow-hidden rounded-[2.4rem] bg-ink shadow-[0_2rem_5rem_-2rem_rgba(0,0,0,0.9)] ring-[7px] ring-black">
            <iframe key={run} src="/slam-dunk?demo" title="Le téléphone d’un spectateur" className="h-[844px] w-[390px] origin-top-left scale-[0.7205] border-0" />
          </div>
          <figcaption className="mt-3 flex items-center gap-1.5 font-cond text-xs font-bold uppercase tracking-widest text-chalk/45">
            <Smartphone size={13} /> Un spectateur · essaie de voter
          </figcaption>
        </figure>
      </div>

      <p className="mt-4 text-sm text-chalk/60 lg:hidden">
        Sur un ordinateur, cette page montre aussi le téléphone d’un spectateur à côté de l’écran.{' '}
        <Link to="/slam-dunk?demo" className="text-amber underline">
          Voir la démo côté téléphone
        </Link>
      </p>

      {/* le déroulé, étape par étape (suit la démo en direct) */}
      <ol className="mt-8 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        {STEPS.map((s, i) => {
          const on = s.id === phase;
          return (
            <li key={s.id} className={`rounded-2xl p-4 ring-1 transition-colors duration-500 ${on ? 'bg-crimson/15 ring-crimson/60' : 'bg-white/[0.03] ring-white/8'}`}>
              <div className="flex items-center gap-2.5">
                <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full font-display text-lg leading-none ${on ? 'bg-crimson text-chalk' : 'bg-white/10 text-chalk/60'}`}>{i + 1}</span>
                <span className={`font-cond text-base font-extrabold uppercase tracking-wider ${on ? 'text-chalk' : 'text-chalk/70'}`}>{s.title}</span>
              </div>
              <p className={`mt-2 text-sm leading-snug ${on ? 'text-chalk/85' : 'text-chalk/50'}`}>{s.text}</p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
