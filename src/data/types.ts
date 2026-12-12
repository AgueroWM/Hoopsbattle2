export type MatchStatus = 'scheduled' | 'live' | 'finished';

export interface Team {
  id: number;
  name: string;
  short: string;
  logo: string | null;
  color: string;
}

export interface Player {
  id: number;
  captain?: boolean;
  archivePlayerId?: number | null;
  name: string;
  teamId: number | null;
  number: number | null;
  position: string | null;
  avatar: string | null;
}

export interface Match {
  id: number;
  editionId: number;
  teamA: number | null;
  teamB: number | null;
  scoreA: number;
  scoreB: number;
  status: MatchStatus;
  start: string;
  period: number;
  code?: string;
  pool?: string;
  sourceA?: string;
  sourceB?: string;
  regulationPeriods?: number;
  round: string | null;
  stream: string | null;
  nextMatchId: number | null;
  /** place du vainqueur dans le match suivant (A ou B) */
  nextSlot?: 'A' | 'B' | null;
  foulsA: number;
  foulsB: number;
  review: string | null;
}

export interface StatLine {
  matchId: number;
  teamId: number | null;
  playerId: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  fouls: number;
  ftm: number;
  fg2m: number;
  fg3m: number;
  /** tirs ratés (lancers, 2 pts, 3 pts) : saisis depuis le 12 décembre, 0 avant */
  ftx: number;
  fg2x: number;
  fg3x: number;
}

export type PlayKind = 'ft' | 'fg2' | 'fg3' | 'ft_miss' | 'fg2_miss' | 'fg3_miss' | 'reb' | 'ast' | 'stl' | 'blk' | 'foul' | 'tov' | 'period' | 'timeout' | 'note';

export interface Play {
  id: number;
  matchId: number;
  teamId: number | null;
  playerId: number | null;
  kind: PlayKind;
  points: number;
  period: number;
  scoreA: number;
  scoreB: number;
  note: string | null;
  createdAt: string;
}

export interface Highlight {
  id: number;
  title: string;
  mediaType: 'video' | 'image';
  url: string;
  poster: string | null;
  matchId: number | null;
  playerId: number | null;
}

export interface VoteCount {
  matchId: number;
  playerId: number;
  category: string;
  total: number;
}

/** Infos d'édition saisies par l'organisation (table `editions`) — priment sur src/config/event.ts */
export interface EditionInfo {
  id: number;
  name?: string;
  startsOn?: string | null;
  endsOn?: string | null;
  kickoff?: string | null;
  venue?: string | null;
  programme?: { code: string; title: string; start: string }[];
  datesLabel?: string | null;
}

export interface Tournament {
  editions: Map<number, EditionInfo>;
  /** équipes officiellement annoncées par édition (table `edition_teams`) */
  editionTeams: Map<number, number[]>;
  teams: Map<number, Team>;
  players: Map<number, Player>;
  matches: Match[];
  stats: StatLine[];
  statsUnavailable?: boolean;
  plays: Play[];
  highlights: Highlight[];
  votes: VoteCount[];
  /** supabase = base en direct ; cache = dernière version reçue (base injoignable) ; demo = archive de l'Édition II */
  source: 'supabase' | 'cache' | 'demo';
  loadedAt: number;
}
