import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Flame, X } from 'lucide-react';
import { dunkEngine, roundLabel, secondsLeft, useDunk } from '../lib/dunk';
import { useTournament } from '../data/store';
import { vibrate } from '../lib/perf';
import { DunkerFace, SlamName, VotePad, dunkerOf, useDunkVote } from './Dunk';
import { isBare } from './Nav';

/** Pendant le concours, sur toutes les pages publiques :
 *  - un dunkeur est annoncé → une pastille « au dunk »
 *  - le vote s'ouvre → une fenêtre monte du bas avec le dunkeur et les notes : on vote sans changer de page
 *  (« Plus tard » la replie en pastille ; après le vote, elle se referme toute seule) */
export function DunkAlert() {
  const { pathname } = useLocation();
  const { t } = useTournament();
  const engine = useMemo(() => dunkEngine(), []);
  // temps réel d'abord ; relecture lente seulement (toutes les pages l'ont)
  const d = useDunk(engine, { poll: 60000, pollUnlinked: 20000 });
  const p = d.running;
  const left = secondsLeft(p, d.now());
  const open = p?.status === 'vote' && left > 0;
  const where = !pathname.startsWith('/slam-dunk') && !isBare(pathname);
  const v = useDunkVote(engine, open ? p : null, open);
  const [folded, setFolded] = useState<number | null>(null);
  const [thanks, setThanks] = useState<number | null>(null);
  // juste après un vote donné ICI : « Merci » 2,5 s, puis la fenêtre se replie
  const voteHere = async (n: number) => {
    if (!p) return;
    const id = p.id;
    await v.vote(n);
    if (engine.myNote(id) === null) return;
    setThanks(id);
    window.setTimeout(() => setFolded(id), 2500);
  };
  // le vote s'ouvre : petite vibration pour ceux qui ont le téléphone en main
  const opened = open ? p!.id : null;
  useEffect(() => {
    if (opened !== null && where) vibrate([60, 40, 60]);
  }, [opened, where]);

  const sheet = where && open && !!p && folded !== p.id && (v.mine === null || thanks === p.id);
  const pill = where && !!p && (open || p.status === 'annonce') && !sheet;
  const who = p ? dunkerOf(t, p) : null;

  return (
    <>
      <AnimatePresence>
        {sheet && p && who && (
          <motion.div key="sheet" className="fixed inset-0 z-[80] flex items-end justify-center md:items-end md:justify-end md:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button className="absolute inset-0 bg-black/45 backdrop-blur-[2px] md:bg-transparent md:backdrop-blur-0" aria-label="Plus tard" onClick={() => setFolded(p.id)} />
            <motion.div
              role="dialog"
              aria-label={`Slam dunk : noter ${who.name}`}
              className="relative w-full max-w-md overflow-hidden rounded-t-[2rem] bg-night p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] ring-1 ring-ember/40 shadow-[0_-20px_80px_-20px_rgba(255,90,40,0.55)] md:rounded-[2rem] md:pb-5"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '110%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 260 }}
            >
              <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-50 blur-3xl" style={{ background: who.team?.color ?? '#ff7a1f' }} />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-crimson via-ember to-amber" />
              <div className="relative flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-cond text-xs font-extrabold uppercase tracking-[0.22em] text-ember-hot">
                  <Flame size={16} className="animate-pulse" /> Slam dunk · vote ouvert
                </span>
                <span className="flex items-center gap-2">
                  <span className={`grid h-9 min-w-9 place-items-center rounded-full px-2 font-display text-xl tabular-nums ${left <= 5 ? 'bg-crimson text-white' : 'bg-white/10'}`}>{Math.ceil(left)}</span>
                  <button onClick={() => setFolded(p.id)} className="grid h-9 w-9 place-items-center rounded-full bg-white/10" aria-label="Plus tard">
                    <X size={16} />
                  </button>
                </span>
              </div>
              <div className="relative mt-4 flex items-center gap-4">
                <div className="text-[9px]">
                  <DunkerFace {...who} />
                </div>
                <div className="min-w-0">
                  <div className="font-cond text-xs font-bold uppercase tracking-[0.25em] text-chalk/50">{roundLabel(p.round)} · au dunk</div>
                  <SlamName name={who.name} className="truncate font-display text-4xl leading-[0.9]" />
                  {who.team && <div className="mt-0.5 font-cond text-sm font-bold uppercase tracking-wider text-chalk/60">{who.team.name}</div>}
                </div>
              </div>
              <div className="relative mt-4">
                {v.mine === null ? (
                  <>
                    <div className="mb-2 font-display text-2xl leading-none">Tu es le 5e juge : ta note ?</div>
                    <VotePad onVote={(n) => void voteHere(n)} sending={v.sending} compact />
                    {v.err && <p className="mt-2 text-sm text-crimson-hot">{v.err}</p>}
                  </>
                ) : (
                  <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-3 rounded-2xl bg-win/12 p-4 ring-1 ring-win/40">
                    <span className="grid h-11 w-11 place-items-center rounded-full bg-win text-ink">
                      <Check size={24} strokeWidth={3} />
                    </span>
                    <div>
                      <div className="font-display text-3xl leading-none">{v.mine > 0 ? `Ta note : ${v.mine}` : 'Vote enregistré'}</div>
                      <Link to="/slam-dunk" className="mt-1 inline-flex items-center gap-1 font-cond text-xs font-bold uppercase tracking-wider text-ember-hot">
                        Suivre le concours →
                      </Link>
                    </div>
                  </motion.div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {pill && p && (
          <motion.div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-[60] flex justify-center px-3 md:bottom-6" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 30 }}>
            {open && v.mine === null ? (
              <button onClick={() => setFolded(null)} className="flex items-center gap-3 rounded-full bg-gradient-to-r from-crimson to-ember py-2 pl-3 pr-2 shadow-[0_12px_40px_-8px_rgba(255,90,40,0.8)] ring-1 ring-ember-hot">
                <Flame size={20} className="animate-pulse" />
                <span className="font-cond text-sm font-extrabold uppercase tracking-wider">Slam dunk · vote ouvert {Math.ceil(left)} s</span>
                <span className="rounded-full bg-ink px-3 py-1 font-cond text-xs font-extrabold uppercase tracking-wider text-amber">Noter</span>
              </button>
            ) : (
              <Link to="/slam-dunk" className="flex items-center gap-3 rounded-full bg-gradient-to-r from-crimson to-ember py-2 pl-3 pr-2 shadow-[0_12px_40px_-8px_rgba(255,90,40,0.8)] ring-1 ring-ember-hot">
                <Flame size={20} className={open ? 'animate-pulse' : ''} />
                <span className="font-cond text-sm font-extrabold uppercase tracking-wider">Slam dunk · {open ? `vote ouvert ${Math.ceil(left)} s` : `${who?.name ?? roundLabel(p.round)} au dunk`}</span>
                <span className="rounded-full bg-ink px-3 py-1 font-cond text-xs font-extrabold uppercase tracking-wider text-amber">Suivre</span>
              </Link>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** Sur la page Live : le concours, s'il a commencé. */
export function DunkCta() {
  const engine = useMemo(() => dunkEngine(), []);
  const d = useDunk(engine, { poll: 60000, pollUnlinked: 20000 });
  if (d.state !== 'ready' || !d.current) return null;
  const p = d.running;
  const open = p?.status === 'vote' && secondsLeft(p, d.now()) > 0;
  return (
    <Link to="/slam-dunk" className={`panel flex items-center gap-3 p-4 ring-1 transition hover:bg-white/[0.06] ${open ? 'ring-crimson' : 'ring-white/10'}`}>
      <span className={`grid h-11 w-11 place-items-center rounded-full ${open ? 'animate-pulse bg-crimson' : 'bg-white/10'}`}>
        <Flame size={20} />
      </span>
      <div>
        <div className="font-display text-2xl leading-none">Slam dunk</div>
        <div className="mt-0.5 font-cond text-xs font-bold uppercase tracking-wider text-chalk/60">{open ? 'Vote ouvert : note ce dunk' : p ? 'Passage en cours' : 'Résultats et classement'}</div>
      </div>
    </Link>
  );
}
