import { motion } from 'motion/react';
import type { Team } from '../data/types';
import { TeamLogo } from './ui';

/**
 * « La Révélation » : l'entrée d'une équipe, façon draft NBA.
 * Tout est en em : la taille dépend du font-size du parent (écran géant, carte, page).
 *  0,0 s  un rideau de la couleur de l'équipe balaie l'écran
 *  0,5 s  le logo tombe, onde de choc
 *  0,8 s  le nom claque lettre par lettre, le code géant passe derrière
 */
export function TeamReveal({ team, label = 'Nouvelle équipe', sub, className = '' }: { team: Team; label?: string; sub?: string; className?: string }) {
  const color = team.color || '#e0185a';
  return (
    <div className={`relative h-full w-full overflow-hidden ${className}`}>
      {/* rideau couleur */}
      <motion.div
        className="absolute inset-0"
        style={{ background: `linear-gradient(115deg, ${color} 0%, ${color}cc 40%, #05070f 100%)` }}
        initial={{ clipPath: 'polygon(0 0, 0 0, 0 100%, 0 100%)' }}
        animate={{ clipPath: ['polygon(0 0, 0 0, 0 100%, 0 100%)', 'polygon(0 0, 120% 0, 100% 100%, 0 100%)', 'polygon(0 0, 120% 0, 100% 100%, 0 100%)'] }}
        transition={{ duration: 0.7, ease: [0.7, 0, 0.2, 1], times: [0, 0.8, 1] }}
      />
      <motion.div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,transparent_20%,rgba(5,7,15,0.85)_75%)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.8 }} />
      <div className="grain absolute inset-0" />

      {/* code géant en fond */}
      <motion.div
        className="pointer-events-none absolute inset-0 flex items-center justify-center font-display leading-none text-transparent"
        style={{ fontSize: '30em', WebkitTextStroke: '0.006em rgba(255,255,255,0.18)' }}
        initial={{ opacity: 0, scale: 1.3, x: '8%' }}
        animate={{ opacity: 1, scale: 1, x: '0%' }}
        transition={{ delay: 0.75, duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
      >
        {team.short}
      </motion.div>

      <div className="relative flex h-full flex-col items-center justify-center text-center">
        <motion.div className="relative" initial={{ y: '-60%', scale: 0.4, opacity: 0 }} animate={{ y: '0%', scale: 1, opacity: 1 }} transition={{ delay: 0.45, type: 'spring', damping: 11, stiffness: 140 }}>
          <motion.div
            className="absolute inset-0 rounded-full"
            style={{ boxShadow: `0 0 0 0.3em ${color}` }}
            initial={{ scale: 1, opacity: 0.9 }}
            animate={{ scale: 2.4, opacity: 0 }}
            transition={{ delay: 0.62, duration: 1, ease: 'easeOut' }}
          />
          <TeamLogo team={team} em={16} className="ring-[0.4em] ring-white/90 shadow-[0_2em_6em_-1em_rgba(0,0,0,0.8)]" />
        </motion.div>
        <motion.div className="mt-[2.4em] font-cond text-[1.6em] font-extrabold uppercase tracking-[0.5em] text-amber" initial={{ opacity: 0, letterSpacing: '1.2em' }} animate={{ opacity: 1, letterSpacing: '0.5em' }} transition={{ delay: 0.8, duration: 0.9 }}>
          {label}
        </motion.div>
        <div className="mt-[0.2em] flex flex-wrap justify-center font-display text-[8.5em] leading-[0.9]">
          {team.name.split('').map((ch, i) => (
            <motion.span
              key={i}
              className="inline-block whitespace-pre [text-shadow:0_0.06em_0.3em_rgba(0,0,0,0.6)]"
              initial={{ opacity: 0, y: '30%', scale: 1.6, filter: 'blur(0.1em)' }}
              animate={{ opacity: 1, y: '0%', scale: 1, filter: 'blur(0em)' }}
              transition={{ delay: 0.9 + i * 0.04, duration: 0.4, ease: [0.2, 0.9, 0.1, 1] }}
            >
              {ch}
            </motion.span>
          ))}
        </div>
        {sub && (
          <motion.div className="mt-[1em] font-cond text-[1.8em] font-bold uppercase tracking-[0.25em] text-chalk/70" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.5 }}>
            {sub}
          </motion.div>
        )}
      </div>
    </div>
  );
}
