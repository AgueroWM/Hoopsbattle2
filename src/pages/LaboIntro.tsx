import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Check, Expand, Play, RotateCcw } from 'lucide-react';
import { chooseIntro, chosenIntro, INTROS, type IntroId } from '../intros/registry';
import { CINEMA_SRC } from '../intros/IntroCinema';
import { IntroPoster } from '../intros/IntroPoster';
import { getLocal, setLocal } from '../lib/device';

/* ------------------------------------------------------------------
   Labo · Intro : les trois ouvertures jouées dans le même cadre,
   mesurées sur l'appareil qui les regarde (rien n'est estimé à la main).
------------------------------------------------------------------- */

interface Run {
  start: number;
  firstFrame?: number;
  end?: number;
  frames: number[];
  bytes?: number;
  cached?: boolean;
}

interface Result {
  firstFrame: number;
  fps: number;
  jank: number;
  duration: number;
  bytes: number;
  cached: boolean;
  fellBack?: boolean;
}

const RESULTS_KEY = 'hb_labo_intro_results';
const fmtKo = (b: number) => (b < 1024 ? `${b} o` : b < 1024 * 1024 ? `${Math.round(b / 1024)} Ko` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`);

export default function LaboIntro() {
  const [active, setActive] = useState<IntroId>('cinema');
  const [runId, setRunId] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [chosen, setChosen] = useState<IntroId>(chosenIntro);
  const [results, setResults] = useState<Partial<Record<IntroId, Result>>>(() => getLocal(RESULTS_KEY, {}));
  const [fellBack, setFellBack] = useState(false);
  const run = useRef<Run | null>(null);
  const raf = useRef(0);

  const info = INTROS.find((i) => i.id === active)!;
  const Comp = fellBack ? IntroPoster : info.Component;

  const play = (id: IntroId) => {
    cancelAnimationFrame(raf.current);
    setActive(id);
    setFellBack(false);
    setPlaying(true);
    setRunId((n) => n + 1);
    run.current = { start: performance.now(), frames: [] };
    let last = performance.now();
    const loop = () => {
      const now = performance.now();
      if (run.current?.firstFrame !== undefined) run.current.frames.push(now - last);
      last = now;
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
  };

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const onFirstFrame = useCallback(() => {
    const r = run.current;
    if (r && r.firstFrame === undefined) r.firstFrame = performance.now() - r.start;
  }, []);

  const onDone = useCallback(async () => {
    cancelAnimationFrame(raf.current);
    const r = run.current;
    setPlaying(false);
    if (!r) return;
    r.end = performance.now();
    // poids : tout ce qui a été téléchargé pendant la lecture (resource timing du navigateur)
    const entries = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter((e) => e.startTime >= r.start - 5 && e.startTime <= (r.end ?? 0));
    let bytes = entries.reduce((s, e) => s + (e.encodedBodySize || e.transferSize || 0), 0);
    const cached = entries.length > 0 && entries.every((e) => e.transferSize === 0);
    if (active === 'cinema' && !fellBack && bytes < 20000) {
      // la vidéo est parfois lue par plages : on demande sa taille exacte au serveur
      const portrait = window.innerHeight > window.innerWidth;
      const head = await fetch(portrait ? CINEMA_SRC.port : CINEMA_SRC.land, { method: 'HEAD' }).catch(() => null);
      bytes = Number(head?.headers.get('content-length') || bytes);
    }
    const frames = r.frames.slice(3);
    const avg = frames.length ? frames.reduce((a, b) => a + b, 0) / frames.length : 16.7;
    const res: Result = {
      firstFrame: Math.round(r.firstFrame ?? r.end - r.start),
      fps: Math.min(120, Math.round(1000 / avg)),
      jank: frames.length ? Math.round((frames.filter((f) => f > 34).length / frames.length) * 100) : 0,
      duration: Math.round(r.end - r.start),
      bytes: cached && results[active]?.bytes ? results[active]!.bytes : bytes,
      cached,
      fellBack,
    };
    setResults((prev) => {
      const next = { ...prev, [active]: res };
      setLocal(RESULTS_KEY, next);
      return next;
    });
  }, [active, fellBack, results]);

  return (
    <div className="mx-auto max-w-6xl px-5 pb-28 pt-24 md:pt-28">
      <Link to="/labo" className="inline-flex items-center gap-2 font-cond text-sm font-bold uppercase tracking-widest text-chalk/50 hover:text-chalk">
        <ArrowLeft size={16} /> Labo
      </Link>
      <div className="eyebrow mt-6">Labo · L’ouverture du site</div>
      <h1 className="mt-2 font-display text-5xl md:text-7xl">
        Trois intros. <span className="text-crimson">À toi de choisir.</span>
      </h1>
      <p className="mt-4 max-w-2xl text-chalk/70">
        La même scène racontée avec trois techniques : un plan de cinéma rendu dans Blender, une animation 100 % code, et une 3D temps réel qui se joue. Lance-les ici, puis <b className="text-chalk">refais-le sur ton téléphone</b> : les mesures sont prises par l’appareil qui regarde, rien n’est estimé.
      </p>

      {/* sélecteur */}
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {INTROS.map((it, i) => (
          <button
            key={it.id}
            onClick={() => play(it.id)}
            className={`group relative overflow-hidden rounded-2xl p-4 text-left ring-1 transition ${active === it.id ? 'bg-white/[0.07] ring-amber/60' : 'bg-white/[0.03] ring-white/10 hover:bg-white/[0.06]'}`}
          >
            <div className="flex items-center justify-between">
              <span className="font-cond text-xs font-bold uppercase tracking-[0.25em] text-chalk/40">Proposition {String.fromCharCode(65 + i)}</span>
              {chosen === it.id && <span className="rounded-full bg-win/15 px-2 py-0.5 font-cond text-[11px] font-bold uppercase tracking-wider text-win">Sur le site</span>}
            </div>
            <div className="mt-1 font-display text-3xl">{it.name}</div>
            <div className="font-cond text-sm font-bold uppercase tracking-wider text-amber">{it.tech}</div>
            <span className="mt-3 inline-flex items-center gap-2 font-cond text-sm font-bold uppercase tracking-wider text-chalk/70 group-hover:text-chalk">
              <Play size={14} /> Lancer
            </span>
          </button>
        ))}
      </div>

      {/* scène */}
      <div className="relative mt-5 overflow-hidden rounded-3xl bg-black ring-1 ring-white/10">
        <div className="relative mx-auto aspect-[9/14] max-h-[72vh] w-full sm:aspect-video">
          {playing ? (
            <Suspense fallback={null}>
              <Comp key={runId} contained onDone={onDone} onFirstFrame={onFirstFrame} onFallback={() => setFellBack(true)} />
            </Suspense>
          ) : (
            <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_center,#141a33,#04050b_70%)]">
              <div className="flex flex-col items-center gap-4 px-6 text-center">
                <div className="font-display text-4xl md:text-6xl">{info.name}</div>
                <p className="max-w-lg text-sm text-chalk/60 md:text-base">{info.pitch}</p>
                <button onClick={() => play(active)} className="btn btn-primary mt-2">
                  {results[active] ? <RotateCcw size={16} /> : <Play size={16} />} {results[active] ? 'Rejouer' : 'Lancer'}
                </button>
              </div>
            </div>
          )}
          {fellBack && playing && <div className="absolute left-4 top-4 rounded-full bg-amber px-3 py-1 font-cond text-xs font-bold uppercase text-ink">Repli : le site s’ouvre directement sur l’accueil</div>}
        </div>
      </div>

      {/* actions */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          onClick={() => {
            chooseIntro(active);
            setChosen(active);
          }}
          className={`btn ${chosen === active ? 'btn-ghost' : 'btn-amber'}`}
        >
          <Check size={16} /> {chosen === active ? `« ${info.name} » est l’intro du site` : `Choisir « ${info.name} » pour le site`}
        </button>
        <a href={`/?intro=${active}`} target="_blank" rel="noreferrer" className="btn btn-ghost">
          <Expand size={16} /> Voir en plein écran, comme un visiteur
        </a>
        <span className="text-xs text-chalk/40">Le choix est enregistré sur cet appareil. Pour le site public, il suffira de me le dire.</span>
      </div>

      {/* mesures */}
      <div className="mt-10 overflow-x-auto">
        <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left">
          <thead>
            <tr className="font-cond text-xs font-bold uppercase tracking-[0.2em] text-chalk/40">
              <th className="pb-3 pr-4">Mesuré ici</th>
              {INTROS.map((it) => (
                <th key={it.id} className={`pb-3 pr-4 ${active === it.id ? 'text-amber' : ''}`}>
                  {it.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-sm">
            {(
              [
                ['Première image', (r: Result) => `${(r.firstFrame / 1000).toFixed(2).replace('.', ',')} s`, 'Temps entre le clic et la première image visible. Plus c’est court, mieux c’est.'],
                ['Fluidité', (r: Result) => `${r.fps} i/s`, 'Images par seconde pendant la lecture (60 = parfait).'],
                ['Saccades', (r: Result) => `${r.jank} %`, 'Part des images affichées en retard (plus de 34 ms).'],
                ['Poids téléchargé', (r: Result) => `${fmtKo(r.bytes)}${r.cached ? ' · en cache' : ''}`, 'Données à télécharger pour la voir. Compte double en 3G.'],
                ['Durée totale', (r: Result) => `${(r.duration / 1000).toFixed(1).replace('.', ',')} s`, 'Jusqu’à l’ouverture du site (sans appuyer sur « Passer »).'],
              ] as [string, (r: Result) => string, string][]
            ).map(([label, fmt, help]) => (
              <tr key={label} className="border-t border-white/5">
                <td className="border-t border-white/5 py-3 pr-4">
                  <div className="font-cond font-bold uppercase tracking-wider">{label}</div>
                  <div className="text-xs text-chalk/40">{help}</div>
                </td>
                {INTROS.map((it) => {
                  const r = results[it.id];
                  return (
                    <td key={it.id} className="border-t border-white/5 py-3 pr-4 font-cond text-lg font-bold tabular-nums">
                      {r ? fmt(r) : <span className="text-chalk/25">à lancer</span>}
                      {r?.fellBack && label === 'Première image' && <div className="text-[11px] font-normal text-amber">repli : accueil direct</div>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* fiches */}
      <div className="mt-12 grid gap-4 md:grid-cols-2">
        {INTROS.map((it) => (
          <div key={it.id} className="panel p-6">
            <div className="font-cond text-xs font-bold uppercase tracking-[0.25em] text-amber">{it.tech}</div>
            <div className="mt-1 font-display text-3xl">{it.name}</div>
            <p className="mt-3 text-sm text-chalk/70">{it.pitch}</p>
            <ul className="mt-4 space-y-1.5 text-sm">
              {it.pros.map((p) => (
                <li key={p} className="flex gap-2 text-chalk/80">
                  <span className="text-win">+</span> {p}
                </li>
              ))}
              {it.cons.map((p) => (
                <li key={p} className="flex gap-2 text-chalk/55">
                  <span className="text-crimson-hot">−</span> {p}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <AnimatePresence>
        {!playing && (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-8 text-sm text-chalk/50">
            Les deux versions portent maintenant le logo (ballon, planche, panneau LED) et le même terrain que l’accueil. Si la vidéo met trop de temps à démarrer, le site s’ouvre directement sur l’accueil, qui commence sur la même image : le visiteur ne voit jamais d’écran vide.
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
