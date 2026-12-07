import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { usePhotos } from '../lib/photos';
import { prettyUrl, publicUrl } from '../lib/live';
import { QrCode } from './Broadcast';

/* L'écran géant en mode « Photos » : les photos validées du public défilent (1em = 1 % de la largeur). */
export default function PhotoScreen() {
  const { photos } = usePhotos({ limit: 30, poll: 15000 });
  const [i, setI] = useState(0);
  useEffect(() => {
    if (photos.length < 2) return;
    const iv = window.setInterval(() => setI((x) => x + 1), 6500);
    return () => clearInterval(iv);
  }, [photos.length]);
  const p = photos.length ? photos[i % photos.length] : null;

  return (
    <div className="absolute inset-0">
      <AnimatePresence>
        {p && (
          <motion.div key={p.id + i} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.2 }}>
            {/* fond flouté de la même photo, puis la photo en grand par-dessus */}
            <img src={p.url} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-[3em]" />
            <motion.img src={p.url} alt="" className="absolute inset-x-0 top-[11%] mx-auto h-[70%] w-auto max-w-[80%] rounded-[1.2em] object-cover shadow-[0_2em_6em_-1em_rgba(0,0,0,0.9)] ring-1 ring-white/15" initial={{ scale: 1 }} animate={{ scale: 1.05 }} transition={{ duration: 7, ease: 'linear' }} />
            {p.name && <div className="absolute bottom-[3em] left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-[1.4em] py-[0.5em] font-cond text-[2em] font-extrabold uppercase tracking-widest">📸 {p.name}</div>}
          </motion.div>
        )}
      </AnimatePresence>

      {!p && (
        <div className="absolute inset-0 flex flex-col items-start justify-center px-[6em] pt-[4em]">
          <div className="font-cond text-[2.2em] font-extrabold uppercase tracking-[0.45em] text-amber">Les tribunes à l’écran</div>
          <div className="mt-[0.2em] font-display text-[10em] leading-[0.85]">
            ENVOIE
            <br />
            <span className="text-crimson">TA PHOTO</span>
          </div>
        </div>
      )}

      <div className="absolute bottom-[3em] right-[3em] flex items-center gap-[1em] rounded-[1.2em] bg-ink/85 p-[1em] ring-1 ring-white/10 backdrop-blur">
        <QrCode value={publicUrl('/live')} size={0} className="!h-[9em] !w-[9em] !rounded-[0.7em] !p-[0.5em]" />
        <div>
          <div className="font-display text-[2.2em] leading-none text-amber">Ta photo ici</div>
          <div className="mt-[0.3em] font-cond text-[1.3em] font-bold uppercase tracking-wide text-chalk/75">Scanne · Live · Envoyer</div>
          <div className="mt-[0.3em] font-cond text-[1.1em] font-bold tracking-wider text-chalk/45">{prettyUrl('/live')}</div>
        </div>
      </div>
    </div>
  );
}
