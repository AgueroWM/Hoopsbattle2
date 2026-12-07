import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Info } from 'lucide-react';

export function Head({ eyebrow, title, children, right }: { eyebrow: string; title: string; children?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="mt-1 font-display text-4xl md:text-6xl">{title}</h1>
        {children && <div className="mt-3 text-sm text-chalk/65 md:text-base">{children}</div>}
      </div>
      {right}
    </div>
  );
}

/** Encadré d'explication : « à quoi ça sert, qui le voit, quand le remplir ». */
export function Help({ title = 'Comment ça marche', children }: { title?: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl bg-navy/15 p-4 text-sm ring-1 ring-navy-bright/25">
      <div className="mb-1 flex items-center gap-2 font-cond text-xs font-bold uppercase tracking-[0.2em] text-navy-bright">
        <Info size={14} /> {title}
      </div>
      <div className="space-y-1.5 text-chalk/75">{children}</div>
    </div>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl bg-white/[0.035] p-5 ring-1 ring-white/10 md:p-6 ${className}`}>{children}</div>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <div className="mb-1.5 font-cond text-xs font-bold uppercase tracking-[0.18em] text-chalk/55">{label}</div>
      {children}
      {hint && <div className="mt-1 text-xs text-chalk/40">{hint}</div>}
    </label>
  );
}

export const inputCls = 'w-full rounded-xl bg-white/[0.06] px-3.5 py-2.5 text-sm text-chalk outline-none ring-1 ring-white/10 transition placeholder:text-chalk/30 focus:bg-white/[0.09] focus:ring-amber [color-scheme:dark]';

export function useToast() {
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const show = (text: string, ok = true) => {
    setMsg({ text, ok });
    window.setTimeout(() => setMsg(null), ok ? 2600 : 6000);
  };
  const node = (
    <AnimatePresence>
      {msg && (
        <motion.div
          className={`fixed bottom-6 left-1/2 z-[200] -translate-x-1/2 rounded-full px-5 py-3 font-cond text-sm font-bold uppercase tracking-wider shadow-2xl ${msg.ok ? 'bg-win text-ink' : 'bg-crimson text-white'}`}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
        >
          {msg.text}
        </motion.div>
      )}
    </AnimatePresence>
  );
  return { show, node };
}

export const PALETTE = ['#e0185a', '#f7a823', '#2f6bff', '#29d391', '#a855f7', '#ff6b35', '#14b8a6', '#facc15', '#ec4899', '#60a5fa', '#ef4444', '#f4f1ea'];

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {PALETTE.map((c) => (
        <button key={c} type="button" onClick={() => onChange(c)} className={`h-8 w-8 rounded-full ring-2 transition ${value.toLowerCase() === c ? 'scale-110 ring-chalk' : 'ring-transparent hover:scale-105'}`} style={{ background: c }} aria-label={c} />
      ))}
      <label className="relative h-8 w-8 cursor-pointer overflow-hidden rounded-full bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)] ring-1 ring-white/20" title="Autre couleur">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
      <code className="ml-1 text-xs text-chalk/50">{value}</code>
    </div>
  );
}

/** Pastille d'état pour la liste de préparation. */
export function Status({ state }: { state: 'ok' | 'todo' | 'partial' | 'info' }) {
  const map = { ok: 'bg-win text-ink', todo: 'bg-crimson/20 text-crimson-hot ring-1 ring-crimson/40', partial: 'bg-amber/20 text-amber ring-1 ring-amber/40', info: 'bg-white/10 text-chalk/60' };
  const label = { ok: 'Prêt', todo: 'À faire', partial: 'En cours', info: 'Info' };
  return <span className={`rounded-full px-2.5 py-0.5 font-cond text-[11px] font-extrabold uppercase tracking-wider ${map[state]}`}>{label[state]}</span>;
}
