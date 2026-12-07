import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { useMatchPlays, useTournament } from '../data/store';
import { EVENT } from '../config/event';
import { pickMatch, useBigPlay, useReplay, BIG_LABEL } from '../lib/live';
import { ScoreBug } from '../components/Broadcast';
import { Avatar } from '../components/ui';

/**
 * Incrustation pour la diffusion YouTube (source navigateur OBS, 1920×1080, fond transparent).
 *   hoopscg.com/overlay                → match en cours automatiquement
 *   hoopscg.com/overlay?match=42       → match précis
 *   hoopscg.com/overlay?demo=1         → rejoue la finale (pour régler OBS)
 *   &logo=0  masque le logo en haut à droite · &pos=top  bandeau en haut
 */
export default function Overlay() {
  const { t } = useTournament();
  const [q] = useSearchParams();
  const demo = q.has('demo');
  const replay = useReplay(t!, demo, { loop: true });
  const tt = demo ? replay.view : t!;
  const { match } = demo && replay.match ? { match: tt.matches.find((m) => m.id === replay.match!.id)! } : pickMatch(tt, Number(q.get('match')) || null);
  useMatchPlays(demo ? null : match?.id);
  const plays = useMemo(() => (match ? tt.plays.filter((p) => p.matchId === match.id) : []), [tt, match]);
  const big = useBigPlay(plays, demo, 4200);
  const top = q.get('pos') === 'top';

  // page transparente pour OBS
  useEffect(() => {
    const els = [document.documentElement, document.body];
    const prev = els.map((e) => e.style.background);
    els.forEach((e) => (e.style.background = 'transparent'));
    return () => els.forEach((e, i) => (e.style.background = prev[i]));
  }, []);

  const bigPlayer = big?.playerId ? tt.players.get(big.playerId) : null;
  const bigTeam = big?.teamId ? tt.teams.get(big.teamId) : null;
  const bigLine = big && match ? tt.stats.find((s) => s.matchId === match.id && s.playerId === big.playerId) : null;

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden text-chalk">
      {q.get('logo') !== '0' && (
        <div className="absolute right-[48px] top-[40px] flex items-center gap-3 rounded-full bg-ink/70 py-2 pl-2 pr-5 ring-1 ring-white/10 backdrop-blur">
          <img src="/brand/logo-badge.webp" alt="" className="h-11 w-11 rounded-full bg-white object-contain" />
          <span className="font-display text-[26px] leading-none tracking-wide">
            HOOPS <span className="text-crimson">BATTLE</span>
            <span className="ml-2 font-cond text-[15px] font-bold tracking-[0.25em] text-amber">ÉD. {EVENT.editions[EVENT.currentEdition].roman}</span>
          </span>
          {demo && <span className="ml-2 rounded bg-amber px-2 py-0.5 font-cond text-xs font-extrabold text-ink">DÉMO</span>}
        </div>
      )}

      {match && (match.status !== 'scheduled' || demo) && (
        <div className={`absolute left-[56px] ${top ? 'top-[40px]' : 'bottom-[52px]'}`}>
          {/* action marquante : bandeau bas de l'écran, au-dessus du score */}
          <AnimatePresence>
            {big && (
              <motion.div
                key={big.id}
                className={`absolute left-0 ${top ? 'top-[110px]' : 'bottom-[96px]'} flex items-stretch overflow-hidden rounded-xl shadow-2xl`}
                initial={{ x: -700, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: -700, opacity: 0 }}
                transition={{ type: 'spring', damping: 24, stiffness: 180 }}
              >
                <div className="grid place-items-center bg-gradient-to-br from-crimson to-amber px-6 font-display text-[44px] leading-none text-white">{BIG_LABEL[big.kind]}</div>
                <div className="flex items-center gap-4 bg-ink/95 py-3 pl-4 pr-7">
                  <Avatar src={bigPlayer?.avatar} name={bigPlayer?.name ?? ''} size={64} color={bigTeam?.color} />
                  <div>
                    <div className="font-display text-[30px] leading-none">
                      {bigPlayer?.name ?? bigTeam?.name} {bigPlayer?.number !== null && bigPlayer?.number !== undefined && <span className="text-amber">#{bigPlayer.number}</span>}
                    </div>
                    {bigLine && (
                      <div className="mt-1 font-cond text-[18px] font-bold uppercase tracking-widest text-chalk/70">
                        {bigLine.pts} pts · {bigLine.reb} reb · {bigLine.fg3m} à 3 pts ce match
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <ScoreBug t={tt} m={match} className="text-[34px]" />
        </div>
      )}
    </div>
  );
}
