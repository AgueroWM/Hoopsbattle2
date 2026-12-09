import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight, BarChart3, Play, Share2, Trophy } from 'lucide-react';
import { useTournament } from '../data/store';
import { EVENT } from '../config/event';
import { edition, editionTeamIds } from '../lib/edition';
import { championOf, editionNumbers, finalOf, leaders, matchMvp, singleGameRecords, STAT_LABEL, type StatKey } from '../lib/stats';
import { Avatar, CountUp, Reveal, TeamLogo } from '../components/ui';
import { ActionMosaic, Chapter, HighlightTile } from '../components/Story';
import HoloCard from '../components/HoloCard';
import ShareSheet from '../components/ShareSheet';
import { renderMatchCard } from '../lib/share';
import { fmtDay, fmtShortDay } from '../lib/format';
import { EditionsStrip } from '../components/EditionsStrip';
import { on } from '../config/features';

const RECORD_TITLE: Partial<Record<StatKey, string>> = {
  pts: 'Le plus de points en un match',
  reb: 'Le plus de rebonds en un match',
  fg3m: 'Le plus de 3 points en un match',
  ast: 'Le plus de passes en un match',
  stl: 'Le plus d’interceptions en un match',
  blk: 'Le plus de contres en un match',
};

/** Standing ovation : l'hommage à une édition passée. */
export default function Hommage({ editionId = EVENT.currentEdition - 1 }: { editionId?: number }) {
  const { t, totalsByEdition, ratingsByEdition } = useTournament();
  const tt = t!;
  const ed = edition(tt, editionId);
  const nums = useMemo(() => editionNumbers(tt, editionId), [tt, editionId]);
  const totals = totalsByEdition(editionId);
  const ratings = ratingsByEdition(editionId);
  const topScorers = useMemo(() => leaders(totals, 'pts').slice(0, 3), [totals]);
  const champion = championOf(tt, editionId);
  const final = finalOf(tt, editionId);
  const finalMvp = final ? matchMvp(tt, final) : null;
  const champRoster = useMemo(() => (champion ? totals.filter((p) => p.team?.id === champion.id).sort((a, b) => b.pts - a.pts) : []), [totals, champion]);
  // cinq majeur : les 5 meilleures notes, 2 matchs minimum
  const allStars = useMemo(
    () =>
      totals
        .filter((p) => p.gp >= 2)
        .sort((a, b) => (ratings.get(b.player.id)?.ovr ?? 0) - (ratings.get(a.player.id)?.ovr ?? 0) || b.impact - a.impact)
        .slice(0, 5),
    [totals, ratings],
  );
  const records = useMemo(() => singleGameRecords(tt, editionId), [tt, editionId]);
  const teams = editionTeamIds(tt, editionId).map((id) => tt.teams.get(id)!);
  const highlights = tt.highlights.filter((h) => !h.matchId || tt.matches.find((m) => m.id === h.matchId)?.editionId === editionId);
  const [shareFinal, setShareFinal] = useState(false);
  const cats: StatKey[] = ['pts', 'reb', 'ast', 'stl', 'blk', 'fg3m'];

  return (
    <div className="overflow-x-clip">
      {/* ============ OUVERTURE ============ */}
      <section className="grain relative flex min-h-[88svh] items-end overflow-hidden pb-20 pt-28 md:items-center">
        <ActionMosaic count={8} className="opacity-35 grayscale-[30%]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,rgba(247,168,35,0.22),transparent_55%)]" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/70 to-ink/30" />
        <div className="relative mx-auto w-full max-w-7xl px-4 md:px-8">
          <motion.div className="eyebrow mb-5 flex items-center gap-3" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
            <span className="h-px w-10 bg-amber" /> Hommage · {ed.label} · {ed.dates}
          </motion.div>
          <motion.h1 className="font-display text-[19vw] leading-[0.85] md:text-[10rem]" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}>
            Standing
            <br />
            <span className="text-fire">ovation</span>
          </motion.h1>
          <motion.p className="mt-6 max-w-xl text-lg text-chalk/75 md:text-xl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
            Avant d’écrire l’Édition III, on se lève pour ceux qui ont écrit l’Édition II. {nums.teams} équipes, {nums.players} joueurs, {nums.points.toLocaleString('fr-FR')} points.
            Voici leur histoire.
          </motion.p>
        </div>
      </section>

      {/* ============ 01 — LES CHIFFRES ============ */}
      <section className="relative mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-32">
        <Chapter n="01" label="Le film en chiffres" />
        <Reveal>
          <h2 className="max-w-4xl font-display text-5xl md:text-8xl">
            Trois week-ends. <span className="text-stroke">{nums.teams}</span> équipes. <span className="text-blaze">Une</span> couronne.
          </h2>
        </Reveal>
        <div className="mt-14 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {([
            ['Points', nums.points, 'flame'],
            ['Matchs', nums.matches, 'chalk'],
            ['Joueurs', nums.players, 'chalk'],
            ['Tirs à 3 pts', nums.threes, 'amber'],
            ['Rebonds', nums.rebounds, 'chalk'],
            ['Interceptions', nums.steals, 'chalk'],
            ['Contres', nums.blocks, 'chalk'],
            ['Équipes', nums.teams, 'amber'],
          ] as const).map(([label, v, tone], i) => (
            <Reveal key={label} delay={i * 0.04}>
              <div className="panel relative overflow-hidden p-5 md:p-7">
                <div className={`stat-num text-5xl md:text-7xl ${tone === 'flame' ? 'text-flame' : tone === 'amber' ? 'text-amber' : 'text-chalk'}`}>
                  <CountUp to={v} />
                </div>
                <div className="mt-2 font-cond text-sm font-bold uppercase tracking-[0.2em] text-chalk/50">{label}</div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ============ 02 — LE CHAMPION ============ */}
      {champion && (
        <section className="relative overflow-hidden py-20 md:py-32">
          <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 50% 30%, ${champion.color}40, transparent 60%)` }} />
          <div className="relative mx-auto max-w-7xl px-4 text-center md:px-8">
            <div className="flex justify-center">
              <Chapter n="02" label="Le champion" />
            </div>
            <Reveal>
              <TeamLogo team={champion} size={180} ring className="mx-auto shadow-[0_0_120px_-10px_rgba(247,168,35,0.6)]" />
            </Reveal>
            <Reveal delay={0.1}>
              <h2 className="mt-8 font-display text-7xl md:text-[10rem]">{champion.name}</h2>
              <p className="mt-2 font-cond text-xl font-bold uppercase tracking-[0.3em] text-amber">Champion · {ed.label}</p>
            </Reveal>
            <Reveal delay={0.2}>
              <div className="mx-auto mt-12 flex max-w-3xl flex-wrap justify-center gap-4">
                {champRoster.slice(0, 12).map((p) => (
                  <Link key={p.player.id} to={`/joueur/${p.player.id}?edition=${editionId}`} className="group flex w-24 flex-col items-center gap-2">
                    <Avatar src={p.player.avatar} name={p.player.name} size={72} color={champion.color} className="ring-2 ring-white/10 transition group-hover:ring-amber" />
                    <span className="line-clamp-2 font-cond text-xs font-bold uppercase leading-tight text-chalk/70">{p.player.name}</span>
                  </Link>
                ))}
              </div>
            </Reveal>
            <Reveal delay={0.3}>
              <Link to={`/equipe/${champion.id}?edition=${editionId}`} className="btn btn-ghost mt-10">
                Le parcours de {champion.name} <ArrowRight size={16} />
              </Link>
            </Reveal>
          </div>
        </section>
      )}

      {/* ============ 03 — LA FINALE ============ */}
      {final && (
        <section className="relative overflow-hidden py-20 md:py-32">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(247,168,35,0.12),transparent_60%)]" />
          <div className="relative mx-auto max-w-7xl px-4 md:px-8">
            <Chapter n="03" label="La finale" />
            <Reveal>
              <p className="font-cond text-2xl font-bold uppercase tracking-wide text-chalk/70">
                {fmtDay(final.start)}. {Math.abs(final.scoreA - final.scoreB) <= 3 ? 'Deux points. Un souffle. Une éternité.' : 'Le dernier acte.'}
              </p>
            </Reveal>
            <Reveal delay={0.1}>
              <div className="mt-10 grid grid-cols-[1fr_auto_1fr] items-center gap-3 md:gap-10">
                {[final.teamA, final.teamB].map((id, i) => {
                  const team = tt.teams.get(id!);
                  const score = i === 0 ? final.scoreA : final.scoreB;
                  const won = score > (i === 0 ? final.scoreB : final.scoreA);
                  return (
                    <div key={id} className={`flex flex-col items-center gap-3 text-center ${i === 1 ? 'order-3' : ''}`}>
                      <TeamLogo team={team} size={84} ring={won} className="md:!h-40 md:!w-40" />
                      <div className={`font-display text-xl md:text-5xl ${won ? 'text-chalk' : 'text-chalk/40'}`}>{team?.name}</div>
                      <div className={`stat-num text-7xl md:text-[10rem] ${won ? 'text-amber' : 'text-chalk/30'}`}>{score}</div>
                    </div>
                  );
                })}
                <div className="order-2 flex flex-col items-center gap-3">
                  <Trophy className="h-9 w-9 text-amber md:h-16 md:w-16" />
                  <span className="font-cond text-xs font-bold uppercase tracking-[0.3em] text-chalk/50">Finale</span>
                </div>
              </div>
            </Reveal>
            <Reveal delay={0.2}>
              <div className="mt-12 flex flex-wrap items-center justify-center gap-3">
                {on('filmMatch') && (
                  <Link to={`/match/${final.id}/film`} className="btn btn-primary">
                    <Play size={16} className="fill-current" /> Le film de la finale
                  </Link>
                )}
                <Link to={`/match/${final.id}`} className="btn btn-ghost">
                  <BarChart3 size={16} /> Feuille de match
                </Link>
                {on('partage') && (
                  <button onClick={() => setShareFinal(true)} className="btn btn-amber">
                    <Share2 size={16} /> Partager la finale
                  </button>
                )}
              </div>
            </Reveal>
            {finalMvp && (
              <Reveal delay={0.25}>
                <Link to={`/joueur/${finalMvp.playerId}?edition=${editionId}`} className="panel mx-auto mt-10 flex max-w-lg items-center gap-4 p-4">
                  <Avatar src={tt.players.get(finalMvp.playerId)?.avatar} name={tt.players.get(finalMvp.playerId)?.name ?? ''} size={64} />
                  <div className="min-w-0 flex-1">
                    <div className="eyebrow">Homme de la finale</div>
                    <div className="truncate font-cond text-2xl font-extrabold uppercase">{tt.players.get(finalMvp.playerId)?.name}</div>
                  </div>
                  <div className="text-right font-cond font-bold uppercase leading-tight text-chalk/70">
                    <span className="stat-num text-3xl text-amber">{finalMvp.pts}</span> pts
                    <br />
                    {finalMvp.reb} reb · {finalMvp.ast} pd
                  </div>
                </Link>
              </Reveal>
            )}
          </div>
          <ShareSheet
            open={shareFinal}
            onClose={() => setShareFinal(false)}
            title="La finale"
            filename="hoops-battle-finale"
            text={`🏆 Finale HOOPS BATTLE : ${tt.teams.get(final.teamA!)?.name} ${final.scoreA}–${final.scoreB} ${tt.teams.get(final.teamB!)?.name}`}
            url={`${location.origin}/match/${final.id}`}
            render={(f) =>
              renderMatchCard({
                format: f,
                title: 'Grande finale',
                sub: `${ed.label} · ${EVENT.city}`,
                a: { name: tt.teams.get(final.teamA!)!.name, logo: tt.teams.get(final.teamA!)!.logo, color: tt.teams.get(final.teamA!)!.color, score: final.scoreA },
                b: { name: tt.teams.get(final.teamB!)!.name, logo: tt.teams.get(final.teamB!)!.logo, color: tt.teams.get(final.teamB!)!.color, score: final.scoreB },
                performers: tt.stats
                  .filter((s) => s.matchId === final.id)
                  .sort((x, y) => y.pts - x.pts)
                  .slice(0, 3)
                  .map((s) => ({ name: tt.players.get(s.playerId)?.name ?? '', avatar: tt.players.get(s.playerId)?.avatar ?? null, team: tt.teams.get(s.teamId ?? -1)?.name ?? '', line: `${s.pts} PTS · ${s.reb} REB` })),
                path: `/match/${final.id}`,
              })
            }
          />
        </section>
      )}

      {/* ============ 04 — LE CINQ MAJEUR ============ */}
      <section className="relative overflow-hidden py-20 md:py-32">
        <div className="court-lines absolute inset-0 opacity-50" />
        <div className="relative mx-auto max-w-7xl px-4 md:px-8">
          <Chapter n="04" label="Le cinq majeur" />
          <Reveal>
            <h2 className="font-display text-5xl md:text-8xl">
              Ils ont <span className="text-fire">porté</span> le tournoi.
            </h2>
          </Reveal>
          <Reveal delay={0.05}>
            <p className="mt-4 max-w-xl text-chalk/60">Les cinq meilleures notes de l’édition, calculées sur l’ensemble de leurs matchs : points, rebonds, passes, défense.</p>
          </Reveal>
          <div className="no-scrollbar -mx-4 mt-12 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-6 md:mx-0 md:grid md:grid-cols-5 md:overflow-visible md:px-0">
            {allStars.map((p, i) => (
              <Reveal key={p.player.id} delay={i * 0.06} className="w-[72vw] shrink-0 snap-center sm:w-[44vw] md:w-auto">
                <Link to={`/joueur/${p.player.id}?edition=${editionId}`} className="group block">
                  <HoloCard player={p.player} team={p.team} ratings={ratings.get(p.player.id)} edition={ed.label} className="transition-transform duration-500 group-hover:-translate-y-2" />
                </Link>
              </Reveal>
            ))}
          </div>

          {/* leaders par catégorie */}
          <div className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cats.map((k, i) => {
              const top = leaders(totals, k)[0];
              if (!top) return null;
              return (
                <Reveal key={k} delay={i * 0.04}>
                  <Link to={`/joueur/${top.player.id}?edition=${editionId}`} className="panel flex items-center gap-4 p-4 transition-colors hover:bg-white/[0.07]">
                    <Avatar src={top.player.avatar} name={top.player.name} size={56} color={top.team?.color} />
                    <div className="min-w-0 flex-1">
                      <div className="eyebrow !text-[10px]">{STAT_LABEL[k].long} · tournoi</div>
                      <div className="truncate font-cond text-xl font-extrabold uppercase">{top.player.name}</div>
                      <div className="truncate text-xs text-muted">{top.team?.name}</div>
                    </div>
                    <div className="stat-num text-4xl text-amber">{top[k]}</div>
                  </Link>
                </Reveal>
              );
            })}
          </div>
          {topScorers[0] && (
            <div className="mt-8 flex justify-center">
              <Link to="/classements?edition=1" className="btn btn-ghost">
                Tous les classements <ArrowRight size={16} />
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* ============ 05 — LES RECORDS ============ */}
      {records.length > 0 && (
        <section className="relative mx-auto max-w-7xl px-4 py-20 md:px-8 md:py-28">
          <Chapter n="05" label="Les records" />
          <Reveal>
            <h2 className="font-display text-5xl md:text-7xl">
              À battre en <span className="text-blaze">Édition III</span>
            </h2>
          </Reveal>
          <div className="mt-12 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {records.map((r, i) => {
              const p = tt.players.get(r.line.playerId);
              const opp = tt.teams.get((r.line.teamId === r.match.teamA ? r.match.teamB : r.match.teamA) ?? -1);
              return (
                <Reveal key={r.key} delay={i * 0.05}>
                  <Link to={`/joueur/${r.line.playerId}?match=${r.match.id}`} className="panel group relative flex h-full items-center gap-4 overflow-hidden p-5 transition hover:bg-white/[0.06]">
                    <div className="stat-num w-20 shrink-0 text-center text-6xl text-amber">{r.value}</div>
                    <div className="min-w-0 flex-1">
                      <div className="eyebrow !text-[10px]">{RECORD_TITLE[r.key]}</div>
                      <div className="mt-1 truncate font-cond text-xl font-extrabold uppercase">{p?.name}</div>
                      <div className="truncate text-xs text-muted">
                        vs {opp?.name ?? '—'} · {fmtShortDay(r.match.start)}
                      </div>
                    </div>
                    <Avatar src={p?.avatar} name={p?.name ?? ''} size={52} className="opacity-90" />
                  </Link>
                </Reveal>
              );
            })}
          </div>
        </section>
      )}

      {/* ============ LES ACTIONS ============ */}
      {highlights.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-16 md:px-8">
          <Chapter n="06" label="Les actions" />
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0">
            {highlights.map((h) => (
              <HighlightTile key={h.id} h={h} playerName={h.playerId ? tt.players.get(h.playerId)?.name : undefined} />
            ))}
          </div>
        </section>
      )}

      {/* ============ TOUTES LES ÉQUIPES ============ */}
      <section className="mx-auto max-w-7xl px-4 py-16 md:px-8 md:pb-28">
        <Chapter n="07" label={`Les ${teams.length} équipes de l’${ed.label}`} />
        <Reveal>
          <p className="max-w-xl text-chalk/60">Merci à chacune d’entre elles. Sans elles, pas de tournoi.</p>
        </Reveal>
        <div className="mt-10 grid grid-cols-3 gap-4 sm:grid-cols-5 lg:grid-cols-7">
          {teams.map((team, i) => (
            <Reveal key={team.id} delay={(i % 7) * 0.03}>
              <Link to={`/equipe/${team.id}?edition=${editionId}`} className="group flex flex-col items-center gap-2">
                <TeamLogo team={team} size={72} ring={champion?.id === team.id} className="transition-transform duration-300 group-hover:-translate-y-1 group-hover:scale-105" />
                <span className="line-clamp-1 text-center font-cond text-xs font-bold uppercase tracking-wide text-chalk/60">{team.name}</span>
              </Link>
            </Reveal>
          ))}
        </div>
        <div className="mt-20">
          <EditionsStrip current={2} />
        </div>
        <div className="mt-12 flex justify-center">
          <Link to="/" className="btn btn-primary">
            Place à l’Édition III <ArrowRight size={18} />
          </Link>
        </div>
      </section>
    </div>
  );
}
