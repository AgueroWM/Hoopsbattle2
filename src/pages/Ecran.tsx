import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Maximize } from 'lucide-react';
import { useMatchPlays, useTournament } from '../data/store';
import { supabase } from '../lib/supabase';
import { EVENT } from '../config/event';
import type { Match, Tournament } from '../data/types';
import { edition } from '../lib/edition';
import { pickMatch, prettyUrl, publicUrl, useBigPlay, useReplay } from '../lib/live';
import { predictionSplit } from '../lib/fan';
import { gameScore, winnerOf } from '../lib/stats';
import { fmtDay, fmtTime, periodLabel } from '../lib/format';
import { BigPlayBanner, FoulPips, QrCode, ReactionRain } from '../components/Broadcast';
import { Avatar, TeamLogo } from '../components/ui';
import { TeamReveal } from '../components/TeamReveal';
import { useRegie, type RegieState } from '../lib/regie';
import { formatOf } from '../lib/dunk';
import DunkScreen from '../components/DunkScreen';
import PhotoScreen from '../components/PhotoScreen';

/**
 * Écran géant au terrain (TV / vidéoprojecteur, plein écran, 16:9).
 * Change d'état tout seul : prochain match → direct → résultat + MVP → attente.
 *   /ecran            automatique
 *   /ecran?match=42   match précis
 *   /ecran?demo=1     rejoue la finale de l'Édition II en boucle
 * Tout est dimensionné en "em" = 1 % de la largeur : lisible sur n'importe quelle taille d'écran.
 */
export default function Ecran() {
  const { t } = useTournament();
  const [q] = useSearchParams();
  const demo = q.has('demo');
  const replay = useReplay(t!, demo, { loop: true });
  const tt = demo ? replay.view : t!;
  const picked = demo && replay.match ? { match: tt.matches.find((m) => m.id === replay.match!.id)!, mode: 'live' as const } : pickMatch(tt, Number(q.get('match')) || null);
  const m = picked.match;
  const ended = demo && replay.step >= replay.total && replay.total > 0;
  const mode = ended ? 'last' : picked.mode;
  const [viewers, setViewers] = useState<number | null>(null);
  const [cursorHidden, setCursorHidden] = useState(false);
  const regie = useRegie();
  const [noise, setNoise] = useState(0);
  // /ecran?apercu=1 : miniature dans l'espace organisation (pas de bouton plein écran)
  const [preview] = useState(() => new URLSearchParams(window.location.search).has('apercu'));
  const forced = regie.mode !== 'auto';

  // jauge « Faites du bruit » : chaque réaction la remplit, elle redescend toute seule
  useEffect(() => {
    if (regie.mode !== 'noise') return;
    const iv = window.setInterval(() => setNoise((n) => Math.max(0, n * 0.92 - 0.2)), 200);
    return () => clearInterval(iv);
  }, [regie.mode]);

  // curseur caché après 3 s d'inactivité (écran de diffusion)
  useEffect(() => {
    let tm = 0;
    const on = () => {
      setCursorHidden(false);
      clearTimeout(tm);
      tm = window.setTimeout(() => setCursorHidden(true), 3000);
    };
    on();
    window.addEventListener('pointermove', on);
    return () => {
      window.removeEventListener('pointermove', on);
      clearTimeout(tm);
    };
  }, []);

  const a = m ? tt.teams.get(m.teamA ?? -1) : undefined;
  const b = m ? tt.teams.get(m.teamB ?? -1) : undefined;

  return (
    <div
      className={`fixed inset-0 z-[100] overflow-hidden bg-ink text-chalk ${cursorHidden ? 'cursor-none' : ''}`}
      style={{ fontSize: 'min(1vw, 1.78vh)' }}
    >
      {/* fond : couleurs des deux équipes */}
      <div className="absolute inset-0" style={{ background: `radial-gradient(ellipse at 0% 50%, ${a?.color ?? '#123c8c'}55, transparent 55%), radial-gradient(ellipse at 100% 50%, ${b?.color ?? '#ee4f14'}55, transparent 55%)` }} />
      <div className="court-lines absolute inset-0 opacity-40" />
      <div className="grain absolute inset-0" />

      {/* barre du haut */}
      <header className="absolute inset-x-0 top-0 flex items-center justify-between px-[3em] pt-[2em]">
        <div className="flex items-center gap-[1em]">
          <img src="/brand/logo-badge.webp" alt="" className="h-[4.2em] w-[4.2em] rounded-full bg-white object-contain ring-[0.2em] ring-amber/60" />
          <div className="font-display text-[2.6em] leading-none tracking-wide">
            HOOPS <span className="text-battle">BATTLE</span>
            <div className="mt-[0.15em] font-cond text-[0.42em] font-bold tracking-[0.35em] text-amber">
              {edition(tt, EVENT.currentEdition).label.toUpperCase()} · {EVENT.city.toUpperCase()}
            </div>
          </div>
          {demo && <span className="ml-[1em] rounded-full bg-amber px-[1em] py-[0.3em] font-cond text-[1.1em] font-extrabold uppercase tracking-widest text-ink">Démo</span>}
        </div>
        <div className="flex items-center gap-[1.5em]">
          {supabase && viewers !== null && viewers > 0 && (
            <span className="font-cond text-[1.3em] font-bold uppercase tracking-widest text-chalk/60">{viewers} connectés au live</span>
          )}
          {EVENT.partners.map((p) => (
            <img key={p.name} src={p.logo} alt={p.name} className="h-[3.6em] w-[3.6em] rounded-full bg-white object-contain" />
          ))}
        </div>
      </header>

      <AnimatePresence mode="wait">
        {forced ? (
          <motion.main key={`regie-${regie.mode}-${regie.at}`} className="absolute inset-0 z-[5]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
            <RegieScreen t={tt} s={regie} noise={noise} />
          </motion.main>
        ) : (
          <motion.main key={`${mode}-${m?.id}`} className="absolute inset-0" initial={{ opacity: 0, scale: 1.02 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>
            {m && mode === 'live' && <LiveScreen t={tt} m={m} demo={demo} />}
            {m && mode === 'next' && <NextScreen t={tt} m={m} />}
            {m && mode === 'last' && <FinalScreen t={tt} m={m} />}
            {(!m || mode === 'none') && <IdleScreen t={tt} />}
          </motion.main>
        )}
      </AnimatePresence>

      {(m || regie.mode === 'noise') && <ReactionRain matchId={m?.id ?? 0} onViewers={setViewers} onReact={() => setNoise((n) => Math.min(100, n + 4))} sizeClass="text-[4.5em]" />}

      {regie.ticker && (
        <div className="absolute inset-x-0 bottom-0 z-[20] overflow-hidden bg-flame py-[0.7em]">
          <div className="flex w-max animate-marquee gap-[4em] whitespace-nowrap font-cond text-[2em] font-extrabold uppercase tracking-[0.15em]">
            {Array.from({ length: 6 }).map((_, i) => (
              <span key={i} className="flex items-center gap-[4em]">
                {regie.ticker} <span className="text-amber">✦</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {!preview && !document.fullscreenElement && !cursorHidden && (
        <button onClick={() => document.documentElement.requestFullscreen?.()} className={`absolute ${regie.ticker ? 'bottom-[5em]' : 'bottom-[1.5em]'} z-[21] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white/10 px-[1.4em] py-[0.6em] font-cond text-[1.1em] font-bold uppercase tracking-widest text-chalk/70 backdrop-blur hover:bg-white/20`}>
          <Maximize className="h-[1.2em] w-[1.2em]" /> Plein écran
        </button>
      )}
    </div>
  );
}

/* ---------------- RÉGIE : ce que l'organisation impose depuis /admin ---------------- */
function RegieScreen({ t, s, noise }: { t: Tournament; s: RegieState; noise: number }) {
  const team = s.teamId ? t.teams.get(s.teamId) : null;
  if (s.mode === 'dunk') return <DunkScreen t={t} champion={!!s.champion} format={formatOf(s.dunk)} />;
  if (s.mode === 'photos') return <PhotoScreen />;
  if (s.mode === 'team' && team) return <TeamReveal team={team} label={s.title || 'Nouvelle équipe · Édition III'} sub={s.sub} />;
  if (s.mode === 'message')
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center px-[8em] text-center">
        <motion.div className="font-cond text-[2em] font-extrabold uppercase tracking-[0.5em] text-amber" initial={{ opacity: 0, letterSpacing: '1em' }} animate={{ opacity: 1, letterSpacing: '0.5em' }} transition={{ duration: 0.8 }}>
          Annonce
        </motion.div>
        <motion.div className="mt-[0.3em] font-display text-[10em] leading-[0.9]" initial={{ opacity: 0, scale: 1.15, filter: 'blur(0.1em)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0em)' }} transition={{ duration: 0.6, ease: [0.2, 0.9, 0.1, 1] }}>
          {s.title || 'HOOPS BATTLE'}
        </motion.div>
        {s.sub && (
          <motion.div className="mt-[0.8em] max-w-[60em] font-cond text-[3em] font-bold uppercase tracking-wide text-chalk/75" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
            {s.sub}
          </motion.div>
        )}
      </div>
    );
  if (s.mode === 'noise')
    return (
      <div className="absolute inset-0 flex items-center justify-between gap-[4em] px-[6em] pt-[4em]">
        <div className="flex-1">
          <motion.div className="origin-left font-display text-[14em] leading-[0.82]" animate={{ scale: 1 + noise / 1200 }} transition={{ type: 'spring', damping: 8, stiffness: 300 }}>
            FAITES
            <br />
            <span className="text-flame">DU BRUIT</span>
          </motion.div>
          <div className="mt-[1.2em] h-[3em] w-full overflow-hidden rounded-full bg-white/10 ring-1 ring-white/15">
            <motion.div className="h-full rounded-full bg-gradient-to-r from-amber via-flame to-flame-hot" animate={{ width: `${Math.max(3, noise)}%` }} transition={{ type: 'spring', damping: 20, stiffness: 120 }} />
          </div>
          <div className="mt-[0.6em] font-cond text-[1.8em] font-bold uppercase tracking-[0.3em] text-chalk/60">{noise > 85 ? 'Les tribunes sont en feu 🔥' : 'Chaque 🔥 envoyé depuis un téléphone remplit la jauge'}</div>
        </div>
        <QrPanel path="/live" title="Envoie le feu" lines={['Scanne le code', 'Appuie sur 🔥', 'Regarde l’écran']} />
      </div>
    );
  if (s.mode === 'partners')
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <div className="font-cond text-[2.2em] font-extrabold uppercase tracking-[0.5em] text-amber">Merci à nos partenaires</div>
        <div className="mt-[3em] flex items-center gap-[6em]">
          {EVENT.partners.map((p, i) => (
            <motion.div key={p.name} className="flex flex-col items-center gap-[1.2em]" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.15 }}>
              <img src={p.logo} alt={p.name} className="h-[18em] w-[18em] rounded-[2em] bg-white object-contain p-[1em] shadow-[0_2em_5em_-1em_rgba(0,0,0,0.8)]" />
              <div className="font-display text-[3em]">{p.name}</div>
            </motion.div>
          ))}
        </div>
        {s.sub && <div className="mt-[2em] font-cond text-[2em] font-bold uppercase tracking-widest text-chalk/60">{s.sub}</div>}
      </div>
    );
  // pause (et équipe introuvable)
  return (
    <div className="absolute inset-0 flex items-center justify-between px-[6em] pt-[4em]">
      <div>
        <div className="font-cond text-[2.2em] font-bold uppercase tracking-[0.4em] text-amber">{s.title || 'Petite pause'}</div>
        <div className="mt-[0.3em] font-display text-[12em] leading-[0.85]">
          ON REVIENT
          <br />
          <span className="text-flame">TOUT DE SUITE</span>
        </div>
        {s.sub && <div className="mt-[0.8em] font-cond text-[2.4em] font-bold uppercase tracking-widest text-chalk/70">{s.sub}</div>}
      </div>
      <QrPanel path="/" title="En attendant" lines={['Les stats du tournoi', 'les cartes joueurs']} />
    </div>
  );
}

/* ---------------- QR : la passerelle gradins ↔ téléphone ---------------- */
function QrPanel({ path, title, lines }: { path: string; title: string; lines: string[] }) {
  return (
    <div className="flex items-center gap-[1.6em] rounded-[1.4em] bg-ink/80 p-[1.4em] ring-1 ring-white/10 backdrop-blur">
      <QrCode value={publicUrl(path)} size={0} className="!h-[11em] !w-[11em] !rounded-[0.9em] !p-[0.7em]" />
      <div>
        <div className="font-display text-[2.6em] leading-none text-amber">{title}</div>
        <ul className="mt-[0.6em] space-y-[0.2em] font-cond text-[1.45em] font-bold uppercase tracking-wide text-chalk/80">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <div className="mt-[0.6em] font-cond text-[1.3em] font-bold tracking-wider text-chalk/50">{prettyUrl(path)}</div>
      </div>
    </div>
  );
}

/* ---------------- EN DIRECT ---------------- */
function LiveScreen({ t, m, demo }: { t: Tournament; m: Match; demo: boolean }) {
  useMatchPlays(demo ? null : m.id);
  const plays = useMemo(() => t.plays.filter((p) => p.matchId === m.id), [t, m.id]);
  const lines = useMemo(() => t.stats.filter((s) => s.matchId === m.id), [t, m.id]);
  const big = useBigPlay(plays, demo, 3200);
  // dernière action affichée : les tirs ratés n'y figurent pas
  const last = [...plays].reverse().find((p) => !p.kind.endsWith('_miss'));
  const lastPlayer = last?.playerId ? t.players.get(last.playerId) : null;
  const lastTeam = last?.teamId ? t.teams.get(last.teamId) : null;
  const ids = [m.teamA, m.teamB];
  const leader = (id: number | null) => lines.filter((l) => l.teamId === id).sort((x, y) => y.pts - x.pts || gameScore(y) - gameScore(x))[0];

  return (
    <>
      {/* équipes + scores */}
      <div className="absolute inset-x-0 top-[9.5em] grid grid-cols-[1fr_16em_1fr] items-start px-[3em]">
        {ids.map((id, i) => {
          const team = t.teams.get(id ?? -1);
          const score = i === 0 ? m.scoreA : m.scoreB;
          const fouls = i === 0 ? m.foulsA : m.foulsB;
          return (
            <div key={i} className={`flex min-w-0 flex-col items-center ${i === 1 ? 'order-3' : ''}`}>
              <div className={`flex max-w-full items-center gap-[1.2em] ${i === 1 ? 'flex-row-reverse' : ''}`}>
                <TeamLogo team={team} em={6} className="shrink-0 ring-[0.25em] ring-white/10" />
                <div className="truncate font-display text-[3.8em] leading-none">{team?.name}</div>
              </div>
              <div className="relative mt-[0.5em] h-[0.3em] w-[14em] rounded-full" style={{ background: team?.color }} />
              <motion.div
                key={score}
                initial={{ scale: 1.2, color: '#f7a823' }}
                animate={{ scale: 1, color: '#f4f1ea' }}
                transition={{ type: 'spring', damping: 12 }}
                className="stat-num mt-[0.15em] text-[15em] leading-[0.95] tabular-nums"
              >
                {score}
              </motion.div>
              <div className="flex items-center gap-[0.8em]">
                <FoulPips n={fouls} className="text-[1.8em]" />
                <span className="font-cond text-[1.1em] font-bold uppercase tracking-[0.25em] text-chalk/40">Fautes</span>
              </div>
            </div>
          );
        })}
        <div className="order-2 flex flex-col items-center pt-[8em] text-center">
          <span className="flex items-center gap-[0.6em] rounded-full bg-flame px-[1.3em] py-[0.45em] font-cond text-[1.7em] font-extrabold uppercase tracking-[0.2em]">
            <span className="h-[0.5em] w-[0.5em] animate-pulse rounded-full bg-white" /> {periodLabel(m.period, m.regulationPeriods)}
          </span>
          <AnimatePresence mode="wait">
            {last && (
              <motion.div key={last.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="mt-[2.2em] w-full">
                <div className="font-cond text-[1.1em] font-bold uppercase tracking-[0.3em] text-chalk/40">Dernière action</div>
                <div className="mt-[0.3em] font-display text-[2.2em] leading-none text-amber">{PLAY_TXT[last.kind] ?? last.kind}</div>
                <div className="mt-[0.3em] line-clamp-2 font-cond text-[1.5em] font-bold uppercase leading-tight">
                  {lastPlayer?.name ?? lastTeam?.name}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* bas : les meilleurs + QR */}
      <div className="absolute inset-x-0 bottom-[2.5em] grid grid-cols-[1fr_auto_1fr] items-end gap-[2em] px-[3em]">
        {ids.map((id, i) => {
          const team = t.teams.get(id ?? -1);
          const l = leader(id);
          const p = l ? t.players.get(l.playerId) : null;
          return (
            <div key={i} className={`flex ${i === 1 ? 'order-3 justify-end' : ''}`}>
              {p && l && (
                <div className={`flex items-center gap-[1em] rounded-[1.2em] bg-ink/70 py-[0.8em] ring-1 ring-white/10 backdrop-blur ${i === 1 ? 'flex-row-reverse pl-[1.6em] pr-[0.8em] text-right' : 'pl-[0.8em] pr-[1.6em]'}`}>
                  <Avatar src={p.avatar} name={p.name} em={5} color={team?.color} />
                  <div>
                    <div className="font-cond text-[1.1em] font-bold uppercase tracking-[0.25em] text-amber">En feu · {team?.short}</div>
                    <div className="font-display text-[2.2em] leading-none">{p.name}</div>
                    <div className="mt-[0.2em] font-cond text-[1.45em] font-bold uppercase text-chalk/70">
                      <b className="text-chalk">{l.pts}</b> pts · {l.reb} reb · {l.ast} pd
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
        <div className="order-2">
          <QrPanel path={`/live/${m.id}`} title="Réagis en direct" lines={['🔥 Envoie le feu à l’écran', '🏆 Vote MVP du public']} />
        </div>
      </div>

      <AnimatePresence>{big && <BigPlayBanner t={t} p={big} fixed={false} scale={2.2} />}</AnimatePresence>
    </>
  );
}

const PLAY_TXT: Record<string, string> = { ft: 'Lancer franc', fg2: '2 points', fg3: '3 points', reb: 'Rebond', ast: 'Passe décisive', stl: 'Interception', blk: 'Contre', foul: 'Faute', tov: 'Perte de balle', timeout: 'Temps mort' };

/* ---------------- PROCHAIN MATCH (pronostics) ---------------- */
function NextScreen({ t, m }: { t: Tournament; m: Match }) {
  const [split, setSplit] = useState<Map<number, number>>(new Map());
  useEffect(() => {
    let alive = true;
    const load = () => predictionSplit(m.id).then((s) => alive && setSplit(s));
    load();
    const iv = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [m.id]);
  const total = [...split.values()].reduce((x, y) => x + y, 0);
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-[4em] pt-[4em]">
      <div className="font-cond text-[2em] font-bold uppercase tracking-[0.4em] text-amber">
        Prochain match · {fmtDay(m.start)} · {fmtTime(m.start)}
      </div>
      <div className="mt-[2.5em] grid w-full grid-cols-[1fr_auto_1fr] items-center gap-[3em]">
        {[m.teamA, m.teamB].map((id, i) => {
          const team = t.teams.get(id ?? -1);
          const share = total ? Math.round(((split.get(id ?? -1) ?? 0) / total) * 100) : null;
          return (
            <div key={i} className={`flex flex-col items-center gap-[1.4em] ${i === 1 ? 'order-3' : ''}`}>
              <TeamLogo team={team} em={16} className="ring-[0.3em] ring-white/10" />
              <div className="text-center font-display text-[5em] leading-none">{team?.name ?? 'À déterminer'}</div>
              {share !== null && <div className="stat-num text-[5em] text-amber">{share}%</div>}
            </div>
          );
        })}
        <div className="order-2 font-display text-[6em] text-flame">VS</div>
      </div>
      {total > 0 && <div className="mt-[1em] font-cond text-[1.6em] font-bold uppercase tracking-widest text-chalk/50">{total} pronostics</div>}
      <div className="absolute bottom-[3em] right-[3em]">
        <QrPanel path={`/match/${m.id}`} title="Qui va gagner ?" lines={['Scanne et pronostique', 'avant le coup d’envoi']} />
      </div>
    </div>
  );
}

/* ---------------- RÉSULTAT + MVP DU PUBLIC ---------------- */
function FinalScreen({ t, m }: { t: Tournament; m: Match }) {
  const w = winnerOf(m);
  const votes = t.votes.filter((v) => v.matchId === m.id);
  const byPlayer = new Map<number, number>();
  votes.forEach((v) => byPlayer.set(v.playerId, (byPlayer.get(v.playerId) ?? 0) + v.total));
  const totalVotes = [...byPlayer.values()].reduce((x, y) => x + y, 0);
  const lines = t.stats.filter((s) => s.matchId === m.id);
  const rows = totalVotes
    ? [...byPlayer.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4).map(([pid, n]) => ({ pid, value: n, label: `${Math.round((n / totalVotes) * 100)}%`, ratio: n / totalVotes }))
    : [...lines].sort((x, y) => gameScore(y) - gameScore(x)).slice(0, 4).map((l, _i, arr) => ({ pid: l.playerId, value: l.pts, label: `${l.pts} pts · ${l.reb} reb`, ratio: gameScore(l) / Math.max(1, gameScore(arr[0])) }));
  return (
    <div className="absolute inset-0 grid grid-cols-[1.1fr_1fr] items-center gap-[4em] px-[5em] pt-[6em]">
      <div className="flex flex-col items-center">
        <div className="font-cond text-[2em] font-bold uppercase tracking-[0.4em] text-amber">Score final</div>
        <div className="mt-[1.5em] flex items-center gap-[2em]">
          {[m.teamA, m.teamB].map((id, i) => {
            const team = t.teams.get(id ?? -1);
            return (
              <div key={i} className={`flex flex-col items-center gap-[1em] ${i === 1 ? 'order-3' : ''}`}>
                <TeamLogo team={team} em={10} ring={w === id} />
                <div className={`stat-num text-[11em] leading-none ${w === id ? 'text-chalk' : 'text-chalk/35'}`}>{i === 0 ? m.scoreA : m.scoreB}</div>
              </div>
            );
          })}
          <div className="order-2 font-display text-[5em] text-flame">–</div>
        </div>
        <div className="mt-[1em] font-display text-[4.5em] leading-none">{t.teams.get(w ?? -1)?.name ?? 'Égalité'} <span className="text-amber">l’emporte</span></div>
      </div>
      <div>
        <div className="font-display text-[4em] leading-none">{totalVotes ? 'MVP du public' : 'Les meilleurs du match'}</div>
        <div className="mt-[0.3em] font-cond text-[1.5em] font-bold uppercase tracking-widest text-chalk/50">{totalVotes ? `${totalVotes} votes · en direct` : 'Classement à l’évaluation'}</div>
        <div className="mt-[1.6em] flex flex-col gap-[1em]">
          {rows.map((r, i) => {
            const p = t.players.get(r.pid);
            const team = p?.teamId ? t.teams.get(p.teamId) : undefined;
            return (
              <div key={r.pid} className="relative overflow-hidden rounded-[1em] bg-white/[0.05] ring-1 ring-white/10">
                <motion.div className="absolute inset-y-0 left-0" style={{ background: `linear-gradient(90deg, ${team?.color ?? '#ee4f14'}aa, transparent)` }} initial={{ width: 0 }} animate={{ width: `${Math.max(8, r.ratio * 100)}%` }} transition={{ duration: 1, delay: i * 0.1 }} />
                <div className="relative flex items-center gap-[1em] p-[0.8em]">
                  <span className={`w-[1.4em] text-center font-display text-[2.4em] ${i === 0 ? 'text-amber' : 'text-chalk/40'}`}>{i + 1}</span>
                  <Avatar src={p?.avatar} name={p?.name ?? ''} em={4.2} color={team?.color} />
                  <div className="min-w-0 flex-1 truncate font-display text-[2.3em] leading-none">{p?.name}</div>
                  <div className="font-cond text-[1.9em] font-extrabold uppercase">{r.label}</div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-[2em]">
          <QrPanel path={`/match/${m.id}`} title="Vote ton MVP" lines={['Et récupère ta carte du match', 'joueurs : partagez en story !']} />
        </div>
      </div>
    </div>
  );
}

/* ---------------- ATTENTE (entre deux journées) ---------------- */
function IdleScreen({ t }: { t: Tournament }) {
  const ed = edition(t, EVENT.currentEdition);
  return (
    <div className="absolute inset-0 flex items-center justify-between px-[6em] pt-[4em]">
      <div>
        <div className="font-cond text-[2.2em] font-bold uppercase tracking-[0.4em] text-amber">{EVENT.tagline}</div>
        <div className="mt-[0.3em] font-display text-[13em] leading-[0.85]">
          HOOPS
          <br />
          <span className="text-battle">BATTLE</span>
        </div>
        <div className="mt-[0.8em] font-display text-[3.4em] text-chalk/80">
          {ed.label} · {ed.dates}
        </div>
        <div className="mt-[0.6em] font-cond text-[1.8em] font-bold uppercase tracking-widest text-chalk/50">En direct sur YouTube · {EVENT.venue}</div>
      </div>
      <QrPanel path="/" title="Tout le tournoi" lines={['Matchs, stats, cartes joueurs', 'live et votes']} />
    </div>
  );
}
