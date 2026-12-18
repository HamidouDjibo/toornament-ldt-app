// Types partagés entre le serveur et le client.

export const BYE = '__BYE__';

/** Identifiant de joueur, BYE (case vide définitive) ou null (en attente). */
export type Slot = string | null;

export type Mode = 'double_elim' | 'groups';
export type Status = 'draft' | 'groups' | 'knockout' | 'finished';

/**
 * rr     : match de poule en championnat
 * wb/lb  : tableau gagnants / perdants d'une poule à double élimination
 * playin : barrage de la phase finale
 * ko     : tableau final (top 8 → finale)
 * third  : petite finale
 */
export type Stage = 'rr' | 'wb' | 'lb' | 'playin' | 'ko' | 'third';

export interface SlotSource {
  match: string;
  take: 'W' | 'L';
}

export interface Match {
  id: string;
  stage: Stage;
  groupId?: string;
  round: number;
  order: number;
  label?: string;
  p1: Slot;
  p2: Slot;
  src1?: SlotSource;
  src2?: SlotSource;
  score1: number | null;
  score2: number | null;
  pens1: number | null;
  pens2: number | null;
  winner: Slot;
  loser: Slot;
  done: boolean;
  live: boolean;
  isBye: boolean;
  /** Double élimination : le vainqueur (W) ou le perdant (L) de ce match est qualifié à ce rang. */
  qualifyW?: number;
  qualifyL?: number;
  updatedAt?: number;
}

export interface Group {
  id: string;
  name: string;
  playerIds: string[];
}

export interface Settings {
  groupSize: number;
  qualifiersPerGroup: number;
  /** Poules (championnat) : qualifiés selon la taille de la poule, ex. { "6": 4, "5": 3 }. Sinon qualifiersPerGroup. */
  qualifiersBySize?: Record<string, number>;
  doubleRoundRobin: boolean;
  thirdPlace: boolean;
  avoidSameGroup: boolean;
}

export interface KnockoutPhase {
  kind: 'playin' | 'bracket';
  /** Joueurs engagés dans cette phase. */
  entrants: string[];
  /** Barrage : joueur exempté (nombre impair). */
  byes: string[];
  /** Repêchés au hasard parmi les perdants du barrage précédent. */
  luckyLosers: string[];
  drawAt: number;
  size?: number;
}

export interface Tournament {
  id: string;
  name: string;
  subtitle: string;
  date: string;
  time: string;
  venue: string;
  entryFee: string;
  prize: string;
  contacts: string;
  slogan: string;
  poster: string;
  /** Règlement : une règle par ligne, « Intitulé : valeur » ou texte libre. */
  rules: string;
  mode: Mode | null;
  settings: Settings;
  status: Status;
  playerIds: string[];
  /** Têtes de série (facultatif) : au tirage, chacune est placée dans une poule différente. */
  seedIds: string[];
  groups: Group[];
  matches: Match[];
  phases: KnockoutPhase[];
  groupsDrawAt: number | null;
  championId: string | null;
  featured: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Player {
  id: string;
  pseudo: string;
  name?: string;
  team?: string;
  phone?: string;
  createdAt: number;
}

/** Joueur tel qu'exposé au public (sans téléphone). */
export type PublicPlayer = Omit<Player, 'phone'>;

export interface StandingRow {
  playerId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
}

export type PlayerState = 'champion' | 'finalist' | 'alive' | 'qualified' | 'eliminated' | 'waiting';
