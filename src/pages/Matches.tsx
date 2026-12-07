import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Trophy } from 'lucide-react';
import { MatchRow } from '../components/MatchRow';
import { useTournament } from '../data/store';
import { EVENT, editionLabel } from '../config/event';
import { currentLive, currentUpcoming, edition as editionInfo } from '../lib/edition';
import { dayKey, fmtDay, fmtShortDay, fmtTime } from '../lib/format';
import { finalOf, winnerOf } from '../lib/stats';
import type { Match, Tournament } from '../data/types';
import { Pill, Reveal, TeamLogo } from '../components/ui';


export default function Matches() {
  const { t } = useTournament();
  const tt = t!;
  const editions = useMemo(() => [...new Set([EVENT.currentEdition, ...tt.matches.map((m) => m.editionId)])].sort((a, b) => b - a), [tt]);
  const [params, setParams] = useSearchParams();
  const requested = Number(params.get('edition'));
  const edition = editions.includes(requested) ? requested : EVENT.currentEdition;
  const info = editionInfo(tt, edition);
  const programme = tt.editions.get(edition)?.programme ?? [];
  const view = params.get('vue') === 'tableau' ? 'bracket' : 'list';
  function select(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true, preventScrollReset: true });
  }
  const ms = useMemo(() => tt.matches.filter((m) => m.editionId === edition), [tt, edition]);
  const featured = edition === EVENT.currentEdition ? currentLive(tt) ?? currentUpcoming(tt)[0] : null;

  const days = useMemo(() => {
    const g = new Map<string, Match[]>();
    for (const m of ms) {
      const k = dayKey(m.start);
      if (!g.has(k)) g.set(k, []);
      g.get(k)!.push(m);
    }
    return [...g.entries()];
  }, [ms]);

  return (
    <div className="mx-auto max-w-5xl px-4 pb-10 pt-24 md:px-8 md:pt-32">
      <div className="eyebrow mb-3">{info.label} · {info.dates}</div>
      <h1 className="font-display text-7xl md:text-9xl">
        Les <span className="text-blaze">matchs</span>
      </h1>
      <div role="group" aria-label="Édition du tournoi" className="mt-6 flex flex-wrap gap-2">
        {editions.map((e) => (
          <Pill key={e} active={e === edition} onClick={() => select('edition', String(e))}>
            {editionLabel(e)}
            {e < EVENT.currentEdition && <span className="ml-1 opacity-50">· archives</span>}
          </Pill>
        ))}
      </div>

      {ms.length > 0 && (
        <div role="group" aria-label="Affichage des matchs" className="mt-4 flex flex-wrap gap-2">
          <Pill active={view === 'list'} onClick={() => select('vue', '')}>Calendrier & résultats</Pill>
          <Pill active={view === 'bracket'} onClick={() => select('vue', 'tableau')}>Tableau</Pill>
        </div>
      )}
      {edition === 2 && <div className="mt-5 space-y-1 text-sm text-chalk/80">
        <p>Horaires de Pointe-Noire · Qualifications en 2 × 15 min, phase finale en 4 × 8 min.</p>
        <a className="font-bold text-amber underline" href="/reglement-hoops-2026.docx" download>Télécharger le règlement sportif (Word)</a>
      </div>}
      {view === 'list' && featured && (
        <Link to={featured.status === 'live' ? `/live/${featured.id}` : `/match/${featured.id}`} className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber/35 bg-amber/5 px-4 py-3 hover:bg-amber/10">
          <div>
            <div className="font-cond text-sm font-bold uppercase tracking-wider text-amber">{featured.status === 'live' ? 'Suivre le direct' : 'Prochain match'}</div>
            <div className="font-cond text-xl font-bold">{tt.teams.get(featured.teamA ?? -1)?.name ?? 'À déterminer'} · {tt.teams.get(featured.teamB ?? -1)?.name ?? 'À déterminer'}</div>
          </div>
          <span className="text-sm text-chalk/80">{featured.status === 'live' ? `${featured.scoreA} – ${featured.scoreB}` : `${fmtShortDay(featured.start)} · ${fmtTime(featured.start)} à Pointe-Noire`}</span>
        </Link>
      )}

      {!ms.length && (
        <div className="panel mt-10 p-8 text-center md:p-12">
          <div className="font-display text-4xl md:text-5xl">Calendrier bientôt dévoilé</div>
          <p className="mx-auto mt-3 max-w-md text-chalk/60">Les équipes et les horaires de l’{info.label} apparaîtront ici dès leur publication.</p>
          {edition === EVENT.currentEdition && EVENT.currentEdition > 1 && (
            <button onClick={() => select('edition', String(EVENT.currentEdition - 1))} className="btn btn-ghost mt-6">
              Voir les résultats de l’{editionLabel(EVENT.currentEdition - 1)}
            </button>
          )}
        </div>
      )}

      {view === 'list' &&
        days.map(([day, list], di) => (
          <section key={day} className="mt-12">
            <div className="sticky top-16 z-20 -mx-4 mb-4 flex items-baseline justify-between bg-ink/85 px-4 py-3 backdrop-blur md:top-20">
              <h2 className="font-display text-3xl first-letter:uppercase md:text-4xl">{fmtDay(list[0].start)}</h2>
              <span className="font-cond text-xs font-bold uppercase tracking-widest text-chalk/40">Journée {di + 1}</span>
            </div>
            <div className="flex flex-col gap-3">
              {[
                ...list.map(match => ({ start: match.start, key: String(match.id), node: <MatchRow t={tt} m={match} /> })),
                ...programme.filter(event => dayKey(event.start) === day).map(event => ({
                  start: event.start, key: event.code, node: <div className="panel flex flex-wrap items-baseline gap-3 px-5 py-4">
                    <time className="stat-num text-xl text-amber" dateTime={event.start}>{fmtTime(event.start)}</time>
                    {event.title === 'Slam dunk contest'
                      ? <Link to="/slam-dunk" className="font-cond text-xl font-bold underline">Concours de slam dunk</Link>
                      : <span className="font-cond text-xl font-bold">{event.title}</span>}
                  </div>,
                })),
              ].sort((a, b) => Date.parse(a.start) - Date.parse(b.start)).map((item, i) =>
                <Reveal key={item.key} delay={i * 0.04} y={14}>{item.node}</Reveal>
              )}
            </div>
          </section>
        ))}

      {view === 'bracket' && ms.length > 0 && <BracketView t={tt} ms={ms} days={days} editionId={edition} />}
    </div>
  );
}

function BracketView({ t, ms, days, editionId }: { t: Tournament; ms: Match[]; days: [string, Match[]][]; editionId: number }) {
  const final = finalOf(t, editionId);
  const finalTeams = final ? [final.teamA, final.teamB] : [];
  const semis = ms.filter((m) => {
    if (m.round) return /^(demi|semi)[ -]?final/i.test(m.round.trim());
    if (!final || m.id === final.id) return false;
    if (m.nextMatchId === final.id) return true;
    if (editionId !== 1) return false;
    const gap = +new Date(final.start) - +new Date(m.start);
    const winner = winnerOf(m);
    return gap > 0 && gap < 2.5 * 864e5 && winner !== null && finalTeams.includes(winner);
  });
  const knockoutIds = new Set([final?.id, ...semis.map((s) => s.id)]);
  const qualDays = days.map(([k, list]) => [k, list.filter((m) => !knockoutIds.has(m.id))] as const).filter(([, l]) => l.length);
  const champ = final ? t.teams.get(winnerOf(final) ?? -1) : null;

  return (
    <div className="mt-12">
      <div className="eyebrow mb-4">Phase finale</div>
      <div className={`grid items-center gap-4 ${semis.length ? 'md:grid-cols-2' : ''}`}>
        {semis.length > 0 && (
          <section className="min-w-0">
            <h2 className="mb-3 font-display text-3xl">Demi-finales</h2>
            <div className="grid gap-3">{semis.map((m) => <MatchRow key={m.id} t={t} m={m} compact />)}</div>
          </section>
        )}
        <section className="panel flex min-w-0 flex-col items-center gap-3 p-4 text-center ring-1 ring-amber/40 sm:p-6">
          <Trophy className="h-10 w-10 text-amber" />
          <h2 className="font-display text-3xl">Finale</h2>
          {final ? <div className="w-full text-left"><MatchRow t={t} m={final} compact /></div> : <div className="text-sm text-muted">À venir</div>}
          {champ && (
            <div className="mt-2 flex items-center gap-2 font-cond text-sm font-extrabold uppercase text-amber">
              <TeamLogo team={champ} size={24} /> {champ.name} champion
            </div>
          )}
        </section>
      </div>

      {qualDays.length > 0 && <div className="eyebrow mb-4 mt-16">{editionId === 1 ? 'Qualifications · les rois du jour' : 'Qualifications par journée'}</div>}
      <div className="grid gap-4 md:grid-cols-2">
        {qualDays.map(([k, list]) => {
          const last = list[list.length - 1];
          const king = editionId === 1 ? t.teams.get(winnerOf(last) ?? -1) : null;
          return (
            <div key={k} className="panel p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="font-display text-2xl first-letter:uppercase">{fmtDay(list[0].start)}</span>
                {king && (
                  <span className="flex items-center gap-2 rounded-full bg-amber/15 px-3 py-1 font-cond text-xs font-extrabold uppercase text-amber">
                    <TeamLogo team={king} size={18} /> {king.name}
                  </span>
                )}
              </div>
              <div className="flex flex-col gap-2">
                {list.map((m) => (
                  <MatchRow key={m.id} t={t} m={m} compact />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
