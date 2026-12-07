import { useState } from 'react';
import { Play } from 'lucide-react';
import type { Highlight } from '../data/types';

export function Chapter({ n, label }: { n: string; label: string }) {
  return (
    <div className="mb-8 flex items-center gap-4">
      <span className="font-display text-2xl text-crimson">{n}</span>
      <span className="h-px w-12 bg-white/20" />
      <span className="eyebrow !text-chalk/60">{label}</span>
    </div>
  );
}

export function HighlightTile({ h, playerName }: { h: Highlight; playerName?: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="relative aspect-[9/16] w-56 shrink-0 snap-start overflow-hidden rounded-2xl bg-night ring-1 ring-white/10 md:w-64">
      {playing && h.mediaType === 'video' ? (
        <video src={h.url} poster={h.poster ?? undefined} className="h-full w-full object-cover" autoPlay controls playsInline />
      ) : (
        <button onClick={() => setPlaying(true)} className="group block h-full w-full text-left">
          {h.poster || h.mediaType === 'image' ? (
            <img src={h.poster ?? h.url} alt={h.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-navy to-ink" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-transparent" />
          {h.mediaType === 'video' && (
            <span className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/15 backdrop-blur transition group-hover:scale-110 group-hover:bg-crimson">
              <Play size={22} fill="currentColor" />
            </span>
          )}
          <div className="absolute inset-x-0 bottom-0 p-4">
            {playerName && <div className="eyebrow !text-[10px]">@{playerName}</div>}
            <div className="mt-1 font-cond text-lg font-bold leading-tight">{h.title}</div>
          </div>
        </button>
      )}
    </div>
  );
}

const ACTIONS = [22, 18, 26, 20, 15, 25, 19, 21];

/** Mosaïque des vraies photos de match (format portrait) : remplit un cadre large sans les étirer. */
export function ActionMosaic({ count = 4, offset = 0, className = '' }: { count?: number; offset?: number; className?: string }) {
  const ids = Array.from({ length: count }, (_, i) => ACTIONS[(i + offset) % ACTIONS.length]);
  return (
    <div className={`absolute inset-0 grid ${className}`} style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
      {ids.map((id, i) => (
        <img key={i} src={`/archive/action-${id}.webp`} alt="" loading="lazy" className="h-full w-full object-cover" />
      ))}
    </div>
  );
}
