import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/** Ce que chaque intro sait faire : se jouer, dire quand la première image est affichée, et quand elle a fini. */
export interface IntroProps {
  onDone: () => void;
  /** affichée dans un cadre (page Labo) plutôt qu'en plein écran */
  contained?: boolean;
  /** première image réellement visible (ms depuis le montage) */
  onFirstFrame?: (ms: number) => void;
  /** l'intro ne peut pas se jouer (vidéo trop lente, pas de WebGL…) : on passe directement à l'accueil */
  onFallback?: () => void;
}

export type IntroId = 'cinema' | 'shoot';

export interface IntroInfo {
  id: IntroId;
  name: string;
  tech: string;
  pitch: string;
  pros: string[];
  cons: string[];
  Component: LazyExoticComponent<ComponentType<IntroProps>>;
}

export const INTROS: IntroInfo[] = [
  {
    id: 'cinema',
    name: 'Cinéma',
    tech: 'Blender · vidéo pré-calculée',
    pitch: 'Un terrain de Pointe-Noire la nuit, aux couleurs du tournoi (ballon, panier, panneau LED). Les projecteurs claquent un à un, un ballon rebondit jusqu’à nos pieds. Le titre tombe sur le dernier rebond.',
    pros: ['Image de qualité film : brume, reflets, flou de profondeur', 'Aussi fluide sur un petit téléphone que sur un ordinateur', 'Rien à calculer : le téléphone lit une vidéo'],
    cons: ['Une vidéo à télécharger (voir le poids mesuré)', 'Non interactive', 'Chaque modification demande un nouveau rendu Blender'],
    Component: lazy(() => import('./IntroCinema')),
  },
  {
    id: 'shoot',
    name: 'Tire pour entrer',
    tech: 'Three.js · 3D temps réel, interactive',
    pitch: 'Tu es sur la ligne des lancers francs. Glisse vers le haut pour tirer : panier, et le site s’ouvre. Sans geste, le tir part tout seul.',
    pros: ['Le visiteur joue avant même d’entrer : on s’en souvient', 'Partageable (« j’ai marqué du premier coup »)', 'Le même moteur peut servir à un mini-jeu de lancers francs'],
    cons: ['Le moteur 3D est lourd à charger (voir le poids mesuré)', 'Moins fluide sur les téléphones d’entrée de gamme', 'Demande un geste : certains passeront'],
    Component: lazy(() => import('./IntroShoot')),
  },
];

const KEY = 'hb_intro_variant';
export const DEFAULT_INTRO: IntroId = 'cinema';

export function chosenIntro(): IntroId {
  try {
    const v = localStorage.getItem(KEY) as IntroId | null;
    return v && INTROS.some((i) => i.id === v) ? v : DEFAULT_INTRO;
  } catch {
    return DEFAULT_INTRO;
  }
}

export function chooseIntro(id: IntroId) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* navigation privée */
  }
}

export const introInfo = (id: IntroId) => INTROS.find((i) => i.id === id)!;
