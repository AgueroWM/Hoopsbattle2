import { EVENT } from '../config/event';
import { on } from '../config/features';

/* ------------------------------------------------------------------
   Le direct vidéo : YouTube uniquement.
   - lien collé pour un match (console, calendrier) → l'identifiant de la vidéo
   - sinon, si la chaîne est connue (EVENT.youtube.channelId) → son direct en cours
------------------------------------------------------------------- */

/** Une adresse YouTube collée (watch, youtu.be, /live/, /embed/, /shorts/) → l'identifiant de la vidéo. */
export function parseYouTube(input: string): string {
  const s = input.trim();
  const id = s.match(/(?:[?&]v=|youtu\.be\/|\/live\/|\/embed\/|\/shorts\/)([\w-]{6,})/);
  return id ? id[1] : s;
}

/** Ancienne valeur « twitch:… » (avant le passage à YouTube) : ignorée. */
export const youTubeId = (v: string | null | undefined) => (v && !v.startsWith('twitch:') ? v : null);

/** Plus utilisé : YouTube n'accepte plus ce lecteur intégré (vérifié le 9 décembre 2026). */
export const channelLive = () => (EVENT.youtube.channelId ? `https://www.youtube-nocookie.com/embed/live_stream?channel=${EVENT.youtube.channelId}&autoplay=1&playsinline=1` : null);
export const embedOf = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
export const watchOf = (id: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;

/** Avant le coup d'envoi du tournoi : le lecteur du prochain match montre un vrai direct de test (marqué « Test »),
 *  pour prouver que la diffusion YouTube est branchée. S'éteint tout seul au coup d'envoi. */
export function streamTestOn(now = Date.now()): boolean {
  const k = Date.parse(EVENT.editions[EVENT.currentEdition]?.kickoff ?? '');
  return on('directTest') && Number.isFinite(k) && now < k;
}
