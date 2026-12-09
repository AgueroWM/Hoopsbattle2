/* ------------------------------------------------------------------
   L'ACCÈS DE L'ORGANISATION
   L'espace organisation n'a ni bouton ni lien sur le site public : on y entre par cette adresse,
   envoyée seulement aux statisticiens. Ancienne adresse /admin : page introuvable.
   La vraie protection reste le compte : sans le bon code, rien ne s'ouvre et rien ne s'écrit dans la base.
------------------------------------------------------------------- */

/** L'adresse de l'espace organisation (à envoyer au statisticien : https://www.hoopscg.com + ADMIN_PATH). */
export const ADMIN_PATH = '/table-de-marque-7k2q';

/** La console de saisie des stats, sous la même adresse. */
export const CONSOLE_PATH = `${ADMIN_PATH}/console`;

/** Les comptes partagés, créés en une étape par supabase/compte-statisticien.sql.
 *  Sur la page de connexion, on ne tape que le code : le site essaie le compte statisticien, puis celui de la Direction. */
export const STATS_EMAIL = 'statisticien@hoopscg.com';
export const DIRECTION_EMAIL = 'direction@hoopscg.com';
