import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Camera, Check, X } from 'lucide-react';
import { photoMessage, sendPhoto, usePhotos, type Photo } from '../lib/photos';
import { essai } from '../lib/essai';
import { vibrate } from '../lib/perf';

/* Les photos des tribunes, côté public : envoyer la sienne, voir celles validées. */

export function PhotoSend({ matchId, compact = false }: { matchId: number; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState(() => localStorage.getItem('hb_photo_nom') ?? '');
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const pick = (f: File | undefined) => {
    if (!f) return;
    setErr(null);
    setState('idle');
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };
  const close = () => {
    setFile(null);
    setPreview(null);
    setState('idle');
    if (input.current) input.current.value = '';
  };
  const send = async () => {
    if (!file || state === 'sending') return;
    setState('sending');
    setErr(null);
    try {
      localStorage.setItem('hb_photo_nom', name.trim());
    } catch {
      /* rien */
    }
    const r = await sendPhoto(matchId, file, name);
    if (r.ok) {
      vibrate([30, 60, 30]);
      setState('done');
    } else {
      setState('idle');
      setErr(photoMessage(r.code));
    }
  };

  return (
    <>
      <button onClick={() => input.current?.click()} className={compact ? 'btn btn-ghost !py-2.5 text-sm' : 'panel flex w-full items-center gap-3 p-4 text-left ring-1 ring-white/10 transition hover:bg-white/[0.06]'}>
        {compact ? (
          <>
            <Camera size={16} /> Envoyer ma photo
          </>
        ) : (
          <>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-amber text-ink">
              <Camera size={20} />
            </span>
            <span>
              <span className="block font-display text-2xl leading-none">Ta photo des tribunes</span>
              <span className="mt-0.5 block font-cond text-xs font-bold uppercase tracking-wider text-chalk/60">Elle peut passer sur l’écran géant</span>
            </span>
          </>
        )}
      </button>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />

      {createPortal(
        <AnimatePresence>
          {preview && (
            <motion.div className="fixed inset-0 z-[120] flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
              <motion.div className="w-full max-w-md overflow-hidden rounded-3xl bg-night ring-1 ring-white/10" initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Envoyer ma photo">
                <div className="relative">
                  <img src={preview} alt="" className="max-h-[55vh] w-full object-cover" />
                  <button onClick={close} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/60" aria-label="Fermer">
                    <X size={18} />
                  </button>
                </div>
                <div className="space-y-3 p-5">
                  {state === 'done' ? (
                    <div className="flex items-center gap-3">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-win text-ink">
                        <Check size={22} strokeWidth={3} />
                      </span>
                      <div>
                        <div className="font-display text-2xl leading-none">Merci !</div>
                        <p className="mt-1 text-sm text-chalk/65">{essai() ? 'Mode essai : ta photo attend dans l’espace organisation, section Photos.' : 'Ta photo apparaîtra dès que l’organisation l’aura validée.'}</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} placeholder="Ton prénom (facultatif)" aria-label="Ton prénom" className="w-full rounded-xl bg-white/[0.06] px-3.5 py-3 text-sm outline-none ring-1 ring-white/10 focus:ring-amber" />
                      {err && <p className="text-sm text-crimson-hot">{err}</p>}
                      <button onClick={() => void send()} disabled={state === 'sending'} className="btn btn-primary w-full !py-3.5">
                        {state === 'sending' ? 'Envoi…' : 'Envoyer la photo'}
                      </button>
                      <p className="text-center text-[11px] text-chalk/40">Visible après validation par l’organisation.</p>
                    </>
                  )}
                  {state === 'done' && (
                    <button onClick={close} className="btn btn-ghost w-full !py-2.5 text-sm">
                      Fermer
                    </button>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

/** Le mur des photos validées d'un match. Rien du tout s'il n'y en a pas. */
export function PhotoWall({ matchId, title = 'Les tribunes' }: { matchId: number; title?: string }) {
  const { photos } = usePhotos({ matchId, limit: 30 });
  const [open, setOpen] = useState<Photo | null>(null);
  if (!photos.length) return null;
  return (
    <section>
      <div className="eyebrow mb-3">
        {title} · {photos.length} photo{photos.length > 1 ? 's' : ''}
      </div>
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
        {photos.map((p) => (
          <button key={p.id} onClick={() => setOpen(p)} className="group relative aspect-square overflow-hidden rounded-xl bg-white/5">
            <img src={p.url} alt={p.name ? `Photo de ${p.name}` : 'Photo des tribunes'} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
          </button>
        ))}
      </div>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div className="fixed inset-0 z-[120] grid place-items-center bg-black/90 p-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(null)}>
              <motion.img src={open.url} alt="" className="max-h-[85vh] max-w-full rounded-2xl object-contain" initial={{ scale: 0.94 }} animate={{ scale: 1 }} />
              {open.name && <div className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-4 py-1.5 font-cond text-sm font-bold uppercase tracking-wider">📸 {open.name}</div>}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </section>
  );
}
