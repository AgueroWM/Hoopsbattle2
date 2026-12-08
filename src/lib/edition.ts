import { EVENT } from '../config/event';
import { on } from '../config/features';
import type { Tournament } from '../data/types';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

function rangeLabel(a: string, b?: string | null) {
  const d1 = new Date(a + 'T12:00:00');
  if (!b) return `${d1.getDate()} ${MONTHS[d1.getMonth()]} ${d1.getFullYear()}`;
  const d2 = new Date(b + 'T12:00:00');
  if (d1.getMonth() === d2.getMonth()) return `${d1.getDate()} – ${d2.getDate()} ${MONTHS[d2.getMonth()]} ${d2.getFullYear()}`;
  return `${d1.getDate()} ${MONTHS[d1.getMonth()]} – ${d2.getDate()} ${MONTHS[d2.getMonth()]} ${d2.getFullYear()}`;
}

export interface Edition {
  id: number;
  label: string;
  roman: string;
  year: number;
  /** libellé des dates, toujours réel ("Dates bientôt annoncées" tant que rien n'est fixé) */
  dates: string;
  datesKnown: boolean;
  /** coup d'envoi officiel : seulement s'il a été saisi */
  kickoff: string | null;
  venue: string | null;
}

/** Fusionne la config du site et ce que l'organisation a saisi dans Supabase. */
export function edition(t: Tournament | null, id: number): Edition {
  const cfg = EVENT.editions[id] ?? { label: `Édition ${id}`, roman: String(id), year: 0, dates: '' };
  const db = t?.editions.get(id);
  const fromDb = db?.datesLabel || (db?.startsOn ? rangeLabel(db.startsOn, db.endsOn) : null);
  const firstMatch = t?.matches.find((m) => m.editionId === id);
  const kickoff = db?.kickoff || cfg.kickoff || (firstMatch && +new Date(firstMatch.start) > Date.now() ? firstMatch.start : null);
  return {
    id,
    // le nom vient de la config du site (la base garde ses anciens noms « Édition I / II »)
    label: cfg.label || db?.name || `Édition ${id}`,
    roman: cfg.roman,
    year: cfg.year,
    dates: fromDb || cfg.dates,
    datesKnown: !!(fromDb || (cfg.dates && !/annonc/i.test(cfg.dates))),
    kickoff: kickoff || null,
    venue: db?.venue || null,
  };
}

/** Le tournoi a commencé : un match de l'édition en cours est en direct ou terminé. */
export function tournamentStarted(t: Tournament) {
  return t.matches.some((m) => m.editionId === EVENT.currentEdition && m.status !== 'scheduled');
}

/** Le direct YouTube de test (option directTest) : seulement avant le tout premier coup d'envoi, jamais pendant un vrai match. */
export const testStreamOn = (t: Tournament) => on('directTest') && !tournamentStarted(t);

/** Les rencontres sont déjà triées par date par la source de données. */
export function currentLive(t: Tournament) {
  return t.matches.find((m) => m.editionId === EVENT.currentEdition && m.status === 'live');
}

export function currentUpcoming(t: Tournament) {
  const earliest = Date.now() - 3 * 3600e3;
  return t.matches.filter((m) => m.editionId === EVENT.currentEdition && m.status === 'scheduled' && +new Date(m.start) > earliest);
}

/** Équipes d'une édition : celles annoncées officiellement, puis celles qui ont un match. */
export function editionTeamIds(t: Tournament, id: number): number[] {
  const ids = [...(t.editionTeams.get(id) || [])];
  for (const m of t.matches) {
    if (m.editionId !== id) continue;
    for (const x of [m.teamA, m.teamB]) if (x !== null && !ids.includes(x)) ids.push(x);
  }
  return ids.filter((x) => t.teams.has(x));
}
