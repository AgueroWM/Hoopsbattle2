import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Download, Link2, Share2, X, MessageCircle, Check } from 'lucide-react';
import { copyLink, downloadBlob, shareImage, whatsappLink, type CardFormat } from '../lib/share';
import { vibrate } from '../lib/perf';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  render: (f: CardFormat) => Promise<Blob>;
  filename: string;
  text: string;
  url: string;
}

export default function ShareSheet({ open, onClose, title, render, filename, text, url }: Props) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const [format, setFormat] = useState<CardFormat>('story');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setBlob(null);
    setPreview(null);
    setFailed(false);
    render(format).then((b) => {
      if (!alive) return;
      setBlob(b);
      setPreview(URL.createObjectURL(b));
    }).catch(() => {
      if (alive) setFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [open, format, render, attempt]);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement;
    const previousOverflow = document.documentElement.style.overflow;
    closeButton.current?.focus({ preventScroll: true });
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = previousOverflow;
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open]);

  const flash = (s: string) => {
    setStatus(s);
    setTimeout(() => setStatus(null), 2200);
  };

  const doShare = async () => {
    if (!blob) return;
    vibrate(20);
    const r = await shareImage(blob, `${filename}-${format}.png`, text, url);
    if (r === 'downloaded') flash('Image téléchargée : publie-la en story 📲');
    if (r === 'shared') flash('Envoyé 🔥');
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/80 backdrop-blur-md md:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className="relative flex max-h-[94dvh] w-full max-w-md flex-col overflow-y-auto rounded-t-[2rem] border border-white/10 bg-night md:rounded-[2rem]"
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: 'spring', damping: 26, stiffness: 260 }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
              if (e.key !== 'Tab') return;
              const items = e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]');
              const first = items[0], last = items[items.length - 1];
              if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
              if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
            }}
            role="dialog"
            aria-modal="true"
            aria-label={title}
          >
            <div className="flex items-center justify-between px-5 pb-3 pt-5">
              <div>
                <div className="eyebrow">Partager</div>
                <div className="font-display text-2xl">{title}</div>
              </div>
              <button ref={closeButton} onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full bg-white/10 hover:bg-white/20" aria-label="Fermer">
                <X size={18} />
              </button>
            </div>
            <div className="flex gap-2 px-5">
              {(['story', 'post'] as CardFormat[]).map((f) => (
                <button key={f} onClick={() => setFormat(f)} aria-pressed={format === f} className={`flex-1 rounded-full py-2 font-cond text-sm font-bold uppercase tracking-wider ${format === f ? 'bg-chalk text-ink' : 'bg-white/5 text-chalk/60'}`}>
                  {f === 'story' ? 'Story 9:16' : 'Post 4:5'}
                </button>
              ))}
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center p-5">
              {preview ? (
                <motion.img key={preview} src={preview} alt="Aperçu de la carte" className={`max-h-[min(52dvh,calc(94dvh-17rem))] max-w-full object-contain rounded-2xl shadow-[0_30px_60px_-20px_black] ring-1 ring-white/10 ${format === 'story' ? 'aspect-[9/16]' : 'aspect-[4/5]'}`} initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} />
              ) : failed ? (
                <div className="py-4 text-center">
                  <p role="status" className="text-sm text-chalk/80">L’image n’a pas pu être créée. Le lien reste disponible.</p>
                  <button onClick={() => setAttempt((n) => n + 1)} className="btn btn-ghost mt-3">Réessayer</button>
                </div>
              ) : (
                <div role="status" aria-label="Création de la carte" className={`flex max-h-[min(52dvh,calc(94dvh-17rem))] w-48 items-center justify-center rounded-2xl bg-white/5 ${format === 'story' ? 'aspect-[9/16]' : 'aspect-[4/5]'}`}>
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-amber" />
                </div>
              )}
            </div>
            <div className="grid grid-cols-4 gap-2 border-t border-white/10 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <button disabled={!blob} onClick={doShare} className="btn btn-primary col-span-4 !py-3.5 disabled:opacity-50">
                <Share2 size={18} /> Partager la carte
              </button>
              <a href={whatsappLink(text, url)} target="_blank" rel="noreferrer" className="btn btn-ghost col-span-2 !px-2 !py-2.5 text-xs">
                <MessageCircle size={16} /> WhatsApp
              </a>
              <button disabled={!blob} onClick={() => blob && (downloadBlob(blob, `${filename}-${format}.png`), flash('Image enregistrée ✅'))} className="btn btn-ghost !px-2 !py-2.5 text-xs" aria-label="Télécharger">
                <Download size={16} />
              </button>
              <button onClick={async () => flash((await copyLink(url)) ? 'Lien copié ✅' : 'Copie impossible')} className="btn btn-ghost !px-2 !py-2.5 text-xs" aria-label="Copier le lien">
                <Link2 size={16} />
              </button>
            </div>
            <AnimatePresence>
              {status && (
                <motion.div role="status" className="absolute inset-x-0 top-4 mx-auto flex w-fit items-center gap-2 rounded-full bg-win px-4 py-2 font-cond text-sm font-bold uppercase text-ink" initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }}>
                  <Check size={16} /> {status}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
