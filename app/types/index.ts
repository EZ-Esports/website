// ============================================================================
// UI & Component Types
// ============================================================================

export interface Image {
  id?: string;
  src: string;
  /** Small grid/marquee rendition; absent for photos without one (callers fall back to `src`). */
  thumbnailSrc?: string | null;
  alt: string;
  width?: number;
  height?: number;
}

export interface SocialLink {
  platform: 'discord' | 'instagram' | 'twitter' | 'youtube' | 'twitch' | 'linkedin';
  url: string;
  label: string;
}

export interface NavigationItem {
  label: string;
  href: string;
}

export interface VideoItem {
  id?: string;
  videoId: string;
  title: string;
  thumbnailUrl?: string;
  videoUrl?: string;
}

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'outline';

export type ButtonSize = 'sm' | 'md';

export type GridColumns = 2 | 3 | 4 | 5;

export interface RouteParams {
  [key: string]: string | string[] | undefined;
}

export interface LeadershipParams extends RouteParams {
  year: string;
}

export interface GameParams extends RouteParams {
  game: string;
}

export type Year = string;

// ============================================================================
// Game Logic Types
// ============================================================================

export type GameSlug = 'valorant' | 'league-of-legends' | 'team-fight-tactics' | 'osu' | 'minecraft' | 'tetris';

/** A game's per-brand accent theming, e.g. for the Archives Command Deck. */
export interface GameAccent {
  /** Primary accent color (buttons, active states, chart bars). */
  color: string;
  /** Text/icon color that sits on top of an accent-filled surface. */
  on: string;
}

export interface GameConfig {
  slug: GameSlug;
  displayName: string;
  shortName: string;
  imageUrl: string;
  accent: GameAccent;
  /**
   * Whether this title runs a separate Junior Varsity division at all.
   * Valorant and League of Legends field distinct Varsity/JV squads; the
   * per-player titles (Teamfight Tactics, osu!, Minecraft, TETR.IO) run one
   * undivided field that `toHubDivision` (app/lib/db/match-page.ts) always
   * folds onto Varsity. Their JV route is structurally empty, not merely
   * unpublished, so this flag lets the JV hub and the sitemap say so.
   */
  hasJvSplit: boolean;
  /**
   * The structural competition model this game operates under.
   * - 'team': League-style competition with multi-week schedules, Varsity/JV divisions (Valorant, LoL).
   * - 'tournament': Tournament-style competition with bracket progression, stages, and player matches (TETR.IO, TFT).
   */
  competitionModel: 'team' | 'tournament';
  /** Turns on the broadcast design (spec-081) for every competition page of this game. */
  broadcast?: boolean;
}

export type NavigationState = 'league' | 'game';

export interface NavigationStateResult {
  state: NavigationState;
  game?: GameSlug;
}

export interface GameNavigationItem {
  label: string;
  href: string;
  key: string;
}

// ============================================================================
// Database Entity Types (Aligned with schema.ts)
// ============================================================================

export interface DBGame {
  id: string;
  slug: string;
  displayName: string;
  shortName: string;
  imageUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DBSchool {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  joinedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface DBMember {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  discord: string | null;
  graduationYear: number | null;
  schoolId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DBTeam {
  id: string;
  schoolId: string;
  gameId: string;
  seasonId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface DBRoster {
  id: string;
  teamId: string;
  name: string;
  division: string;
  createdAt: Date;
  updatedAt: Date;
  wins?: number;
  losses?: number;
}

export interface DBPlayer {
  id: string;
  rosterId: string;
  memberId: string;
  role: 'captain' | 'player' | 'coach' | 'sub';
  ign: string | null;
  bio: string | null;
  isCaptain: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface DBNewsPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  category: string;
  publishedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface DBLeadership {
  id: string;
  memberId: string | null;
  name: string;
  role: string;
  year: string;
  bio: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DBPerson {
  id: string;
  fullName: string;
  preferredName: string | null;
  handle: string | null;
  avatarUrl: string | null;
  storageKey: string | null;
  highSchool: string | null;
  university: string | null;
  graduationYear: number | null;
  bio: string | null;
  email: string | null;
  discord: string | null;
  userId: string | null;
  memberId: string | null;
  isActive: boolean;
  deletedAt: Date | null;
  deletedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DBLeadershipTerm {
  id: string;
  personId: string;
  year: string;
  role: string;
  department: string | null;
  displayOrder: number;
  termBio: string | null;
  deletedAt: Date | null;
  deletedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface School {
  id: string;
  name: string;
  logoUrl: string | null;
}

export interface Game {
  id?: string;
  title: string;
  imageUrl: string;
}

export interface Leader {
  name: string;
  role: string;
  bio?: string;
  image?: string;
}

export interface DBSeason {
  id: string;
  gameId: string;
  name: string;
  isActive: boolean;
  /** Raw DB value – always 'divided' | 'combined'; use toStandingsFormat() to narrow safely. */
  standingsFormat: string;
  createdAt: Date;
  updatedAt: Date;
}

export * from './careers';

