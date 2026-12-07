import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, Eye, EyeOff, RotateCcw, Sparkles } from 'lucide-react';
import { FEATURES, OPTIONS, on, previewChanges, setPreview, type Feature } from '../config/features';

/* ------------------------------------------------------------------
   /labo/options — cacher ou remettre les options du site public,
   pour comparer avant de décider. Seulement sur CET appareil :
   le public voit toujours le site défini dans src/config/features.ts.
------------------------------------------------------------------- */

const ALL = OPTIONS.map((o) => o.id);
const snapshot = () => Object.fromEntries(ALL.map((k) => [k, on(k)])) as Record<Feature, boolean>;

export default function LaboOptions() {
  const [vals, setVals] = useState<Record<Feature, boolean>>(snapshot);
  const applied = useMemo(snapshot, []);
  const dirty = ALL.some((k) => vals[k] !== applied[k]);
  const hidden = ALL.filter((k) => !vals[k]);
  const active = previewChanges();
  const groups = [...new Set(OPTIONS.map((o) => o.group))];

  const apply = (next: Record<Feature, boolean>) => {
    const diff = Object.fromEntries(ALL.filter((k) => next[k] !== FEATURES[k]).map((k) => [k, next[k]]));
    setPreview(diff);
  };
  const setAll = (v: boolean) => setVals(Object.fromEntries(ALL.map((k) => [k, v])) as Record<Feature, boolean>);

  return (
    <div className="mx-auto max-w-3xl px-4 pb-32 pt-24 md:px-8 md:pt-32">
      <Link to="/labo" className="inline-flex items-center gap-2 font-cond text-sm font-bold uppercase tracking-widest text-chalk/60 hover:text-chalk">
        <ArrowLeft size={16} /> Labo
      </Link>
      <div className="eyebrow mt-6">Le Labo · version épurée</div>
      <h1 className="font-display text-6xl md:text-8xl">
        Les <span className="text-amber">options</span>
      </h1>
      <p className="mt-4 text-chalk/70">
        Cache ce qui encombre, regarde le site, compare. <b className="text-chalk">Seulement sur cet appareil</b> : le public voit le site normal tant que le choix n’est pas validé.
      </p>

      <div className={`mt-6 rounded-2xl p-4 text-sm ring-1 ${active.length ? 'bg-amber/10 text-amber ring-amber/40' : 'bg-white/5 text-chalk/70 ring-white/10'}`}>
        {active.length
          ? `Aperçu actif sur cet appareil : ${active.length} option${active.length > 1 ? 's' : ''} changée${active.length > 1 ? 's' : ''} par rapport au site public.`
          : 'Cet appareil voit le site public, toutes options comprises.'}
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <button onClick={() => setAll(false)} className="btn btn-ghost !py-2 text-xs">
          <Sparkles size={14} /> Tout cacher (version la plus épurée)
        </button>
        <button onClick={() => setAll(true)} className="btn btn-ghost !py-2 text-xs">
          <Eye size={14} /> Tout afficher
        </button>
      </div>

      {groups.map((g) => (
        <section key={g} className="mt-10">
          <div className="eyebrow mb-3">{g}</div>
          <div className="flex flex-col gap-2">
            {OPTIONS.filter((o) => o.group === g).map((o) => {
              const v = vals[o.id];
              return (
                <button
                  key={o.id}
                  role="switch"
                  aria-checked={v}
                  onClick={() => setVals((s) => ({ ...s, [o.id]: !s[o.id] }))}
                  className={`panel flex items-center gap-4 p-4 text-left transition ${v ? '' : 'opacity-60'}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-cond text-lg font-extrabold uppercase leading-tight">{o.label}</span>
                    <span className="mt-0.5 block text-sm text-chalk/60">{o.where}</span>
                  </span>
                  <span className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 font-cond text-xs font-extrabold uppercase tracking-wider ${v ? 'bg-win/15 text-win' : 'bg-white/10 text-chalk/60'}`}>
                    {v ? <Eye size={13} /> : <EyeOff size={13} />}
                    {v ? 'Affichée' : 'Cachée'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      {/* barre d'action */}
      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-40 flex justify-center px-3 md:bottom-6">
        <div className="flex w-full max-w-3xl flex-wrap items-center gap-2 rounded-2xl bg-night/95 p-3 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.9)] ring-1 ring-white/10 backdrop-blur">
          <span className="min-w-0 flex-1 px-1 text-sm text-chalk/70">
            {hidden.length ? `${hidden.length} option${hidden.length > 1 ? 's' : ''} cachée${hidden.length > 1 ? 's' : ''}` : 'Rien de caché'}
          </span>
          {active.length > 0 && (
            <button onClick={() => setPreview(null)} className="btn btn-ghost !py-2 text-xs">
              <RotateCcw size={14} /> Revenir au site public
            </button>
          )}
          <button disabled={!dirty} onClick={() => apply(vals)} className="btn btn-primary !py-2 text-xs disabled:opacity-40">
            Appliquer sur cet appareil
          </button>
        </div>
      </div>

      <div className="mt-12 rounded-2xl bg-white/5 p-5 text-sm text-chalk/70 ring-1 ring-white/10">
        <div className="font-cond text-base font-extrabold uppercase text-chalk">Une fois décidé</div>
        <p className="mt-2">
          Pour que tout le monde voie la version choisie, ces options passent à <code className="text-amber">false</code> dans <code className="text-amber">src/config/features.ts</code>, puis le site est remis en ligne.
        </p>
        {hidden.length > 0 && (
          <pre className="mt-3 overflow-x-auto rounded-xl bg-ink p-3 text-xs text-chalk/80">{hidden.map((k) => `${k}: false,`).join('\n')}</pre>
        )}
      </div>
    </div>
  );
}
