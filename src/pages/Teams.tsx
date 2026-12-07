import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Trophy } from 'lucide-react';
import { useTournament } from '../data/store';
import { championOf, teamRecords } from '../lib/stats';
import { EVENT } from '../config/event';
import { edition, editionTeamIds } from '../lib/edition';
import { Pill, Reveal, TeamLogo } from '../components/ui';

export default function Teams() {
  const { t } = useTournament();
  const tt = t!;
  const CUR = EVENT.currentEdition;
  const PREV = CUR - 1;
  const cur = edition(tt, CUR);
  const prev = edition(tt, PREV);
  const [params, setParams] = useSearchParams();
  const archive = Number(params.get('edition')) === PREV;
  const displayed = archive ? prev : cur;
  const current = editionTeamIds(tt, CUR).map((id) => tt.teams.get(id)!);
  const champ = championOf(tt, PREV);
  const records = useMemo(() => teamRecords(tt, PREV).sort((a, b) => Number(b.team.id === champ?.id) - Number(a.team.id === champ?.id)), [tt, PREV, champ]);
  const curRecords = useMemo(() => new Map(teamRecords(tt, CUR).map((r) => [r.team.id, r])), [tt, CUR]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-24 md:px-8 md:pt-32">
      <div className="eyebrow mb-3">
        {displayed.label} · {displayed.dates}
      </div>
      <h1 className="font-display text-7xl md:text-9xl">
        Les <span className="text-blaze">équipes</span>
      </h1>

      <div role="group" aria-label="Édition du tournoi" className="mt-5 flex flex-wrap gap-2">
        {[cur, prev].map((e) => (
          <Pill key={e.id} active={e.id === displayed.id} onClick={() => setParams({ edition: String(e.id) }, { preventScrollReset: true })}>
            {e.label}{e.id === PREV ? ' · Archives' : ''}
          </Pill>
        ))}
      </div>
      {!archive && (current.length ? (
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {current.map((team, i) => {
            const r = curRecords.get(team.id);
            return (
              <Reveal key={team.id} delay={(i % 6) * 0.05}>
                <Link to={`/equipe/${team.id}?edition=${CUR}`} className="group panel relative flex items-center gap-4 overflow-hidden p-5 transition hover:-translate-y-1">
                  <div className="absolute inset-0 opacity-0 transition duration-500 group-hover:opacity-100" style={{ background: `radial-gradient(circle at 15% 50%, ${team.color}45, transparent 60%)` }} />
                  <TeamLogo team={team} size={72} ring={champ?.id === team.id} />
                  <div className="relative min-w-0 flex-1">
                    <div className="break-words font-display text-3xl">{team.name}</div>
                    <div className="mt-1 font-cond text-sm font-bold uppercase tracking-widest text-chalk/50">
                      {r ? `${r.w}V · ${r.l}D` : champ?.id === team.id ? 'Champion en titre' : 'Inscrite'}
                    </div>
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </div>
      ) : (
        <div className="panel mt-12 p-8 md:p-12">
          <div className="font-display text-4xl md:text-5xl">Équipes à venir</div>
          <p className="mt-3 max-w-xl text-chalk/65">Les équipes et leurs joueurs apparaîtront ici dès leur publication par l’organisation.</p>
        </div>
      ))}

      {/* ---- archives ---- */}
      {archive && (
        <section className="mt-10">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="eyebrow mb-2">Archives · {prev.label}</div>
              <h2 className="font-display text-5xl md:text-6xl">Ils ont écrit la première page</h2>
            </div>
            <Link to="/edition-1" className="font-cond text-sm font-bold uppercase tracking-widest text-amber">
              Hommage {prev.label} →
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {records.map((r, i) => (
              <Reveal key={r.team.id} delay={(i % 6) * 0.04}>
                <Link to={`/equipe/${r.team.id}?edition=${PREV}`} className="group panel relative flex items-center gap-4 overflow-hidden p-4 transition hover:bg-white/[0.06]">
                  <span className="w-6 text-center font-display text-xl text-chalk/30">{i + 1}</span>
                  <TeamLogo team={r.team} size={52} ring={champ?.id === r.team.id} />
                  <div className="min-w-0 flex-1">
                    <div className="break-words font-display text-2xl">{r.team.name}</div>
                    <div className="font-cond text-xs font-bold uppercase tracking-widest text-chalk/50">
                      {r.w}V · {r.l}D · {r.pf - r.pa >= 0 ? '+' : ''}
                      {r.pf - r.pa}
                    </div>
                  </div>
                  {champ?.id === r.team.id && <Trophy className="h-6 w-6 text-amber" />}
                </Link>
              </Reveal>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
