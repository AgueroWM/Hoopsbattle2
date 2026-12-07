import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowRight, Search } from 'lucide-react';
import { useTournament } from '../data/store';
import { EVENT, editionLabel } from '../config/event';
import { editionTeamIds } from '../lib/edition';
import type { Player, Team } from '../data/types';
import { Avatar, Pill, TeamLogo } from '../components/ui';
import { PlayersTabs } from '../components/PlayersTabs';

/* ------------------------------------------------------------------
   /joueurs — l'annuaire : tous les joueurs d'une édition, rangés par équipe.
   Les classements (meilleurs marqueurs, rebondeurs…) ont leur propre page : /classements.
------------------------------------------------------------------- */

export const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr').trim();

export function useEditions() {
  const { t } = useTournament();
  const tt = t!;
  const [params] = useSearchParams();
  const editions = [...new Set([EVENT.currentEdition, ...tt.editionTeams.keys(), ...tt.matches.map((m) => m.editionId)])].sort((a, b) => b - a);
  const requested = Number(params.get('edition'));
  return { editions, edition: editions.includes(requested) ? requested : EVENT.currentEdition };
}

export default function Players() {
  const { t, totalsByEdition } = useTournament();
  const tt = t!;
  const [params, setParams] = useSearchParams();
  const { editions, edition } = useEditions();
  const q = params.get('q') ?? '';
  const query = normalize(q);
  const teamFilter = Number(params.get('equipe')) || null;
  const changeParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === 'edition') next.delete('equipe');
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const totals = totalsByEdition(edition);

  const { teams, roster } = useMemo(() => {
    const ids = editionTeamIds(tt, edition);
    const set = new Set(ids);
    const played = new Map(totals.map((p) => [p.player.id, p]));
    const roster = [...tt.players.values()]
      .flatMap((player) => {
        const line = played.get(player.id);
        if (!line && (player.teamId === null || !set.has(player.teamId))) return [];
        const team = line?.team ?? tt.teams.get(player.teamId ?? -1);
        return [{ player, team }];
      })
      .sort((a, b) => a.player.name.localeCompare(b.player.name, 'fr'));
    const teams = ids
      .map((id) => tt.teams.get(id)!)
      .filter((team) => roster.some((r) => r.team?.id === team.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    return { teams, roster };
  }, [tt, totals, edition]);

  const hits = roster.filter(({ player, team }) => {
    if (teamFilter && team?.id !== teamFilter) return false;
    if (!query) return true;
    const name = normalize(player.name + ' ' + (team?.name ?? ''));
    return query.split(/\s+/).every((word) => name.includes(word));
  });
  const grouped = !query && !teamFilter;
  const search = params.toString();

  return (
    <div className="mx-auto max-w-6xl px-4 pb-10 pt-24 md:px-8 md:pt-32">
      <div className="eyebrow mb-3">
        {editionLabel(edition)} · {edition < EVENT.currentEdition ? 'Archives' : 'Effectifs officiels'}
      </div>
      <h1 className="font-display text-7xl md:text-9xl">
        Les <span className="text-fire">joueurs</span>
      </h1>
      <PlayersTabs active="joueurs" edition={edition} />

      <div role="group" aria-label="Édition du tournoi" className="mt-6 flex flex-wrap gap-2">
        {editions.map((e) => (
          <Pill key={e} active={e === edition} onClick={() => changeParam('edition', e === EVENT.currentEdition ? '' : String(e))}>
            {editionLabel(e)}
            {e < EVENT.currentEdition ? ' · Archives' : ''}
          </Pill>
        ))}
      </div>

      {roster.length > 0 ? (
        <>
          <label className="mt-5 flex items-center gap-3 rounded-2xl bg-white/5 px-4 py-3 ring-1 ring-white/20 focus-within:ring-amber">
            <Search size={18} aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => changeParam('q', e.target.value)} aria-label="Chercher un joueur ou une équipe" placeholder="Chercher un joueur, une équipe…" className="w-full min-w-0 bg-transparent text-base placeholder:text-chalk/65" />
          </label>

          {/* filtre par équipe */}
          <div role="group" aria-label="Filtrer par équipe" className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
            <TeamChip active={!teamFilter} onClick={() => changeParam('equipe', '')}>
              Toutes
            </TeamChip>
            {teams.map((team) => (
              <TeamChip key={team.id} active={teamFilter === team.id} onClick={() => changeParam('equipe', teamFilter === team.id ? '' : String(team.id))}>
                <TeamLogo team={team} size={20} />
                {team.name}
              </TeamChip>
            ))}
          </div>

          <p role="status" className="mt-4 font-cond text-sm font-bold uppercase tracking-widest text-chalk/55">
            {query || teamFilter
              ? hits.length
                ? `${hits.length} joueur${hits.length > 1 ? 's' : ''}`
                : 'Aucun joueur trouvé'
              : `${roster.length} joueurs · ${teams.length} équipes`}
          </p>

          {grouped ? (
            <div className="mt-4 flex flex-col gap-10">
              {teams.map((team) => (
                <TeamBlock key={team.id} team={team} players={roster.filter((r) => r.team?.id === team.id).map((r) => r.player)} edition={edition} search={search} />
              ))}
            </div>
          ) : (
            <div className="mt-4 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
              {hits.map(({ player, team }) => (
                <PlayerRow key={player.id} player={player} team={team} edition={edition} search={search} showTeam={!teamFilter} />
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="panel mt-8 p-6">
          <h2 className="font-display text-3xl">Effectifs à venir</h2>
          <p className="mt-2 text-chalk/70">Les joueurs apparaîtront ici dès la publication des équipes de l’{editionLabel(edition)}.</p>
        </div>
      )}
    </div>
  );
}

function TeamChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 font-cond text-xs font-bold uppercase tracking-wider ring-1 transition ${active ? 'bg-chalk text-ink ring-chalk' : 'bg-white/[0.04] text-chalk/80 ring-white/10 hover:bg-white/[0.08]'}`}
    >
      {children}
    </button>
  );
}

function TeamBlock({ team, players, edition, search }: { team: Team; players: Player[]; edition: number; search: string }) {
  return (
    <section>
      <div className="mb-3 flex items-center gap-3">
        <TeamLogo team={team} size={40} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-3xl leading-none">{team.name}</h2>
          <div className="mt-1 font-cond text-xs font-bold uppercase tracking-widest text-chalk/45">
            {players.length} joueur{players.length > 1 ? 's' : ''}
          </div>
        </div>
        <Link to={`/equipe/${team.id}?edition=${edition}`} className="flex shrink-0 items-center gap-1 font-cond text-xs font-bold uppercase tracking-widest text-amber hover:underline">
          L’équipe <ArrowRight size={14} />
        </Link>
      </div>
      <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {players.map((player) => (
          <PlayerRow key={player.id} player={player} team={team} edition={edition} search={search} />
        ))}
      </div>
    </section>
  );
}

function PlayerRow({ player, team, edition, search, showTeam = false }: { player: Player; team?: Team; edition: number; search: string; showTeam?: boolean }) {
  return (
    <Link to={`/joueur/${player.id}?edition=${edition}`} state={{ playersSearch: search, from: '/joueurs' }} className="panel flex min-h-14 items-center gap-3 px-3.5 py-2 transition-colors hover:bg-white/[0.06]">
      <Avatar src={player.avatar} name={player.name} size={40} color={team?.color} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <strong className="truncate">{player.name}</strong>
          {player.captain && (
            <span title="Capitaine" className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-amber font-cond text-[10px] font-extrabold text-ink">
              C
            </span>
          )}
        </span>
        {showTeam && team && <span className="block truncate text-sm text-chalk/60">{team.name}</span>}
      </span>
      {player.number !== null && <span className="stat-num shrink-0 text-xl text-chalk/40">#{player.number}</span>}
    </Link>
  );
}
