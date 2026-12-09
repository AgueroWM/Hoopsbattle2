import { motion } from 'motion/react';
import { EVENT } from '../config/event';

/** Titre commun aux intros et à l'accueil. Tailles en cqw : il s'adapte au cadre (plein écran, colonne ou vignette du Labo).
 *  BATTLE n'est pas d'un seul orange : une vague de lumière traverse ses lettres, de l'orange brûlé à l'orange doré. */
export function IntroTitle({ show, slam = true, className = '', align = 'center', h1 = false }: { show: boolean; slam?: boolean; className?: string; align?: 'center' | 'left'; h1?: boolean }) {
  const ed = EVENT.editions[EVENT.currentEdition];
  if (!show) return null;
  const left = align === 'left';
  const Words = h1 ? 'h1' : 'div';
  return (
    <div className={`pointer-events-none flex flex-col ${left ? 'items-start text-left' : 'items-center text-center'} ${className}`}>
      <motion.div
        className="font-cond font-bold uppercase text-amber"
        style={{ fontSize: 'min(2.6cqw, 1.05rem)', letterSpacing: '0.42em' }}
        initial={{ opacity: 0, letterSpacing: '0.9em' }}
        animate={{ opacity: 1, letterSpacing: '0.42em' }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      >
        {EVENT.city} · {ed.label}
      </motion.div>
      <Words className={`mt-[0.35em] flex flex-wrap items-baseline gap-x-[0.22em] font-display leading-[0.84] ${left ? 'justify-start' : 'justify-center'}`} style={{ fontSize: 'min(17cqw, 10.5rem)' }}>
        {['HOOPS', 'BATTLE'].map((w, wi) => (
          <span key={w} className={`flex ${wi === 1 ? 'text-flame' : 'text-chalk'}`}>
            {w.split('').map((ch, i) => (
              <motion.span
                key={i}
                className={`inline-block [text-shadow:0_0.08em_0.5em_rgba(0,0,0,0.65)] ${wi === 1 ? 'hb-ember' : ''}`}
                style={wi === 1 ? { animationDelay: `${1.2 + i * 0.16}s` } : undefined}
                initial={slam ? { opacity: 0, scale: 1.9, filter: 'blur(12px)' } : { opacity: 0, y: '40%' }}
                animate={slam ? { opacity: 1, scale: 1, filter: 'blur(0px)' } : { opacity: 1, y: '0%' }}
                transition={{ delay: (wi * 5 + i) * 0.035, duration: 0.42, ease: [0.2, 0.9, 0.1, 1] }}
              >
                {ch}
              </motion.span>
            ))}
            {wi === 0 ? ' ' : null}
          </span>
        ))}
      </Words>
      <motion.div
        className="mt-[0.9em] font-cond font-bold uppercase tracking-[0.3em] text-chalk/85"
        style={{ fontSize: 'min(3cqw, 1.35rem)' }}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.55, duration: 0.6 }}
      >
        {EVENT.tagline}
      </motion.div>
    </div>
  );
}
