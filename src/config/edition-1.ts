/* ------------------------------------------------------------------
   ÉDITION I · L'ARCHIVE (page /edition-1)
   La toute première édition du tournoi. Elle n'a pas de statistiques dans la base :
   sa page montre ses vidéos et ses photos, au fur et à mesure qu'elles arrivent.

   Ajouter une vidéo : coller son identifiant YouTube (les 11 caractères après « youtu.be/ »
   ou « ?v= » dans le lien) et un titre. Exemple :
     { youtubeId: 'dQw4w9WgXcQ', title: 'La finale' },
   Ajouter une photo : déposer le fichier dans public/archive/edition-1/ puis l'écrire ici :
     { src: '/archive/edition-1/finale.webp', alt: 'La remise du trophée' },
   Tant qu'une liste est vide, la page affiche des cadres « bientôt ». Un nouveau build suffit.
------------------------------------------------------------------- */
export const EDITION_1 = {
  label: 'Édition I',
  videos: [] as { youtubeId: string; title: string }[],
  photos: [] as { src: string; alt: string }[],
};
