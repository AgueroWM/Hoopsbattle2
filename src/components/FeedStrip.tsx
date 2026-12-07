import { useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Play } from 'lucide-react';
import { useFeed, type Post } from '../lib/feed';
import { on } from '../config/features';

/** Une image en trois temps : couleur → image floue → vignette. La photo entière seulement à l'ouverture. */
export function Layers({ p, eager, className = '' }: { p: Post; eager?: boolean; className?: string }) {
  const [loaded, setLoaded] = useState(false);
  const [src, setSrc] = useState(p.thumb || p.full);
  return (
    <>
      {p.lqip && <img src={p.lqip} alt="" aria-hidden className={`absolute inset-0 h-full w-full scale-110 object-cover blur-xl transition-opacity duration-700 ${loaded ? 'opacity-0' : 'opacity-100'}`} />}
      {src && (
        <img
          src={src}
          alt={p.caption ?? ''}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setLoaded(true)}
          // vignette absente (ancienne photo) : la photo elle-même
          onError={() => src !== p.full && p.kind === 'image' && setSrc(p.full)}
          className={`absolute inset-0 h-full w-full object-cover transition duration-700 ${loaded ? 'scale-100 opacity-100' : 'scale-[1.02] opacity-0'} ${className}`}
        />
      )}
    </>
  );
}

/* ---------------- sur l'accueil : les dernières images, en une ligne ---------------- */

export function FeedStrip() {
  if (!on('feed')) return null;
  return <Strip />;
}

function Strip() {
  const f = useFeed({ limit: 10 });
  if (!f.posts.length) return null;
  return (
    <section className="relative mx-auto max-w-7xl px-4 pt-16 md:px-8 md:pt-24">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <div className="eyebrow">Feed</div>
          <h2 className="font-display text-4xl md:text-6xl">
            Le tournoi, <span className="text-fire">en images</span>
          </h2>
        </div>
        <Link to="/feed" className="btn btn-ghost !px-4 !py-2 text-sm">
          Tout voir <ArrowRight size={15} />
        </Link>
      </div>
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
        {f.posts.map((p) => (
          <Link key={p.id} to={`/feed#p${p.id}`} className="group relative aspect-[9/14] w-40 shrink-0 snap-start overflow-hidden rounded-2xl ring-1 ring-white/10 md:w-52" style={{ backgroundColor: p.color }}>
            <Layers p={p} className="group-hover:scale-105" />
            <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
            {p.kind !== 'image' && (
              <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/55">
                <Play size={12} fill="white" />
              </span>
            )}
            <span className="absolute inset-x-2.5 bottom-2.5 line-clamp-2 font-cond text-xs font-bold uppercase leading-tight tracking-wide">{p.caption ?? (p.author ? `📸 ${p.author}` : 'Les tribunes')}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

