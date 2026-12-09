/**
 * Configuration de l'événement en cours.
 * ⚠️ Les valeurs marquées TODO sont à confirmer par l'organisation.
 */
export const EVENT = {
  brand: 'HOOPS BATTLE',
  tagline: 'Le week-end des champions',
  city: 'Pointe-Noire',
  country: 'Congo',
  currentEdition: 2,
  // 8 déc. : la numérotation suit l'histoire du tournoi. L'archive (id 1, janvier 2026) est l'Édition II,
  // le tournoi de décembre (id 2) est l'Édition III. Les identifiants de la base ne changent pas.
  editions: {
    1: { label: 'Édition II', roman: 'II', year: 2026, dates: '10 – 24 janvier 2026' },
    // Dates officielles : à saisir de préférence dans Supabase (table `editions`, colonnes starts_on / ends_on / kickoff / venue).
    // Tant que rien n'est saisi, le site affiche « Dates bientôt annoncées » et AUCUN compte à rebours.
    2: { label: 'Édition III', roman: 'III', year: 2026, dates: '12, 13 et 19 décembre 2026', kickoff: '2026-12-12T10:00:00+01:00' },
  } as Record<number, { label: string; roman: string; year: number; dates: string; kickoff?: string }>,
  // L'affiche officielle, reprise en vrai texte en ouverture de l'accueil (src/components/HeroAffiche.tsx).
  affiche: {
    programme: [
      { label: 'Qualification', date: '12 décembre' },
      { label: 'Qualification', date: '13 décembre' },
      { label: 'Grande finale', date: '19 décembre' },
    ],
    horaires: [
      { jours: '12 & 13 décembre', note: '', heures: '10h – 21h' },
      { jours: '19 décembre', note: 'Grande finale', heures: '15h – 21h' },
    ],
    accroche: 'Cette édition se joue en deux semaines',
    numero: '3ème',
  },
  // d'après l'affiche officielle (reçue le 5 décembre)
  venue: 'Terrain Omega Sport',
  venueDetail: 'Centre-ville, en face du Zanzi',
  /** Les directs passent sur YouTube (plus sur Twitch).
   *  url : l'adresse de la chaîne (bouton « S'abonner »).
   *  channelId : l'identifiant « UC… » de la chaîne ; s'il est rempli, le direct de la chaîne s'affiche tout seul
   *  quand aucun lien n'a été collé pour le match. TODO : à recevoir de l'organisation. */
  youtube: { url: '', channelId: '' },
  hashtag: '#HoopsBattle',
  siteUrl: 'https://www.hoopscg.com',
  instagram: 'https://www.instagram.com/omega_sport242/', // @omega_sport242 (affiche officielle)
  partners: [
    { name: 'Hoops Game', logo: '/brand/logo-badge.webp' },
    { name: 'Omega Sport', logo: '/brand/logo_omega_sport.jpg' },
  ],
};

export const editionLabel = (id: number) => EVENT.editions[id]?.label ?? `Édition ${id}`;
