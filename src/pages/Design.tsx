import { useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, Eye, Flame, Megaphone, Play, RotateCcw, Share2, Shield, Smartphone, Trophy, Tv, Users, X } from 'lucide-react';
import { useTournament } from '../data/store';
import { finalOf, matchMvp } from '../lib/stats';
import { publicUrl } from '../lib/live';
import { Avatar, CountUp, LiveBadge, Pill, TeamLogo } from '../components/ui';
import { FoulPips, QrCode, ScoreBug } from '../components/Broadcast';
import HoloCard from '../components/HoloCard';
import { TeamReveal } from '../components/TeamReveal';
import { TribuneDuel, useSimDuel } from '../components/TribuneDuel';
import { Status } from '../admin/ui';

/* ------------------------------------------------------------------
   /design — le système Hoops Battle, vivant.
   Les composants affichés ici sont les vrais composants du site,
   alimentés par les vraies données de l'Édition I.
------------------------------------------------------------------- */

const COLORS: { name: string; v: string; role: string }[] = [
  { name: 'ink', v: '#05070f', role: 'Fond principal. La nuit du terrain.' },
  { name: 'night', v: '#0a0f1f', role: 'Fonds secondaires, pied de page.' },
  { name: 'deep', v: '#0f1730', role: 'Surfaces profondes, dégradés.' },
  { name: 'chalk', v: '#f4f1ea', role: 'Texte. Un blanc craie, jamais pur.' },
  { name: 'muted', v: '#8b93a7', role: 'Texte discret, légendes.' },
  { name: 'crimson', v: '#e0185a', role: 'L’action : boutons, « BATTLE », direct.' },
  { name: 'crimson-hot', v: '#ff3d7a', role: 'Survol, erreurs, alertes.' },
  { name: 'amber', v: '#f7a823', role: 'Le ballon : titres d’étape, records, champions.' },
  { name: 'amber-hot', v: '#ffc34d', role: 'Reflets, dégradés dorés.' },
  { name: 'navy', v: '#123c8c', role: 'La marque (logo), informations.' },
  { name: 'navy-bright', v: '#2f6bff', role: 'Encadrés d’aide, liens d’info.' },
  { name: 'win', v: '#29d391', role: 'Victoire, « prêt », validé.' },
];

const SECTIONS = [
  ['principes', 'Principes'],
  ['couleurs', 'Couleurs'],
  ['typo', 'Typographie'],
  ['composants', 'Composants'],
  ['mouvement', 'Mouvement'],
  ['formats', 'Formats'],
  ['voix', 'Voix'],
] as const;

export default function Design() {
  const { t, ratingsByEdition } = useTournament();
  const tt = t!;
  const final = finalOf(tt, 1);
  const a = final ? tt.teams.get(final.teamA ?? -1) : undefined;
  const b = final ? tt.teams.get(final.teamB ?? -1) : undefined;
  const mvpLine = final ? matchMvp(tt, final) : null;
  const mvp = mvpLine ? tt.players.get(mvpLine.playerId) : undefined;
  const ratings = mvp ? ratingsByEdition(1).get(mvp.id) : undefined;
  const noLogo = [...tt.teams.values()].find((x) => !x.logo && x.name !== 'À déterminer');
  const noPhoto = [...tt.players.values()].find((p) => !p.avatar);

  return (
    <div className="pb-10 pt-24 md:pt-32">
      <header className="mx-auto max-w-7xl px-4 md:px-8">
        <div className="eyebrow">Design system · V3</div>
        <h1 className="font-display text-6xl md:text-9xl">
          Le système <span className="text-crimson">Hoops Battle</span>
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-chalk/70">
          Tout ce qui fait qu’un écran ressemble à Hoops Battle, du téléphone dans les gradins à l’écran géant. Les composants ci-dessous sont les vrais, branchés sur les vraies données de l’Édition I.
        </p>
      </header>

      <nav className="no-scrollbar sticky top-16 z-30 mt-8 flex gap-2 overflow-x-auto border-y border-white/5 bg-ink/85 px-4 py-3 backdrop-blur md:top-20 md:px-8">
        <div className="mx-auto flex w-full max-w-7xl gap-2">
          {SECTIONS.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="whitespace-nowrap rounded-full bg-white/5 px-4 py-1.5 font-cond text-sm font-bold uppercase tracking-wider text-chalk/70 ring-1 ring-white/10 hover:bg-white/10 hover:text-chalk">
              {label}
            </a>
          ))}
        </div>
      </nav>

      {/* ---------------- principes ---------------- */}
      <Block id="principes" n="01" title="Principes" sub="Cinq règles. Quand on hésite, on revient ici.">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[
            ['Rien de faux', 'Pas de date, de score, de photo ni de chiffre inventé. Ce qui est simulé porte l’étiquette « Simulation ». Ce qui n’existe pas encore est dit : « Dates bientôt annoncées ».'],
            ['Le terrain d’abord', 'On conçoit pour un téléphone en plein soleil, dans une tribune, en 3G : gros textes, grandes zones à toucher, pages légères, tout marche même si la 3D ne charge pas.'],
            ['Le spectacle, au service du jeu', 'L’énergie d’une retransmission : typographie massive, couleurs franches, mouvements qui claquent. Mais chaque animation raconte quelque chose (un panier, une entrée, un record).'],
            ['Chaque écran à son échelle', 'Pixels sur le téléphone, em sur l’écran géant et dans les films : le même composant s’affiche net de la poche jusqu’au vidéoprojecteur.'],
            ['Une seule voix', 'Le tutoiement, des phrases courtes, du français du Congo. On parle comme le speaker du tournoi, pas comme un formulaire administratif.'],
          ].map(([h, d], i) => (
            <div key={h} className="panel p-6">
              <div className="font-display text-5xl text-crimson">{String(i + 1).padStart(2, '0')}</div>
              <div className="mt-3 font-display text-3xl">{h}</div>
              <p className="mt-2 text-sm text-chalk/65">{d}</p>
            </div>
          ))}
        </div>
      </Block>

      {/* ---------------- couleurs ---------------- */}
      <Block id="couleurs" n="02" title="Couleurs" sub="Tirées du logo : la marine du maillot, l’ambre du ballon, le cramoisi du titre. Clique pour copier.">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {COLORS.map((c) => (
            <Swatch key={c.name} {...c} />
          ))}
        </div>
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="panel p-6">
            <div className="eyebrow">Proportions</div>
            <div className="mt-4 flex h-10 overflow-hidden rounded-full">
              {[
                ['#05070f', 62],
                ['#0f1730', 14],
                ['#f4f1ea', 10],
                ['#e0185a', 7],
                ['#f7a823', 5],
                ['#29d391', 2],
              ].map(([c, w]) => (
                <div key={c} style={{ background: c as string, width: `${w}%` }} />
              ))}
            </div>
            <p className="mt-3 text-sm text-chalk/60">La nuit domine. Le cramoisi et l’ambre sont des épices : s’ils sont partout, plus rien ne ressort.</p>
          </div>
          <div className="panel p-6">
            <div className="eyebrow">Couleurs d’équipe</div>
            <div className="mt-4 flex flex-wrap gap-2">
              {['#e0185a', '#f7a823', '#2f6bff', '#29d391', '#a855f7', '#ff6b35', '#14b8a6', '#facc15', '#ec4899', '#60a5fa'].map((c) => (
                <span key={c} className="h-8 w-8 rounded-full ring-2 ring-white/10" style={{ background: c }} title={c} />
              ))}
            </div>
            <p className="mt-3 text-sm text-chalk/60">Chaque équipe garde sa couleur partout (logo, score, écran géant, film). Sans couleur saisie, elle en reçoit une de cette palette. Dans le film du match, une couleur trop foncée pour être lue en texte est éclaircie automatiquement.</p>
          </div>
        </div>
      </Block>

      {/* ---------------- typo ---------------- */}
      <Block id="typo" n="03" title="Typographie" sub="Trois familles, trois rôles. Jamais une quatrième.">
        <div className="space-y-4">
          <TypeRow name="Anton" role="Titres, scores, noms. Toujours en capitales." cls="font-display" sample="Hoops Battle 50–48" size="text-6xl md:text-8xl" />
          <TypeRow name="Barlow Condensed" role="Étiquettes, sur-titres, boutons, chiffres de contexte. Gras, espacé." cls="font-cond font-extrabold uppercase tracking-[0.2em]" sample="Score final · la finale" size="text-2xl md:text-4xl" />
          <TypeRow name="Inter" role="Le texte courant : phrases, explications, formulaires." cls="font-sans" sample="Le week-end des champions, à Pointe-Noire." size="text-xl md:text-2xl" />
        </div>
        <div className="panel mt-6 overflow-x-auto p-6">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="font-cond text-xs uppercase tracking-[0.2em] text-chalk/45">
              <tr>
                <th className="pb-3">Niveau</th>
                <th className="pb-3">Exemple</th>
                <th className="pb-3">Classe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {[
                ['Titre de page', <span className="font-display text-5xl">Les équipes</span>, 'font-display text-7xl md:text-9xl'],
                ['Titre de section', <span className="font-display text-3xl">Le classement</span>, 'font-display text-4xl md:text-6xl'],
                ['Sur-titre', <span className="eyebrow">Édition II · préparation</span>, '.eyebrow'],
                ['Chiffre', <span className="stat-num text-4xl text-amber">26</span>, '.stat-num (chiffres tabulaires)'],
                ['Texte', <span className="text-chalk/75">Une phrase courte qui explique.</span>, 'text-base text-chalk/75'],
              ].map(([l, ex, c]) => (
                <tr key={l as string}>
                  <td className="py-3 pr-4 font-cond font-bold uppercase text-chalk/60">{l}</td>
                  <td className="py-3 pr-4">{ex}</td>
                  <td className="py-3">
                    <code className="text-xs text-chalk/50">{c}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Block>

      {/* ---------------- composants ---------------- */}
      <Block id="composants" n="04" title="Composants" sub="Les briques du site. Mêmes composants, mêmes données que les pages publiques.">
        <div className="grid gap-4 lg:grid-cols-2">
          <Spec title="Boutons" where="Une action principale par écran, en cramoisi.">
            <div className="flex flex-wrap gap-3">
              <button className="btn btn-primary">
                <Play size={16} className="fill-current" /> Principal
              </button>
              <button className="btn btn-amber">
                <Share2 size={16} /> Partage
              </button>
              <button className="btn btn-ghost">Secondaire</button>
            </div>
          </Spec>
          <Spec title="Pastilles et états" where="Filtres, direct, préparation.">
            <div className="flex flex-wrap items-center gap-2">
              <Pill active>Tous</Pill>
              <Pill>Finale</Pill>
              <LiveBadge label="Live · 2e MT" />
              <Status state="ok" />
              <Status state="partial" />
              <Status state="todo" />
              <span className="rounded-full bg-amber/15 px-3 py-1 font-cond text-xs font-extrabold uppercase tracking-[0.2em] text-amber ring-1 ring-amber/40">Simulation</span>
            </div>
          </Spec>
          <Spec title="Logos et visages" where="Sans image, des initiales sur la couleur de l’équipe. Jamais de fausse photo.">
            <div className="flex flex-wrap items-center gap-4">
              {a && <TeamLogo team={a} size={64} ring />}
              {noLogo && <TeamLogo team={noLogo} size={64} />}
              {mvp && <Avatar src={mvp.avatar} name={mvp.name} size={64} color={a?.color} />}
              {noPhoto && <Avatar src={null} name={noPhoto.name} size={64} color={tt.teams.get(noPhoto.teamId ?? -1)?.color} />}
            </div>
          </Spec>
          <Spec title="Score incrusté" where="Live, YouTube, écran géant. Ici : la vraie finale de l’Édition I.">
            {final && <ScoreBug t={tt} m={final} />}
            <div className="mt-4 flex items-center gap-6">
              <FoulPips n={3} />
              <span className="text-xs text-chalk/50">fautes d’équipe (5 = bonus)</span>
            </div>
          </Spec>
          <Spec title="Chiffres qui comptent" where="Les nombres montent à l’arrivée à l’écran.">
            <div className="flex items-end gap-8">
              <div>
                <div className="stat-num text-6xl text-amber">
                  <CountUp to={26} />
                </div>
                <div className="font-cond text-xs font-bold uppercase tracking-widest text-chalk/50">lancers francs</div>
              </div>
              <div>
                <div className="stat-num text-6xl">
                  <CountUp to={50} />
                </div>
                <div className="font-cond text-xs font-bold uppercase tracking-widest text-chalk/50">points</div>
              </div>
            </div>
          </Spec>
          <Spec title="QR code" where="La passerelle tribune ↔ téléphone, partout sur l’écran géant.">
            <div className="flex items-center gap-4">
              <QrCode value={publicUrl('/live')} size={96} />
              <p className="text-sm text-chalk/60">Toujours accompagné d’une phrase d’action : « Scanne, appuie sur 🔥, regarde l’écran ».</p>
            </div>
          </Spec>
          {mvp && (
            <Spec title="Carte joueur" where="À collectionner et partager. Penche ton téléphone.">
              <div className="mx-auto w-56">
                <HoloCard player={mvp} team={a ?? null} ratings={ratings} edition="Édition I" />
              </div>
            </Spec>
          )}
          <Spec title="Icônes" where="Lucide, trait de 2 px, 14 à 22 px. Une icône accompagne un mot, elle ne le remplace pas.">
            <div className="flex flex-wrap gap-4 text-chalk/80">
              {[Play, Share2, Trophy, Tv, Smartphone, Flame, Megaphone, Users, Shield, Eye, Check, X].map((I, i) => (
                <span key={i} className="grid h-11 w-11 place-items-center rounded-xl bg-white/5 ring-1 ring-white/10">
                  <I size={20} />
                </span>
              ))}
            </div>
          </Spec>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {a && <RevealDemo team={a} />}
          {a && b && <DuelDemo a={a} b={b} />}
        </div>
      </Block>

      {/* ---------------- mouvement ---------------- */}
      <Block id="mouvement" n="05" title="Mouvement" sub="Deux courbes, trois durées, un ressort. Le mouvement suit le jeu : il claque, puis il se pose.">
        <MotionDemo />
      </Block>

      {/* ---------------- formats ---------------- */}
      <Block id="formats" n="06" title="Formats" sub="Un même contenu, cinq destinations.">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          {[
            { name: 'Téléphone', size: '390 × 844', ratio: '9 / 19.5', note: 'Le site : pixels, tout se touche au pouce.' },
            { name: 'Story', size: '1080 × 1920', ratio: '9 / 16', note: 'Cartes et films à partager sur Instagram, WhatsApp.' },
            { name: 'Post', size: '1080 × 1350', ratio: '4 / 5', note: 'Cartes pour le fil Instagram.' },
            { name: 'Écran géant', size: '1920 × 1080', ratio: '16 / 9', note: 'En em : 1 em = 1 % de la largeur. Net sur tout vidéoprojecteur.' },
            { name: 'Incrustation', size: '1920 × 1080', ratio: '16 / 9', note: 'Fond transparent, au-dessus du direct YouTube (OBS).' },
          ].map((f) => (
            <div key={f.name} className="flex flex-col">
              <div className="flex h-48 items-end">
                <div className="grid place-items-center rounded-xl bg-gradient-to-br from-deep to-night ring-1 ring-white/15" style={f.ratio.startsWith('16') ? { aspectRatio: f.ratio, width: '100%' } : { aspectRatio: f.ratio, height: '100%' }}>
                  <span className="font-cond text-sm font-bold text-chalk/40">{f.ratio.replace(/\s/g, '').replace('/', ':')}</span>
                </div>
              </div>
              <div className="mt-3 font-display text-2xl">{f.name}</div>
              <div className="font-cond text-sm font-bold text-amber">{f.size}</div>
              <p className="mt-1 text-xs text-chalk/55">{f.note}</p>
            </div>
          ))}
        </div>
      </Block>

      {/* ---------------- voix ---------------- */}
      <Block id="voix" n="07" title="Voix" sub="Comme le speaker du tournoi : chaleureux, direct, jamais menteur.">
        <div className="grid gap-3">
          {[
            ['Dates bientôt annoncées', 'Rendez-vous le 15 janvier ! (si rien n’est signé)'],
            ['Le casting de l’Édition II arrive', '20 équipes déjà inscrites (si ce n’est pas vrai)'],
            ['Touche pour avancer', 'Cliquez ici pour continuer'],
            ['Choisi par les stats · le plus grand impact du match', 'Élu MVP (si personne n’a voté)'],
            ['Chiffres simulés · aperçu de l’interface', 'Un classement inventé, sans étiquette'],
          ].map(([ok, no]) => (
            <div key={ok} className="grid gap-2 md:grid-cols-2">
              <div className="flex items-start gap-3 rounded-2xl bg-win/10 p-4 ring-1 ring-win/25">
                <Check size={18} className="mt-0.5 shrink-0 text-win" />
                <span className="font-cond text-lg font-bold uppercase">{ok}</span>
              </div>
              <div className="flex items-start gap-3 rounded-2xl bg-crimson/10 p-4 ring-1 ring-crimson/25">
                <X size={18} className="mt-0.5 shrink-0 text-crimson-hot" />
                <span className="text-chalk/70 line-through decoration-crimson/60">{no}</span>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-8 text-sm text-chalk/45">Ce système vit dans le code : les jetons dans src/index.css (@theme), les composants dans src/components. Changer une couleur là-bas la change partout.</p>
      </Block>
    </div>
  );
}

function Block({ id, n, title, sub, children }: { id: string; n: string; title: string; sub: string; children: ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-7xl scroll-mt-36 px-4 pt-20 md:px-8 md:pt-28">
      <div className="mb-8 flex items-end gap-5">
        <span className="font-display text-6xl text-white/10 md:text-8xl">{n}</span>
        <div>
          <h2 className="font-display text-4xl md:text-6xl">{title}</h2>
          <p className="mt-1 max-w-2xl text-chalk/60">{sub}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function Swatch({ name, v, role }: { name: string; v: string; role: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard?.writeText(v).catch(() => {});
        setOk(true);
        setTimeout(() => setOk(false), 1200);
      }}
      className="group overflow-hidden rounded-2xl bg-white/[0.03] text-left ring-1 ring-white/10 transition hover:ring-white/25"
    >
      <div className="relative h-24" style={{ background: v }}>
        <span className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-black/40 text-white opacity-0 transition group-hover:opacity-100">{ok ? <Check size={14} /> : <Copy size={14} />}</span>
      </div>
      <div className="p-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-cond text-base font-extrabold uppercase">{name}</span>
          <code className="text-xs text-chalk/50">{v}</code>
        </div>
        <div className="mt-1 text-xs text-chalk/55">{role}</div>
      </div>
    </button>
  );
}

function TypeRow({ name, role, cls, sample, size }: { name: string; role: string; cls: string; sample: string; size: string }) {
  return (
    <div className="panel grid gap-4 p-6 md:grid-cols-[220px_1fr] md:items-center">
      <div>
        <div className="font-cond text-xl font-extrabold uppercase">{name}</div>
        <div className="text-sm text-chalk/55">{role}</div>
      </div>
      <div className={`${cls} ${size} min-w-0 truncate`}>{sample}</div>
    </div>
  );
}

function Spec({ title, where, children }: { title: string; where: string; children: ReactNode }) {
  return (
    <div className="panel flex flex-col p-6">
      <div className="mb-1 font-cond text-lg font-extrabold uppercase tracking-wide">{title}</div>
      <div className="mb-5 text-sm text-chalk/50">{where}</div>
      <div className="flex-1">{children}</div>
    </div>
  );
}

function RevealDemo({ team }: { team: Parameters<typeof TeamReveal>[0]['team'] }) {
  const [k, setK] = useState(0);
  return (
    <div className="panel overflow-hidden !p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <div className="font-cond text-lg font-extrabold uppercase tracking-wide">La Révélation</div>
          <div className="text-sm text-chalk/50">L’entrée d’une équipe, sur l’écran géant et en story.</div>
        </div>
        <button onClick={() => setK((x) => x + 1)} className="inline-flex items-center gap-1.5 font-cond text-xs font-bold uppercase tracking-wider text-amber">
          <RotateCcw size={13} /> Rejouer
        </button>
      </div>
      <div className="@container relative aspect-video bg-ink">
        <div key={k} className="absolute inset-0" style={{ fontSize: '1cqw' }}>
          <TeamReveal team={team} label="Champion · Édition I" />
        </div>
      </div>
    </div>
  );
}

function DuelDemo({ a, b }: { a: Parameters<typeof TribuneDuel>[0]['a']; b: Parameters<typeof TribuneDuel>[0]['b'] }) {
  const sim = useSimDuel(5);
  return (
    <div className="panel overflow-hidden !p-0">
      <div className="px-6 py-4">
        <div className="font-cond text-lg font-extrabold uppercase tracking-wide">Le duel des tribunes</div>
        <div className="text-sm text-chalk/50">Prototype : équipes réelles, chiffres simulés.</div>
      </div>
      <div className="@container relative aspect-video">
        <div className="absolute inset-0" style={{ fontSize: '1cqw' }}>
          <TribuneDuel a={a} b={b} share={sim.share} fireA={sim.fireA} fireB={sim.fireB} sim />
        </div>
      </div>
    </div>
  );
}

function MotionDemo() {
  const [k, setK] = useState(0);
  const items = [
    { name: 'Snap', curve: 'cubic-bezier(0.2, 0.9, 0.1, 1)', use: 'Boutons, onglets, tout ce qu’on touche.', t: { duration: 0.35, ease: [0.2, 0.9, 0.1, 1] as const } },
    { name: 'Out-expo', curve: 'cubic-bezier(0.16, 1, 0.3, 1)', use: 'Entrées de sections, titres, cartes.', t: { duration: 0.8, ease: [0.16, 1, 0.3, 1] as const } },
    { name: 'Ressort', curve: 'spring · amortissement 12 · raideur 140', use: 'Ce qui « claque » : logo révélé, score, trophée.', t: { type: 'spring' as const, damping: 12, stiffness: 140 } },
  ];
  return (
    <div>
      <div className="grid gap-4 md:grid-cols-3">
        {items.map((it) => (
          <div key={it.name} className="panel p-6">
            <div className="font-display text-3xl">{it.name}</div>
            <code className="text-xs text-chalk/50">{it.curve}</code>
            <div className="relative mt-5 h-12 rounded-full bg-white/5">
              <motion.div key={k} className="absolute left-1 top-1 h-10 w-10 rounded-full bg-amber" initial={{ x: 0 }} animate={{ x: 'calc(100% * 0 + 220px)' }} transition={it.t} />
            </div>
            <p className="mt-4 text-sm text-chalk/60">{it.use}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <button onClick={() => setK((x) => x + 1)} className="btn btn-ghost">
          <RotateCcw size={16} /> Rejouer
        </button>
        <p className="text-sm text-chalk/55">Durées : 150 ms (retour au toucher) · 350 ms (interface) · 600 à 900 ms (entrées). Si le téléphone demande moins d’animations, on les coupe.</p>
      </div>
    </div>
  );
}
