import { Link, useLocation } from 'react-router';
import { ChevronRight } from 'lucide-react';
import type { Match, Tournament } from '../data/types';
import { fmtTime, matchTag, sourceLabel } from '../lib/format';
import { winnerOf } from '../lib/stats';
import { LiveBadge, TeamLogo } from './ui';

export function MatchRow({ t, m, compact = false }: { t: Tournament; m: Match; compact?: boolean }) {
  const location = useLocation();
  const a = t.teams.get(m.teamA ?? -1);
  const b = t.teams.get(m.teamB ?? -1);
  const w = winnerOf(m);
  const side = (team: typeof a, score: number, isW: boolean, right = false) => (
    <div className={`flex min-w-0 flex-1 items-center gap-2 ${right ? '@min-[32rem]:flex-row-reverse @min-[32rem]:text-right' : ''}`}>
      <TeamLogo team={team} size={compact ? 32 : 44} />
      <span className={`min-w-0 break-words text-left font-cond leading-tight font-extrabold uppercase ${compact ? 'text-sm' : 'text-base md:text-xl'} ${m.status === 'finished' && !isW ? 'text-chalk/65' : ''}`}>{team?.name ?? sourceLabel(right ? m.sourceB : m.sourceA) ?? 'À déterminer'}</span>
      {m.status !== 'scheduled' && <span className={`stat-num ml-auto shrink-0 ${right ? '@min-[32rem]:ml-0 @min-[32rem]:mr-auto' : ''} ${compact ? 'text-2xl' : 'text-3xl md:text-4xl'} ${isW ? 'text-chalk' : 'text-chalk/65'}`}>{score}</span>}
    </div>
  );
  return (
    <Link state={location.pathname === '/matchs' ? { matchesSearch: location.search } : undefined} to={m.status === 'live' ? `/live/${m.id}` : `/match/${m.id}`} className={`@container group panel block min-w-0 transition-colors hover:bg-white/[0.07] ${compact ? 'p-3' : 'p-4 md:p-5'} ${m.status === 'live' ? 'hb-ring hb-ring-fast ring-1 ring-flame/60' : ''}`}>
      <div className="grid gap-2 @min-[32rem]:flex @min-[32rem]:items-center @min-[32rem]:gap-3">
        {side(a, m.scoreA, w !== null && w === m.teamA)}
        <div className="order-first flex shrink-0 items-center gap-2 @min-[32rem]:order-none @min-[32rem]:w-20 @min-[32rem]:flex-col @min-[32rem]:gap-0">
          {m.status === 'live' ? <LiveBadge className="!px-2 !text-[10px]" /> : m.status === 'finished' ? <span className="font-cond text-[11px] font-bold uppercase tracking-widest text-chalk/65">Terminé</span> : <span className="stat-num text-xl text-amber md:text-2xl">{fmtTime(m.start)}</span>}
          {m.round && <span className="mt-1 font-cond text-[10px] font-bold uppercase tracking-widest text-amber">{matchTag(m)}</span>}
        </div>
        {side(b, m.scoreB, w !== null && w === m.teamB, true)}
        <ChevronRight size={18} className="hidden shrink-0 text-chalk/30 transition group-hover:translate-x-1 group-hover:text-chalk @min-[32rem]:block" />
      </div>
    </Link>
  );
}
