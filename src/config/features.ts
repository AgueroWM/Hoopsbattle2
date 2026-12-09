/* ------------------------------------------------------------------
   LES OPTIONS DU SITE PUBLIC, EN UN SEUL ENDROIT.
   true  = affichée (c'est le site tel qu'il est aujourd'hui).
   false = cachée, partout où elle apparaît. Rien d'autre à modifier : un nouveau build suffit.
   (L'espace organisation, la console de match et l'écran géant ne sont pas concernés.)

   Pour essayer AVANT de décider : /labo/options (Direction ou mode essai) cache ou remet
   chaque option sur CET appareil seulement. Le public voit toujours les valeurs ci-dessous.
------------------------------------------------------------------- */
export const FEATURES = {
  introFilm: false, // 9 déc. : coupé à la demande de l'organisation (le ballon au démarrage) ; l'accueil s'ouvre sur l'affiche
  heroAffiche: true, // 9 déc. : l'affiche officielle, animée, en ouverture de l'accueil (sinon : le plan du film)
  ballon3d: false, // 8 déc. : coupé pour la version provisoire (trop lourd sur certains téléphones)
  accueilPortes: true,
  accueilTeaser: true,
  accueilSaison: true,
  accueilVivreMatch: true,
  accueilOvation: true,
  accueilPartenaires: true,
  // le 7 décembre : jugés gadgets (personne ne s'en servait à l'Édition II) → cachés, réactivables ici
  pronostics: false,
  voteMvp: false,
  reactions: true,
  photosPublic: false, // 8 déc. : va avec le feed, caché pour la version provisoire
  partage: true,
  filmMatch: true,
  noteOvr: true,
  menuClassements: true,
  bandeauSlamDunk: true,
  feed: false, // 8 déc. : pas encore au niveau, caché pour la version provisoire
  directTest: true,
} as const;

export type Feature = keyof typeof FEATURES;

/** Ce que chaque option montre, et où (pour la page /labo/options). */
export const OPTIONS: { id: Feature; group: string; label: string; where: string }[] = [
  { id: 'introFilm', group: 'Accueil', label: 'Le film d’intro', where: 'Au premier passage sur l’accueil, et le lien « Revoir le film »' },
  { id: 'heroAffiche', group: 'Accueil', label: 'L’affiche en ouverture', where: 'L’affiche officielle animée en haut de l’accueil (sinon : l’image du film d’intro et le grand titre)' },
  { id: 'ballon3d', group: 'Accueil', label: 'Le ballon 3D interactif', where: 'Le ballon qu’on fait tourner sur l’accueil (sinon : l’image du film, sans ballon)' },
  { id: 'accueilPortes', group: 'Accueil', label: 'Les grandes portes', where: 'Live, Matchs, Joueurs, Équipes… sous l’image d’accueil' },
  { id: 'accueilTeaser', group: 'Accueil', label: 'La bande-annonce', where: 'Les deux vidéos et l’affiche officielles d’Omega Sport, sur l’accueil (et sur Live tant qu’aucun match n’est en cours)' },
  { id: 'accueilSaison', group: 'Accueil', label: '01 · La saison', where: 'Le casting des équipes et le programme, sur l’accueil' },
  { id: 'accueilVivreMatch', group: 'Accueil', label: '02 · Vivre chaque match', where: 'L’aperçu du direct et de la carte joueur, sur l’accueil' },
  { id: 'accueilOvation', group: 'Accueil', label: '03 · Standing ovation', where: 'Le rappel de l’Édition II, sur l’accueil' },
  { id: 'accueilPartenaires', group: 'Accueil', label: 'Les partenaires', where: 'Le bandeau des partenaires en bas de l’accueil' },
  { id: 'pronostics', group: 'Le public pendant les matchs', label: 'Les pronostics', where: '« Qui gagne ? » avant le match (Live, page du match)' },
  { id: 'voteMvp', group: 'Le public pendant les matchs', label: 'Le vote MVP du public', where: 'Pendant et après le match (Live, page du match)' },
  { id: 'reactions', group: 'Le public pendant les matchs', label: 'Les réactions 🔥', where: 'La jauge d’ambiance et les emojis du Live' },
  { id: 'photosPublic', group: 'Le public pendant les matchs', label: 'Les photos des tribunes', where: 'Envoyer une photo et le mur de photos (Live, page du match)' },
  { id: 'partage', group: 'Partage et souvenirs', label: 'Les cartes à partager', where: 'Les boutons « Partager » (résultat, fiche de match, carte joueur, finale)' },
  { id: 'filmMatch', group: 'Partage et souvenirs', label: 'Le film du match', where: 'Le résumé animé d’un match terminé (« Le film du match »)' },
  { id: 'noteOvr', group: 'Joueurs', label: 'La note OVR', where: 'La note sur 99 façon jeu vidéo (cartes, effectifs, classements)' },
  { id: 'menuClassements', group: 'Joueurs', label: 'Classements dans le menu', where: 'Le lien du menu sur ordinateur et en pied de page (la page reste accessible depuis Joueurs)' },
  { id: 'bandeauSlamDunk', group: 'Slam dunk', label: 'Le bandeau « vote ouvert »', where: 'Le bandeau flottant sur toutes les pages pendant le concours' },
  { id: 'feed', group: 'Le public pendant les matchs', label: 'Le feed', where: 'Photos et vidéos du tournoi (menu « Feed »), publiées par l’organisation ou envoyées par le public puis validées' },
  { id: 'directTest', group: 'Le direct', label: 'Le direct de test (avant le tournoi)', where: 'Tant que le tournoi n’a pas commencé, le lecteur du prochain match montre un vrai direct YouTube de test, marqué « Test ». Il disparaît tout seul au coup d’envoi.' },
];

/* --- aperçu sur cet appareil (jamais pour le public) --- */
const PREVIEW_KEY = 'hb_options_apercu';
function readPreview(): Partial<Record<Feature, boolean>> {
  try {
    const raw = JSON.parse(localStorage.getItem(PREVIEW_KEY) || '{}');
    const out: Partial<Record<Feature, boolean>> = {};
    for (const k of Object.keys(FEATURES) as Feature[]) if (typeof raw[k] === 'boolean' && raw[k] !== FEATURES[k]) out[k] = raw[k];
    return out;
  } catch {
    return {};
  }
}
const preview = typeof window === 'undefined' ? {} : readPreview();

export const on = (f: Feature): boolean => preview[f] ?? FEATURES[f];
/** Les options changées sur cet appareil (vide pour le public). */
export const previewChanges = (): Feature[] => Object.keys(preview) as Feature[];
/** Enregistre l'aperçu puis recharge la page (les options sont lues au chargement). */
export function setPreview(values: Partial<Record<Feature, boolean>> | null) {
  try {
    if (!values || !Object.keys(values).length) localStorage.removeItem(PREVIEW_KEY);
    else localStorage.setItem(PREVIEW_KEY, JSON.stringify(values));
  } catch {
    /* stockage indisponible : rien ne change */
  }
  location.reload();
}
