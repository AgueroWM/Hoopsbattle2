import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Tournament } from '../data/types';
import { DUNK_FORMAT, dunkEngine, dunkTotal, fmtNote, formatMax, leaderOf, publicRang, ranking, roundLabel, secondsLeft, useDunk, type DunkEngine, type DunkFormat, type DunkPassage } from '../lib/dunk';
import { prettyUrl, publicUrl } from '../lib/live';
import { QrCode } from './Broadcast';
import { CountdownRing, DunkerFace, RevealBoard, SlamName, dunkerOf } from './Dunk';

/* L'écran géant pendant le concours (régie → « Slam dunk »).
   1em = 1 % de la largeur de l'écran (fixé par /ecran). */

export default function DunkScreen({ t, engine: given, champion = false, format = DUNK_FORMAT }: { t: Tournament; engine?: DunkEngine; champion?: boolean; format?: DunkFormat }) {
  const engine = useMemo(() => given ?? dunkEngine(), [given]);
  const d = useDunk(engine, { withCount: true, poll: 5000 });
  const p = d.current;
  // le sacre ne passe jamais devant un passage en cours
  const crowned = champion && !d.running ? leaderOf(d.passages) : null;
  const phase = crowned ? 'champion' : !p ? 'attente' : p.status === 'vote' && secondsLeft(p, d.now()) <= 0 ? 'juges' : p.status;
  return (
    <div className="absolute inset-0">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_115%,rgba(255,80,50,0.42),transparent_60%)]" />
      {/* deux projecteurs qui balaient la salle */}
      <div className="dk-beam dk-beam-l" />
      <div className="dk-beam dk-beam-r" />
      {engine.kind !== 'live' && (
        <div className="absolute bottom-[1.6em] left-[3em] z-10 rounded-full bg-amber px-[1.2em] py-[0.35em] font-cond text-[1.1em] font-extrabold uppercase tracking-widest text-ink">{engine.kind === 'demo' ? 'Démonstration · tout est simulé' : 'Mode essai · cet appareil seulement'}</div>
      )}
      <AnimatePresence mode="wait">
        <motion.div key={`${p?.id ?? 0}-${phase}`} className="absolute inset-0" initial={{ opacity: 0, scale: 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
          {crowned && <Champion t={t} c={crowned} />}
          {!crowned && !p && <Attente f={format} />}
          {p && phase === 'annonce' && <Annonce t={t} p={p} />}
          {p && phase === 'vote' && <Vote t={t} p={p} left={secondsLeft(p, d.now())} count={d.count} />}
          {p && phase === 'juges' && <Juges t={t} p={p} count={d.count} f={format} />}
          {p && phase === 'revele' && <Verdict t={t} p={p} passages={d.passages} now={d.now()} f={format} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Qr({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="flex items-center gap-[1.4em] rounded-[1.4em] bg-ink/85 p-[1.3em] ring-1 ring-white/10 backdrop-blur">
      <QrCode value={publicUrl('/slam-dunk')} size={0} className="!h-[12em] !w-[12em] !rounded-[0.9em] !p-[0.7em]" />
      <div>
        <div className="font-display text-[2.8em] leading-none text-amber">{title}</div>
        <ul className="mt-[0.5em] space-y-[0.15em] font-cond text-[1.5em] font-bold uppercase tracking-wide text-chalk/80">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        <div className="mt-[0.5em] font-cond text-[1.3em] font-bold tracking-wider text-chalk/50">{prettyUrl('/slam-dunk')}</div>
      </div>
    </div>
  );
}

function Attente({ f }: { f: DunkFormat }) {
  return (
    <div className="absolute inset-0 flex items-center justify-between gap-[4em] px-[6em] pt-[5em]">
      <div>
        <div className="font-cond text-[2.2em] font-extrabold uppercase tracking-[0.45em] text-amber">Le concours va commencer</div>
        <div className="mt-[0.2em] font-display text-[10em] leading-[0.85]">
          SLAM DUNK
          <br />
          <span className="text-flame">CONTEST</span>
        </div>
        <div className="mt-[0.8em] font-cond text-[2.6em] font-extrabold uppercase tracking-wide">
          {f.juges} juge{f.juges > 1 ? 's' : ''}
          {f.public ? (
            <>
              {' '}+ <span className="text-flame-hot">le public, {publicRang(f)}</span>
            </>
          ) : (
            <span className="text-chalk/60"> · total sur {formatMax(f)}</span>
          )}
        </div>
      </div>
      {f.public ? (
        <Qr title={`Sois le ${publicRang(f)}`} lines={['Scanne le code', 'Note chaque dunk de 5 à 10', 'Un vote par téléphone']} />
      ) : (
        <Qr title="Suis le concours" lines={['Scanne le code', 'Chaque dunk en direct', 'Les notes et le classement']} />
      )}
    </div>
  );
}

function Dunker({ t, p, big = false }: { t: Tournament; p: DunkPassage; big?: boolean }) {
  const who = dunkerOf(t, p);
  return (
    <div className="flex items-center gap-[2em]">
      <motion.div className={big ? 'text-[2.6em]' : 'text-[1.5em]'} initial={{ scale: 0.3, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', damping: 13, stiffness: 160, delay: 0.1 }}>
        <DunkerFace {...who} />
      </motion.div>
      <div className="min-w-0">
        <div className={`font-cond font-extrabold uppercase tracking-[0.4em] text-amber ${big ? 'text-[2.2em]' : 'text-[1.6em]'}`}>{roundLabel(p.round)} · au dunk</div>
        <SlamName name={who.name} className={`font-display leading-[0.85] ${big ? 'text-[10em]' : 'text-[6em]'}`} />
        {who.team && <div className={`mt-[0.2em] font-cond font-bold uppercase tracking-widest text-chalk/65 ${big ? 'text-[2.4em]' : 'text-[1.8em]'}`}>{who.team.name}</div>}
      </div>
    </div>
  );
}

function DunkerLine({ t, p }: { t: Tournament; p: DunkPassage }) {
  const who = dunkerOf(t, p);
  return (
    <div className="flex items-center gap-[1.2em]">
      <div className="text-[0.9em]">
        <DunkerFace {...who} />
      </div>
      <div>
        <div className="font-cond text-[1.4em] font-extrabold uppercase tracking-[0.35em] text-amber">
          {roundLabel(p.round)}
          {who.team ? ` · ${who.team.name}` : ''}
        </div>
        <div className="font-display text-[4.6em] leading-[0.9]">{who.name}</div>
      </div>
    </div>
  );
}

function Annonce({ t, p }: { t: Tournament; p: DunkPassage }) {
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-[3em] px-[6em] pt-[4em]">
      <Dunker t={t} p={p} big />
      <div className="flex items-center justify-between">
        <div className="font-cond text-[2.6em] font-extrabold uppercase tracking-[0.2em] text-chalk/70">Prépare ton téléphone : le vote s’ouvre après le dunk</div>
        <Qr title="Prêt à noter ?" lines={['Scanne maintenant']} />
      </div>
    </div>
  );
}

function Vote({ t, p, left, count }: { t: Tournament; p: DunkPassage; left: number; count: number | null }) {
  return (
    <div className="absolute inset-0 flex items-center justify-between gap-[3em] px-[6em] pt-[5em]">
      <div className="flex-1">
        <Dunker t={t} p={p} />
        <motion.div className="mt-[1.2em] origin-left font-display text-[9em] leading-[0.85]" animate={{ scale: [1, 1.04, 1] }} transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}>
          VOTEZ <span className="text-blaze">!</span>
        </motion.div>
        <div className="mt-[0.4em] font-cond text-[2.4em] font-extrabold uppercase tracking-wide text-chalk/80">Note de 5 à 10 sur {prettyUrl('/slam-dunk')}</div>
        {count !== null && (
          <motion.div key={count} initial={{ scale: 1.08 }} animate={{ scale: 1 }} className="mt-[0.8em] inline-flex items-baseline gap-[0.4em] rounded-full bg-white/10 px-[1em] py-[0.3em]">
            <span className="font-display text-[4em] leading-none tabular-nums text-amber">{count}</span>
            <span className="font-cond text-[1.8em] font-bold uppercase tracking-widest text-chalk/70">vote{count > 1 ? 's' : ''}</span>
          </motion.div>
        )}
      </div>
      <div className="flex flex-col items-center gap-[2em]">
        <div className="text-[3em]">
          <CountdownRing left={left} total={p.voteSeconds} />
        </div>
        <QrCode value={publicUrl('/slam-dunk')} size={0} className="!h-[13em] !w-[13em] !rounded-[0.9em] !p-[0.7em]" />
      </div>
    </div>
  );
}

function Juges({ t, p, count, f }: { t: Tournament; p: DunkPassage; count: number | null; f: DunkFormat }) {
  const votes = p.status === 'juges' ? p.publicVotes : count;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-[2.4em] px-[6em] pt-[6em]">
      <DunkerLine t={t} p={p} />
      <div className="text-[2.2em]">
        <RevealBoard p={p} hidden format={f} />
      </div>
      <div className="font-cond text-[2.2em] font-extrabold uppercase tracking-[0.15em] text-chalk/70">
        {f.public || votes ? `Vote clos${votes ? ` · ${votes} vote${votes > 1 ? 's' : ''}` : ''} · ` : ''}les juges délibèrent…
      </div>
    </div>
  );
}

/** Le sacre : le vainqueur de la finale, confettis, et le podium. */
function Champion({ t, c }: { t: Tournament; c: NonNullable<ReturnType<typeof leaderOf>> }) {
  const who = dunkerOf(t, c.top);
  const tied = c.tie ? c.board.filter((x) => dunkTotal(x) === dunkTotal(c.top)) : [];
  const others = c.board.slice(c.tie ? tied.length : 1, 3);
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(247,168,35,0.32),transparent_60%)]" />
      <Confetti colors={['#f7a823', '#ee4f14', '#f4efe6', who.team?.color ?? '#ff6b2c']} />
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-[5em] text-center">
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="font-cond text-[2.2em] font-extrabold uppercase tracking-[0.5em] text-amber">
          Slam dunk contest · {roundLabel(c.round)}
        </motion.div>
        {c.tie ? (
          <>
            <motion.div initial={{ scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} className="mt-[0.25em] font-display text-[12em] leading-[0.85]">
              ÉGALITÉ
            </motion.div>
            <div className="mt-[0.6em] font-cond text-[3em] font-extrabold uppercase tracking-wide">{tied.map((x) => dunkerOf(t, x).name).join(' · ')}</div>
            <div className="mt-[0.4em] font-cond text-[2em] font-bold uppercase tracking-[0.2em] text-chalk/65">{fmtNote(dunkTotal(c.top))} points chacun · le jury départage</div>
          </>
        ) : (
          <>
            <motion.div initial={{ scale: 1.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} className="mt-[0.25em] font-display text-[11em] leading-[0.85] text-amber drop-shadow-[0_0_0.25em_rgba(247,168,35,0.45)]">
              CHAMPION
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.7, ease: [0.16, 1, 0.3, 1] }} className="mt-[1.6em] flex items-center gap-[2em]">
              <div className="text-[2.4em]">
                <DunkerFace {...who} />
              </div>
              <div className="text-left">
                <div className="font-display text-[7.5em] leading-[0.85]">{who.name}</div>
                <div className="mt-[0.3em] flex items-baseline gap-[0.6em] font-cond text-[2.2em] font-extrabold uppercase tracking-widest text-chalk/70">
                  {who.team && <span>{who.team.name} ·</span>}
                  <span className="font-display text-[1.6em] tracking-normal text-chalk tabular-nums">{fmtNote(dunkTotal(c.top))}</span> pts
                </div>
              </div>
            </motion.div>
          </>
        )}
        {others.length > 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.4, duration: 0.6 }} className="mt-[2.4em] flex gap-[1.2em]">
            {others.map((x, i) => (
              <div key={x.id} className="flex items-center gap-[0.8em] rounded-full bg-white/[0.06] px-[1.4em] py-[0.5em] ring-1 ring-white/10">
                <span className="font-display text-[2.2em] leading-none text-chalk/45">{i + (c.tie ? tied.length : 1) + 1}</span>
                <span className="font-cond text-[1.9em] font-extrabold uppercase">{dunkerOf(t, x).name}</span>
                <span className="font-display text-[2.2em] leading-none tabular-nums text-chalk/80">{fmtNote(dunkTotal(x))}</span>
              </div>
            ))}
          </motion.div>
        )}
      </div>
    </div>
  );
}

/** Pluie de confettis (CSS, sans bibliothèque). */
function Confetti({ colors }: { colors: string[] }) {
  const bits = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        x: Math.random() * 100,
        w: 0.5 + Math.random() * 0.7,
        h: 0.9 + Math.random() * 1.2,
        delay: Math.random() * 2.4,
        dur: 3.2 + Math.random() * 2.6,
        spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 540),
        drift: (Math.random() - 0.5) * 12,
        color: colors[i % colors.length],
      })),
    [colors.join()], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {bits.map((b, i) => (
        <motion.span
          key={i}
          className="absolute top-0 rounded-[0.12em]"
          style={{ left: `${b.x}%`, width: `${b.w}em`, height: `${b.h}em`, background: b.color }}
          initial={{ y: '-3em', x: 0, rotate: 0, opacity: 1 }}
          animate={{ y: '72em', x: `${b.drift}em`, rotate: b.spin, opacity: [1, 1, 0.8] }}
          transition={{ delay: b.delay, duration: b.dur, ease: 'easeIn', repeat: Infinity, repeatDelay: Math.random() * 1.5 }}
        />
      ))}
    </div>
  );
}

function Verdict({ t, p, passages, now, f }: { t: Tournament; p: DunkPassage; passages: DunkPassage[]; now: number; f: DunkFormat }) {
  const [instant] = useState(() => !p.revealedAt || now - p.revealedAt > 20000);
  const board = ranking(passages, p.round).slice(0, 5);
  return (
    <div className="absolute inset-0 flex items-center gap-[3em] px-[4em] pb-[2em] pt-[7em]">
      <div className="flex flex-1 flex-col items-center gap-[1.8em]">
        <DunkerLine t={t} p={p} />
        <div className={board.length > 1 ? 'text-[1.65em]' : 'text-[2em]'}>
          <RevealBoard p={p} instant={instant} format={f} />
        </div>
      </div>
      {board.length > 1 && (
        <motion.div className="w-[27em] shrink-0 rounded-[1.4em] bg-ink/80 p-[1.6em] ring-1 ring-white/10" initial={{ opacity: instant ? 1 : 0, x: instant ? 0 : 40 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: instant ? 0 : 5 }}>
          <div className="font-cond text-[1.6em] font-extrabold uppercase tracking-[0.3em] text-amber">Classement · {roundLabel(p.round)}</div>
          <ol className="mt-[1em] space-y-[0.6em]">
            {board.map((x, i) => (
              <li key={x.id} className={`flex items-center gap-[1em] rounded-[0.7em] px-[0.8em] py-[0.5em] ${x.id === p.id ? 'bg-amber/20 ring-1 ring-amber/60' : ''}`}>
                <span className={`w-[1.4em] font-display text-[2.4em] leading-none ${i === 0 ? 'text-amber' : 'text-chalk/45'}`}>{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-cond text-[2em] font-extrabold uppercase">{dunkerOf(t, x).name}</span>
                <span className="font-display text-[2.6em] leading-none tabular-nums">{fmtNote(dunkTotal(x))}</span>
              </li>
            ))}
          </ol>
        </motion.div>
      )}
    </div>
  );
}

