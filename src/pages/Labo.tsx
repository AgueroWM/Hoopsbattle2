import { Link } from 'react-router';
import { motion } from 'motion/react';
import { ArrowUpRight, Clapperboard, Gauge, LayoutGrid, Megaphone, Palette, Play, Settings2, SlidersHorizontal, Sparkles, Tv, type LucideIcon } from 'lucide-react';
import { useTournament } from '../data/store';
import { EVENT } from '../config/event';
import { finalOf } from '../lib/stats';
import { Reveal } from '../components/ui';
import { ADMIN_PATH, CONSOLE_PATH } from '../config/acces';

/* ------------------------------------------------------------------
   /labo — le hub des idées. Le site suit le fan pendant tout le tournoi :
   AVANT (l'attente) · PENDANT (le match) · APRÈS (le souvenir),
   plus les COULISSES (ce que l'organisation utilise).
   Chaque idée dit honnêtement où elle en est et ce qu'il reste à brancher.
------------------------------------------------------------------- */

type State = 'pret' | 'demo' | 'proto' | 'choix' | 'base';

const STATE: Record<State, { label: string; cls: string; help: string }> = {
  pret: { label: 'Prêt', cls: 'bg-win text-ink', help: 'Marche déjà avec les vraies données.' },
  demo: { label: 'Prêt en démo', cls: 'bg-amber/20 text-amber ring-1 ring-amber/40', help: 'Tout fonctionne, mais les changements restent sur cet appareil tant que la base n’est pas branchée.' },
  proto: { label: 'Prototype', cls: 'bg-flame/20 text-flame-hot ring-1 ring-flame/40', help: 'L’interface est là ; une partie des chiffres est simulée (et marquée comme telle).' },
  choix: { label: 'À choisir', cls: 'bg-navy-bright/20 text-[#8fb0ff] ring-1 ring-navy-bright/40', help: 'Plusieurs versions à comparer : c’est à toi de trancher.' },
  base: { label: 'Attend la base', cls: 'bg-white/10 text-chalk/75 ring-1 ring-white/20', help: 'Construit, mais ne s’ouvre qu’une fois la base branchée.' },
};

interface Idea {
  icon: LucideIcon;
  title: string;
  pitch: string;
  state: State;
  links: { to: string; label: string }[];
  todo: string[];
  isNew?: boolean;
}

export default function Labo() {
  const { t } = useTournament();
  const f = t ? finalOf(t, EVENT.currentEdition - 1) : null;

  const AXES: { id: string; name: string; when: string; line: string; ideas: Idea[] }[] = [
    {
      id: 'avant',
      name: 'Avant',
      when: 'Les semaines d’attente',
      line: 'Donner envie de venir et de choisir son camp.',
      ideas: [
        {
          icon: Play,
          title: 'L’intro du site',
          pitch: 'Choisie : Cinéma, le film 3D aux couleurs du tournoi, logo HB sur le ballon et en bord de terrain du début à la fin. « Tire pour entrer » (3D jouable) est mis de côté pour un autre usage.',
          state: 'pret',
          links: [{ to: '/?intro', label: 'Revoir le film' }, { to: '/labo/intro', label: 'Comparer les deux' }],
          todo: [
            'Réutiliser « Tire pour entrer » ailleurs : par exemple le tir du public à la mi-temps (le score s’affiche sur l’écran géant), ou un tir à réussir pour débloquer sa carte de supporter.',
            'Avec les visuels des organisateurs : glisser les affiches de l’Édition III dans le film.',
          ],
          isNew: true,
        },
        {
          icon: Sparkles,
          title: 'La Révélation des équipes',
          pitch: 'Chaque équipe de l’Édition III est annoncée comme une signature : son logo claque sur l’écran géant et en story, la page Équipes se remplit.',
          state: 'demo',
          links: [
            { to: `${ADMIN_PATH}/equipes`, label: 'Annoncer une équipe' },
            { to: '/equipes', label: 'Page Équipes' },
          ],
          todo: ['Lancer les fichiers de supabase/nouveau-projet pour que les annonces soient vues par tout le monde.'],
          isNew: true,
        },
        {
          icon: Megaphone,
          title: 'La Battle des Tribunes',
          pitch: 'Le tournoi se joue aussi dans les gradins : chaque fan choisit sa tribune, ses votes, pronostics et 🔥 lui rapportent des points. À la finale : le titre de Meilleur public.',
          state: 'proto',
          links: [{ to: '/tribunes', label: 'Voir le prototype' }],
          todo: ['Tables « tribunes » et « points » dans Supabase, points comptés par la base (pas par le téléphone).', 'QR de présence sur l’écran géant (bonus « présent au terrain »).', 'Brancher le duel et le classement sur les vrais 🔥.'],
          isNew: true,
        },
      ],
    },
    {
      id: 'pendant',
      name: 'Pendant',
      when: 'Le week-end du tournoi',
      line: 'Faire vivre le terrain, dans les gradins comme sur les téléphones.',
      ideas: [
        {
          icon: Tv,
          title: 'La régie de l’écran géant',
          pitch: 'Depuis un téléphone, l’organisation prend la main sur l’écran : message (MI-TEMPS, TEMPS MORT…), équipe à l’honneur, faites du bruit, partenaires, pause, bandeau défilant.',
          state: 'demo',
          links: [
            { to: `${ADMIN_PATH}/regie`, label: 'Ouvrir la régie' },
            { to: '/ecran', label: 'Écran géant' },
          ],
          todo: ['En démo, la régie pilote l’écran ouvert dans le même navigateur. Une fois la base prête (01_schema.sql), elle pilote l’écran géant depuis n’importe quel appareil.'],
          isNew: true,
        },
        {
          icon: Gauge,
          title: 'La table de marque',
          pitch: 'La console du match : chaque panier, rebond, passe ou faute saisi au bord du terrain met à jour le score et les stats, repris en direct par le live, l’écran géant et l’incrustation YouTube. Si le réseau coupe, rien n’est perdu.',
          state: 'base',
          links: [{ to: CONSOLE_PATH, label: 'Espace staff' }],
          todo: ['Brancher le site sur Supabase et créer les comptes « table de marque » (README Supabase, étapes 3 et 4).'],
        },
      ],
    },
    {
      id: 'apres',
      name: 'Après',
      when: 'Le lendemain, et pour longtemps',
      line: 'Transformer chaque match en souvenir qu’on partage.',
      ideas: [
        {
          icon: Clapperboard,
          title: 'Le film du match',
          pitch: 'Chaque match terminé devient une story de 8 écrans, écrite à partir des vraies stats : score, duel des meilleurs marqueurs, homme du match, le chiffre fou, le parcours, les champions.',
          state: 'pret',
          links: f ? [{ to: `/match/${f.id}/film`, label: 'Le film de la finale' }] : [{ to: '/matchs', label: 'Choisir un match' }],
          todo: ['La « série » (le run) apparaît pour les matchs de l’Édition III dont la table de marque saisit les actions.', 'À construire si tu le veux : l’export en vidéo pour poster le film en story.'],
          isNew: true,
        },
        {
          icon: LayoutGrid,
          title: 'Cartes joueurs et hommage',
          pitch: 'Une carte holographique par joueur, calculée sur ses stats, et la page mémoire de l’Édition II.',
          state: 'pret',
          links: [
            { to: '/joueurs', label: 'Les joueurs' },
            { to: '/edition-2', label: 'Hommage Édition II' },
          ],
          todo: [],
        },
      ],
    },
    {
      id: 'coulisses',
      name: 'Coulisses',
      when: 'Pour l’organisation',
      line: 'Tout régler sans toucher au code ni à la base.',
      ideas: [
        {
          icon: Settings2,
          title: 'L’espace organisation',
          pitch: 'Un tableau de bord qui dit ce qui est prêt pour le jour J, puis : dates et lieu, équipes, joueurs, calendrier, régie, comptes du staff.',
          state: 'demo',
          links: [{ to: ADMIN_PATH, label: 'Ouvrir l’espace organisation' }],
          todo: ['Le site est déjà branché sur le nouveau projet Supabase « Hoop’s game 2 ».', 'Dans Supabase → SQL Editor : lancer 01_schema.sql, 02_archive_edition1.sql, puis 03_premier_compte_direction.sql (dossier supabase/nouveau-projet).', 'Ensuite, donner les accès depuis « Accès » : Statisticien, Table de marque, Modération.'],
          isNew: true,
        },
        {
          icon: SlidersHorizontal,
          title: 'La version épurée',
          pitch: 'Cacher ou remettre chaque option du site public (pronostics, réactions, note OVR, sections de l’accueil…) pour comparer avant de décider. L’aperçu reste sur cet appareil.',
          state: 'choix',
          links: [{ to: '/labo/options', label: 'Choisir les options' }],
          todo: ['Une fois décidé : les options choisies passent à false dans src/config/features.ts, puis le site est remis en ligne.'],
          isNew: true,
        },
        {
          icon: Palette,
          title: 'Le design system',
          pitch: 'Les principes, couleurs, polices, composants, mouvements et formats du site, sur une seule page, avec les vrais composants.',
          state: 'pret',
          links: [{ to: '/design', label: 'Ouvrir le système' }],
          todo: [],
          isNew: true,
        },
      ],
    },
  ];

  return (
    <div className="overflow-x-clip pb-10 pt-24 md:pt-32">
      <header className="mx-auto max-w-7xl px-4 md:px-8">
        <div className="eyebrow">Le Labo · {EVENT.editions[EVENT.currentEdition].label}</div>
        <h1 className="font-display text-7xl md:text-[10rem]">
          Le <span className="text-amber">Labo</span>
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-chalk/70">
          Les idées pour l’Édition III, à tester avant qu’elles arrivent sur le site. Le fil rouge : suivre le fan <b className="text-chalk">avant</b>, <b className="text-chalk">pendant</b> et <b className="text-chalk">après</b> le tournoi. Chaque idée dit où elle en est et ce qu’il reste à brancher.
        </p>
      </header>

      {/* l'axe */}
      <div className="mx-auto mt-12 max-w-7xl px-4 md:px-8">
        <div className="relative grid grid-cols-4 gap-2">
          <motion.div className="absolute left-[12.5%] right-[12.5%] top-[1.05rem] h-[3px] origin-left rounded-full bg-gradient-to-r from-flame via-amber to-win" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1], delay: 0.2 }} />
          {AXES.map((a, i) => (
            <a key={a.id} href={`#${a.id}`} className="group relative flex flex-col items-center text-center">
              <motion.span className="grid h-9 w-9 place-items-center rounded-full bg-ink font-display text-lg ring-[3px] ring-amber transition group-hover:bg-amber group-hover:text-ink" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', damping: 12, stiffness: 160, delay: 0.3 + i * 0.15 }}>
                {i + 1}
              </motion.span>
              <span className="mt-3 font-display text-2xl md:text-4xl">{a.name}</span>
              <span className="mt-1 hidden font-cond text-xs font-bold uppercase tracking-[0.2em] text-chalk/50 sm:block">{a.when}</span>
            </a>
          ))}
        </div>
      </div>

      {/* légende des états */}
      <div className="mx-auto mt-12 flex max-w-7xl flex-wrap gap-x-6 gap-y-2 px-4 text-xs text-chalk/55 md:px-8">
        {(Object.keys(STATE) as State[]).map((k) => (
          <span key={k} className="inline-flex items-center gap-2">
            <Chip state={k} /> {STATE[k].help}
          </span>
        ))}
      </div>

      {AXES.map((a) => (
        <section key={a.id} id={a.id} className="mx-auto max-w-7xl scroll-mt-24 px-4 pt-20 md:px-8">
          <Reveal>
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <div className="eyebrow">{a.when}</div>
                <h2 className="mt-1 font-display text-5xl md:text-7xl">{a.name}</h2>
              </div>
              <p className="max-w-sm text-chalk/60">{a.line}</p>
            </div>
          </Reveal>
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {a.ideas.map((idea, i) => (
              <Reveal key={idea.title} delay={i * 0.06}>
                <IdeaCard idea={idea} />
              </Reveal>
            ))}
          </div>
        </section>
      ))}

      <div className="mx-auto mt-20 max-w-7xl px-4 md:px-8">
        <div className="panel p-6 text-sm text-chalk/60 md:p-8">
          <div className="eyebrow mb-2">Règle du Labo</div>
          Rien de faux : quand un chiffre est simulé, il porte l’étiquette « Simulation ». Les idées passent du Labo au site quand elles marchent avec les vraies données.
        </div>
      </div>
    </div>
  );
}

function Chip({ state }: { state: State }) {
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 font-cond text-[11px] font-extrabold uppercase tracking-wider ${STATE[state].cls}`}>{STATE[state].label}</span>;
}

function IdeaCard({ idea }: { idea: Idea }) {
  const [main, ...rest] = idea.links;
  return (
    <div className="panel flex h-full flex-col p-6">
      <div className="flex items-start justify-between gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/5 text-amber ring-1 ring-white/10">
          <idea.icon size={22} />
        </span>
        <div className="flex flex-wrap justify-end gap-1.5">
          {idea.isNew && <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-cond text-[11px] font-extrabold uppercase tracking-wider text-chalk/80">Nouveau</span>}
          <Chip state={idea.state} />
        </div>
      </div>
      <h3 className="mt-5 font-display text-3xl">{idea.title}</h3>
      <p className="mt-2 text-sm text-chalk/65">{idea.pitch}</p>
      {idea.todo.length > 0 && (
        <div className="mt-5 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/5">
          <div className="font-cond text-xs font-extrabold uppercase tracking-[0.2em] text-chalk/45">Reste à brancher</div>
          <ul className="mt-2 space-y-1.5 text-xs text-chalk/60">
            {idea.todo.map((x) => (
              <li key={x} className="flex gap-2">
                <span className="text-amber">·</span>
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-auto flex flex-wrap gap-2 pt-6">
        {main && (
          <Link to={main.to} className="btn btn-primary !px-4 !py-2 text-sm">
            {main.label} <ArrowUpRight size={15} />
          </Link>
        )}
        {rest.map((l) => (
          <Link key={l.to} to={l.to} className="btn btn-ghost !px-4 !py-2 text-sm">
            {l.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
