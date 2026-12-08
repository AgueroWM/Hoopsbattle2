import { useState } from 'react';
import { ExternalLink, Play, Radio } from 'lucide-react';
import { EVENT } from '../config/event';
import { channelLive, embedOf, watchOf, youTubeId } from '../lib/stream';
import { ActionMosaic } from './Story';

/**
 * L'emplacement du direct vidéo (YouTube) : toujours visible, même hors match.
 *  - match en direct : le lecteur YouTube, chargé au toucher (économie de data mobile)
 *  - démo            : montre où le direct s'affichera
 *  - hors match      : la chaîne, pour s'abonner avant le jour J
 */
/** Démo : un vrai direct YouTube qui tourne 24 h/24 (Lofi Girl), pour prouver que la diffusion marche. */
export const TEST_STREAM = 'jfKfPfyJRdk';

/** Le logo YouTube (le triangle dans le rectangle arrondi), en couleur du texte. */
export function YouTubeMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path fill="currentColor" d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8ZM9.8 15.1V8.9l5.4 3.1-5.4 3.1Z" />
    </svg>
  );
}

export default function Stream({ source, live, demo = false, poster, archiveTeaser = false, compact = false }: { source: string | null; live: boolean; demo?: boolean; poster?: string; archiveTeaser?: boolean; compact?: boolean }) {
  const [playing, setPlaying] = useState<string | null>(null);
  const [teaserFailed, setTeaserFailed] = useState(false);
  const video = demo ? TEST_STREAM : youTubeId(source);
  // une vidéo précise (direct du match ou replay), sinon le direct de la chaîne pendant un match
  const url = video ? embedOf(video) : live ? channelLive() : null;
  const key = video ?? 'chaine';
  const playable = !!url;

  return (
    <div>
      <div className={`relative w-full overflow-hidden rounded-2xl bg-black ring-1 ring-white/10 ${archiveTeaser && playing === 'archive' ? 'h-[min(70svh,36rem)]' : 'aspect-video'} ${playable || compact ? '' : 'min-h-60'}`}>
        {archiveTeaser && playing === 'archive' && !teaserFailed ? (
          <video src="/archive/teaser-edition-1.mp4" controls autoPlay playsInline aria-label="Teaser du tournoi, Édition II" className="h-full w-full object-contain" onError={() => { setTeaserFailed(true); setPlaying(null); }} />
        ) : playing === key && url ? (
          <iframe src={url} title="Diffusion du match" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="absolute inset-0 h-full w-full" />
        ) : (
          <div className="group absolute inset-0">
            <div className={`absolute inset-0 transition duration-700 ${playable ? 'opacity-55 group-hover:opacity-70' : 'opacity-30 grayscale-[40%]'}`}>
              {poster ? <img src={poster} alt="" className="h-full w-full object-cover" /> : <ActionMosaic count={4} />}
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-transparent" />
            <span className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-[#ff0033]/90 px-3 py-1 font-cond text-xs font-bold uppercase tracking-widest">
              {live || demo ? <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> : <Radio size={12} />} {demo ? 'Test · direct YouTube' : live ? 'En direct · YouTube' : 'YouTube'}
            </span>
            {playable ? (
              <button type="button" onClick={() => setPlaying(key)} className="absolute inset-0 text-left focus-visible:outline-offset-[-4px]">
                <span className="absolute left-1/2 top-1/2 grid h-20 w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-gradient-to-br from-flame to-ember shadow-[0_0_60px_rgba(255,90,40,0.65)] transition group-hover:scale-110">
                  <Play size={30} fill="white" className="ml-1" />
                </span>
                <span className="absolute bottom-4 left-4 right-4 font-cond text-sm font-bold uppercase tracking-widest">{demo ? 'Lancer le flux de test' : live ? 'Regarder en direct' : 'Revoir le match'}</span>
              </button>
            ) : (
              <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-3 p-5 text-left md:p-7">
                <div className={`font-display leading-none ${compact ? 'text-2xl md:text-3xl' : 'text-3xl md:text-5xl'}`}>{live ? 'Le direct arrive' : 'Le direct revient au prochain match'}</div>
                {!compact && (
                  <p className="max-w-md text-sm text-chalk/70">
                    {live ? 'La diffusion YouTube s’affiche ici dès que la table de marque colle son lien.' : 'Tous les matchs passent en direct sur YouTube, avec le score officiel.'}
                  </p>
                )}
                {archiveTeaser && !teaserFailed && <button className="btn btn-ghost !py-2 text-sm" onClick={() => setPlaying('archive')}><Play size={14} /> Voir le teaser de l’Édition II</button>}
                {teaserFailed && <p role="status">Le teaser est momentanément indisponible.</p>}
                {EVENT.youtube.url && (
                  <a href={EVENT.youtube.url} target="_blank" rel="noreferrer" className="btn !bg-[#ff0033] !px-4 !py-2 text-sm text-white">
                    <YouTubeMark className="h-4 w-4" /> S’abonner à la chaîne <ExternalLink size={14} />
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {archiveTeaser && playing === 'archive' && <button type="button" className="btn btn-ghost mt-2" onClick={() => setPlaying(null)}>Fermer le teaser</button>}
      {demo && (
        <p className="mt-2 text-xs text-chalk/55">
          Flux de test : le direct « Lofi Girl » sur YouTube, qui tourne en continu. Le jour du tournoi, c’est la diffusion officielle qui s’affiche ici : la table de marque colle le lien du direct YouTube dans la console du match.
        </p>
      )}
      {playing === key && url && (
        <div className="mt-2 flex flex-wrap justify-between gap-2">
          <button type="button" onClick={() => setPlaying(null)} className="btn btn-ghost !px-3 !py-2 text-sm">Couper la vidéo</button>
          <a href={video ? watchOf(video) : EVENT.youtube.url || 'https://www.youtube.com'} target="_blank" rel="noreferrer" className="btn btn-ghost !px-3 !py-2 text-sm">
            Ouvrir sur YouTube <ExternalLink size={14} />
          </a>
        </div>
      )}
    </div>
  );
}
