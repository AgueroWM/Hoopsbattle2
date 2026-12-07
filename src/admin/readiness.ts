import type { Tournament } from '../data/types';
import { edition, editionTeamIds } from '../lib/edition';
import { EVENT } from '../config/event';
import { dbHealth } from '../data/source';
import { supabase } from '../lib/supabase';

export interface Check {
  id: string;
  title: string;
  detail: string;
  state: 'ok' | 'todo' | 'partial' | 'info';
  /** poids dans le pourcentage de préparation */
  weight: number;
  /** 0..1 : avancement réel */
  progress: number;
  section: string;
  who: string;
}

/** Tout est calculé depuis les vraies données : rien n'est coché à la main. */
export function readiness(t: Tournament, edId = EVENT.currentEdition): Check[] {
  const ed = edition(t, edId);
  const teams = editionTeamIds(t, edId).map((id) => t.teams.get(id)!).filter(Boolean);
  const players = [...t.players.values()].filter((p) => p.teamId !== null && teams.some((tm) => tm.id === p.teamId));
  const fullTeams = teams.filter((tm) => players.filter((p) => p.teamId === tm.id).length >= 5).length;
  const withPhoto = players.filter((p) => p.avatar).length;
  const withLogo = teams.filter((tm) => tm.logo).length;
  const matches = t.matches.filter((m) => m.editionId === edId);
  const streams = matches.filter((m) => m.stream).length;
  const ratio = (a: number, b: number) => (b ? a / b : 0);
  const st = (p: number): Check['state'] => (p >= 1 ? 'ok' : p > 0 ? 'partial' : 'todo');

  const databaseReady = !!supabase && t.source === 'supabase' && dbHealth() === 'ok' && !t.statsUnavailable;
  const list: Check[] = [
    { id: 'dates', title: 'Dates de l’édition', detail: ed.datesKnown ? ed.dates : 'Le site affiche « Dates bientôt annoncées »', state: ed.datesKnown ? 'ok' : 'todo', weight: 2, progress: ed.datesKnown ? 1 : 0, section: 'edition', who: 'Organisation' },
    { id: 'kickoff', title: 'Coup d’envoi (jour + heure)', detail: ed.kickoff ? new Date(ed.kickoff).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Africa/Brazzaville' }) : 'Sans lui, pas de compte à rebours sur l’accueil', state: ed.kickoff ? 'ok' : 'todo', weight: 1, progress: ed.kickoff ? 1 : 0, section: 'edition', who: 'Organisation' },
    { id: 'venue', title: 'Lieu', detail: ed.venue || 'Nom du terrain à saisir', state: ed.venue ? 'ok' : 'todo', weight: 1, progress: ed.venue ? 1 : 0, section: 'edition', who: 'Organisation' },
    { id: 'teams', title: 'Équipes annoncées', detail: teams.length ? `${teams.length} équipe${teams.length > 1 ? 's' : ''} : ${teams.slice(0, 4).map((x) => x.name).join(', ')}${teams.length > 4 ? '…' : ''}` : 'Aucune pour l’instant (l’accueil affiche « Le casting arrive »)', state: teams.length ? 'ok' : 'todo', weight: 3, progress: teams.length ? 1 : 0, section: 'equipes', who: 'Organisation' },
    { id: 'logos', title: 'Logos des équipes', detail: teams.length ? `${withLogo} / ${teams.length} équipes ont un logo` : 'Après l’annonce des équipes', state: teams.length ? st(ratio(withLogo, teams.length)) : 'todo', weight: 1, progress: ratio(withLogo, teams.length), section: 'equipes', who: 'Capitaines' },
    { id: 'rosters', title: 'Effectifs (5 joueurs minimum)', detail: teams.length ? `${fullTeams} / ${teams.length} équipes complètes · ${players.length} joueurs` : 'Après l’annonce des équipes', state: teams.length ? st(ratio(fullTeams, teams.length)) : 'todo', weight: 2, progress: ratio(fullTeams, teams.length), section: 'joueurs', who: 'Capitaines' },
    { id: 'photos', title: 'Photos des joueurs', detail: players.length ? `${withPhoto} / ${players.length} joueurs ont une photo (elles font les cartes à partager)` : 'Après les effectifs', state: players.length ? st(ratio(withPhoto, players.length)) : 'todo', weight: 2, progress: ratio(withPhoto, players.length), section: 'joueurs', who: 'Photographe' },
    { id: 'schedule', title: 'Calendrier', detail: matches.length ? `${matches.length} match${matches.length > 1 ? 's' : ''} programmé${matches.length > 1 ? 's' : ''}` : 'Aucun match programmé', state: matches.length ? 'ok' : 'todo', weight: 2, progress: matches.length ? 1 : 0, section: 'calendrier', who: 'Organisation' },
    { id: 'stream', title: 'Diffusion YouTube', detail: `${EVENT.youtube.channelId ? 'Chaîne reliée' : 'Lien de la chaîne à recevoir'}${matches.length ? ` · lien du direct sur ${streams} / ${matches.length} matchs` : ''}`, state: matches.length ? st(ratio(streams, matches.length)) : 'partial', weight: 1, progress: matches.length ? ratio(streams, matches.length) : 0.5, section: 'calendrier', who: 'Omega Sport' },
    { id: 'db', title: 'Base de données', detail: databaseReady ? 'Données du tournoi reçues' : supabase ? 'Lectures du tournoi à vérifier' : 'Mode démo local', state: databaseReady ? 'ok' : 'todo', weight: 2, progress: databaseReady ? 1 : 0, section: 'staff', who: 'Technique' },
  ];
  return list;
}

export const readinessScore = (checks: Check[]) => {
  const total = checks.reduce((s, c) => s + c.weight, 0);
  return Math.round((checks.reduce((s, c) => s + c.weight * c.progress, 0) / total) * 100);
};
