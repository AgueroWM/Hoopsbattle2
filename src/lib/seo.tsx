import { useEffect, useMemo } from 'react';
import { useLocation } from 'react-router';
import { useTournament } from '../data/store';
import type { Tournament } from '../data/types';
import { EVENT, editionLabel } from '../config/event';
import { ADMIN_PATH } from '../config/acces';
import { fmtDay, matchTag } from './format';

/* ------------------------------------------------------------------
   RÉFÉRENCEMENT : un titre et une description par page (Google les lit après le rendu),
   l'adresse canonique, et « noindex » sur tout ce qui n'est pas pour le public.
   Les aperçus WhatsApp / Facebook lisent index.html (ils n'exécutent pas le site).
------------------------------------------------------------------- */

const BRAND = EVENT.brand;
const ED = editionLabel(EVENT.currentEdition);
const DEFAULT_DESC = `${BRAND}, le tournoi de basket de ${EVENT.city} (${EVENT.country}). ${ED} : ${EVENT.editions[EVENT.currentEdition].dates}, ${EVENT.venue}. Scores en direct, programme, statistiques des joueurs et concours de slam dunk.`;

interface Seo {
  title: string;
  description: string;
  noindex?: boolean;
}

const PRIVATE = /^\/(labo|design|tribunes|ecran|overlay|staff|admin)(\/|$)|^\/match\/\d+\/film/;

function seoFor(path: string, search: string, t: Tournament | null): Seo {
  const page = (title: string, description = DEFAULT_DESC): Seo => ({ title: `${title} · ${BRAND}`, description });
  if (path === ADMIN_PATH || path.startsWith(`${ADMIN_PATH}/`) || PRIVATE.test(path) || /[?&](demo|essai)\b/.test(search))
    return { title: `${BRAND} · Organisation`, description: DEFAULT_DESC, noindex: true };

  const id = Number(path.split('/')[2]);
  if (path.startsWith('/match/') && t) {
    const m = t.matches.find((x) => x.id === id);
    if (m) {
      const a = t.teams.get(m.teamA ?? -1)?.name ?? 'À désigner';
      const b = t.teams.get(m.teamB ?? -1)?.name ?? 'À désigner';
      const score = m.status === 'scheduled' ? '' : ` ${m.scoreA}-${m.scoreB}`;
      const tag = matchTag(m);
      return page(
        `${a} – ${b}${score}`,
        `${m.status === 'finished' ? 'Résultat' : m.status === 'live' ? 'En direct' : 'Match'} ${a} contre ${b}${tag ? ` (${tag})` : ''}, ${fmtDay(m.start)}, ${editionLabel(m.editionId)} du ${BRAND} à ${EVENT.city}. Score, statistiques et feuille de match.`,
      );
    }
  }
  if (path.startsWith('/joueur/') && t) {
    const p = t.players.get(id);
    if (p) {
      const team = t.teams.get(p.teamId ?? -1)?.name;
      return page(`${p.name}${team ? ` · ${team}` : ''}`, `${p.name}${team ? `, joueur de ${team}` : ''} au ${BRAND} de ${EVENT.city} : points, rebonds, passes et matchs joués.`);
    }
  }
  if (path.startsWith('/equipe/') && t) {
    const team = t.teams.get(id);
    if (team) return page(team.name, `${team.name} au ${BRAND} de ${EVENT.city} : effectif, matchs, résultats et statistiques.`);
  }
  switch (path) {
    case '/':
      return { title: `${BRAND} · Tournoi de basket à ${EVENT.city} · ${ED}`, description: DEFAULT_DESC };
    case '/live':
      return page('Live · score en direct', `Le score du ${BRAND} en direct, action par action, avec la vidéo YouTube du match. ${ED}, ${EVENT.city}.`);
    case '/matchs':
      return page('Programme et résultats', `Le programme complet du ${BRAND} ${ED} (${EVENT.editions[EVENT.currentEdition].dates}) : horaires, poules, phases finales et résultats.`);
    case '/joueurs':
      return page('Les joueurs', `Tous les joueurs du ${BRAND} de ${EVENT.city} : fiches, statistiques et meilleurs marqueurs.`);
    case '/classements':
      return page('Classements', `Les meilleurs joueurs du ${BRAND} : points, rebonds, passes décisives, interceptions et contres.`);
    case '/equipes':
      return page('Les équipes', `Les équipes du ${BRAND} ${ED} à ${EVENT.city} : effectifs, résultats et statistiques.`);
    case '/slam-dunk':
      return page('Concours de slam dunk', `Le concours de slam dunk du ${BRAND} : les dunkeurs, les notes des juges et le vote du public.`);
    case '/edition-2':
      return page(`Hommage ${editionLabel(1)}`, `Retour sur l’${editionLabel(1)} du ${BRAND} : le champion, la finale, les records et les joueurs.`);
    case '/edition-1':
      return page('Archive Édition I', `La toute première édition du ${BRAND} à ${EVENT.city} : ses vidéos et ses photos.`);
    case '/feed':
      return page('Feed', DEFAULT_DESC);
    default:
      return { title: BRAND, description: DEFAULT_DESC };
  }
}

function setMeta(attr: 'name' | 'property', key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = value;
}

function setCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.rel = 'canonical';
    document.head.appendChild(el);
  }
  el.href = href;
}

/** À placer une fois, sous le routeur et les données. */
export function SeoTags() {
  const { pathname, search } = useLocation();
  const { t } = useTournament();
  // recalculé à chaque mise à jour des données, mais appliqué seulement quand le texte change
  const s = useMemo(() => seoFor(pathname, search, t), [pathname, search, t]);
  const url = EVENT.siteUrl + (pathname === '/' ? '/' : pathname);
  useEffect(() => {
    document.title = s.title;
    setMeta('name', 'description', s.description);
    setMeta('name', 'robots', s.noindex ? 'noindex, nofollow' : 'index, follow');
    setMeta('property', 'og:title', s.title);
    setMeta('property', 'og:description', s.description);
    setMeta('property', 'og:url', url);
    setCanonical(url);
  }, [s.title, s.description, s.noindex, url]);
  return null;
}
