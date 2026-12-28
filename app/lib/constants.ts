import type { NavigationItem, SocialLink, GameSlug, GameConfig, NavigationStateResult, Game } from '@/app/types';

// ============================================================================
// Site Configuration
// ============================================================================

export const SITE_CONFIG = {
  name: 'NYC High School Esports League',
  company: 'EZ Esports',
  description: 'Shaping the leaders of tomorrow through their passion for esports today.',
} as const;

// ============================================================================
// Route Constants
// ============================================================================

export const ROUTES = {
  home: '/',
  about: '/about',
  gallery: '/gallery',
  news: '/news',
  leadership: '/leadership',
  archives: '/archives',
  apply: '/apply',
  staffApp: '/apply/staff',
  careers: '/careers',
  sponsors: '/sponsors',
  privacy: '/privacy',
  rules: '/rules',
  handbook: '/handbook',
  terms: '/terms',
  contact: '/contact',
} as const;

export const getLeadershipRoute = (year: string): string => `${ROUTES.leadership}/${year}`;

export const HERO_ROUTES = [
  ROUTES.home,
  ROUTES.about,
  ROUTES.gallery,
  ROUTES.news,
  ROUTES.careers,
  ROUTES.sponsors,
  ROUTES.contact,
  ROUTES.privacy,
  ROUTES.rules,
];

/** Check if current route features a full dark hero header section. */
export function hasHeroRoute(pathname: string): boolean {
  // The cached homepage is regenerated with the pathname '/index', not '/'.
  const path = pathname === '/index' ? ROUTES.home : pathname;
  return HERO_ROUTES.some((route) => path === route) || path.startsWith('/news/');
}

// ============================================================================
// Canonical Domain
// ============================================================================

/**
 * The site's real production domain. Used as the fallback wherever
 * `NEXT_PUBLIC_APP_URL` is unset, so metadata/sitemap/robots/OG output never
 * silently points at the old `ez-esports.vercel.app` deployment URL.
 */
export const CANONICAL_APP_URL = 'https://ezesports.org';

// ============================================================================
// Game Constants
// ============================================================================

export const GAMES: Record<GameSlug, GameConfig> = {
  valorant: {
    slug: 'valorant',
    displayName: 'Valorant',
    shortName: 'Valorant',
    imageUrl: '/images/games/val-banner.png',
    accent: { color: '#FF4655', on: '#FFFFFF' },
    hasJvSplit: true,
    competitionModel: 'team',
    broadcast: true,
  },
  'league-of-legends': {
    slug: 'league-of-legends',
    displayName: 'League of Legends',
    shortName: 'League',
    imageUrl: '/images/games/lol-banner.png',
    accent: { color: '#C8AA6E', on: '#1C1508' },
    hasJvSplit: true,
    competitionModel: 'team',
  },
  // Teamfight Tactics, osu!, Minecraft, and TETR.IO run one undivided field
  // per season (rosters/standings are written with division 'All'), so
  // `toHubDivision` always folds them onto Varsity. There is no JV split to
  // show, ever, not just one that hasn't been published yet.
  'team-fight-tactics': {
    slug: 'team-fight-tactics',
    displayName: 'Teamfight Tactics',
    shortName: 'Teamfight Tactics',
    imageUrl: '/images/games/tft-banner.png',
    accent: { color: '#9D7FE0', on: '#1A1330' },
    hasJvSplit: false,
    competitionModel: 'tournament',
  },
  osu: {
    slug: 'osu',
    displayName: 'osu!',
    shortName: 'osu!',
    imageUrl: '/images/hero-background.jpg',
    accent: { color: '#FF66AA', on: '#FFFFFF' },
    hasJvSplit: false,
    competitionModel: 'tournament',
  },
  minecraft: {
    slug: 'minecraft',
    displayName: 'Minecraft',
    shortName: 'Minecraft',
    imageUrl: '/images/hero-background.jpg',
    accent: { color: '#478A3A', on: '#FFFFFF' },
    hasJvSplit: false,
    competitionModel: 'team',
  },
  tetris: {
    slug: 'tetris',
    displayName: 'TETR.IO',
    shortName: 'TETR.IO',
    imageUrl: '/images/games/tetrio-banner.png',
    accent: { color: '#0099FF', on: '#FFFFFF' },
    hasJvSplit: false,
    competitionModel: 'tournament',
  },
} as const;

export const GAME_SLUGS: GameSlug[] = ['valorant', 'team-fight-tactics', 'league-of-legends', 'osu', 'minecraft', 'tetris'];

/** Whether this game's competition pages use the broadcast design (spec-081). */
export const usesBroadcast = (game: string): boolean => Boolean(GAMES[game as GameSlug]?.broadcast);

/**
 * Maps any alias (e.g. 'tetr-io' or 'tetrio') to the canonical route slug ('tetris').
 */
export function canonicalGameSlug(slug: string): GameSlug | string {
  if (slug === 'tetr-io' || slug === 'tetrio') return 'tetris';
  return slug;
}

/**
 * Maps a canonical route slug to the database slug if different (e.g. 'tetris' -> 'tetr-io').
 */
export function dbGameSlug(slug: string): string {
  if (slug === 'tetris') return 'tetr-io';
  return slug;
}

// ============================================================================
// Game Route Helpers
// ============================================================================

export const getGameRoute = (gameSlug: GameSlug): string => `/${gameSlug}`;

export const getGameSubRoute = (
  gameSlug: GameSlug,
  subRoute: 'schedule' | 'bracket' | 'standings' | 'teams' | 'roster'
): string => {
  return `/${gameSlug}/${subRoute}`;
};

/**
 * The game hub serves one division at a time, and which one is part of the
 * page's identity, not a filter on it, so it lives in the path rather than a
 * query string. These are real route segments under `app/(marketing)/[game]/`,
 * siblings of `schedule`/`standings`/`teams`; `/[game]` itself redirects to the
 * Varsity one.
 */
export const DIVISION_SEGMENTS = { Varsity: 'varsity', JV: 'junior-varsity' } as const;
export type DivisionSegment = (typeof DIVISION_SEGMENTS)[keyof typeof DIVISION_SEGMENTS];

export const getGameDivisionRoute = (
  gameSlug: GameSlug,
  division: keyof typeof DIVISION_SEGMENTS
): string => `/${gameSlug}/${DIVISION_SEGMENTS[division]}`;

/**
 * Whether `pathname` is the hub overview for `gameSlug`. The bare `/[game]`
 * only ever appears as a redirect source, so the sub-header's Overview tab has
 * to recognise the division paths it lands on, or it highlights nothing.
 */
export const isGameOverviewPath = (pathname: string, gameSlug: GameSlug): boolean =>
  pathname === `/${gameSlug}` ||
  Object.values(DIVISION_SEGMENTS).some((segment) => pathname === `/${gameSlug}/${segment}`);

export const isGameRoute = (pathname: string): boolean => {
  return GAME_SLUGS.some((slug) => pathname.startsWith(`/${slug}`));
};

export const getGameFromPath = (pathname: string): GameSlug | null => {
  for (const slug of GAME_SLUGS) {
    if (pathname.startsWith(`/${slug}`)) {
      return slug;
    }
  }
  return null;
};

export const getNavigationState = (pathname: string): NavigationStateResult => {
  const game = getGameFromPath(pathname);
  if (game) {
    return { state: 'game', game };
  }
  return { state: 'league' };
};

// ============================================================================
// Game Data Helpers
// ============================================================================

// Map game slugs to short IDs for GameShowcase component
const gameSlugToId: Record<GameSlug, string> = {
  'league-of-legends': 'lol',
  'valorant': 'val',
  'team-fight-tactics': 'tft',
  osu: 'osu',
  minecraft: 'mc',
  tetris: 'tetris',
} as const;

/**
 * Converts GAMES constant to Game[] format for use in GameShowcase component
 */
export const getGamesForShowcase = (): Game[] => {
  const activeSlugs: GameSlug[] = ['valorant', 'team-fight-tactics', 'league-of-legends', 'tetris'];
  return activeSlugs.map((slug) => {
    const gameConfig = GAMES[slug];
    return {
      id: gameSlugToId[slug],
      title: gameConfig.displayName,
      imageUrl: gameConfig.imageUrl,
    };
  });
};

// ============================================================================
// API/URL Constants
// ============================================================================

// Privacy-enhanced mode: youtube-nocookie.com does not set Google advertising/
// tracking cookies until the viewer presses play, reducing pre-consent tracking
// exposure under GDPR/ePrivacy. It does not by itself remove any consent
// obligation.
export const YOUTUBE_EMBED_BASE_URL = 'https://www.youtube-nocookie.com/embed';

export const EXTERNAL_LINKS = {
  twitch: 'https://www.twitch.tv',
  youtube: 'https://www.youtube.com',
} as const;

// ============================================================================
// Navigation
// ============================================================================

export const NAV_ITEMS: NavigationItem[] = [
  { label: 'Leadership', href: ROUTES.leadership },
  { label: 'Support Esports', href: ROUTES.sponsors },
];

export const SOCIAL_LINKS: SocialLink[] = [
  { platform: 'discord', url: 'https://discord.com/invite/RajSZqNyvu', label: 'Discord' },
  { platform: 'instagram', url: 'https://www.instagram.com/e.z.esports/', label: 'Instagram' },
  { platform: 'twitter', url: 'https://x.com/ezesportsleague', label: 'Twitter' },
  { platform: 'youtube', url: 'https://www.youtube.com/channel/UCs6cNSviggm11aZwfV8XrAg', label: 'YouTube' },
  { platform: 'twitch', url: 'https://www.twitch.tv/ezesportsNYC', label: 'Twitch' },
  { platform: 'linkedin', url: 'https://www.linkedin.com/company/nyc-ez-esports/posts/?feedView=all', label: 'LinkedIn' },
];

/** Footer columns. The first three follow the header nav tabs (spec-074). */
export const FOOTER_COLUMNS: { title: string; links: NavigationItem[] }[] = [
  {
    title: 'Who We Are',
    links: [
      { label: 'About', href: ROUTES.about },
      { label: 'Leadership', href: ROUTES.leadership },
      { label: 'News', href: ROUTES.news },
      { label: 'Gallery', href: ROUTES.gallery },
      { label: 'Sponsors', href: ROUTES.sponsors },
    ],
  },
  {
    title: 'Get Involved',
    links: [
      { label: 'Apply to Play', href: ROUTES.apply },
      { label: 'Careers', href: ROUTES.careers },
      { label: 'Contact', href: ROUTES.contact },
    ],
  },
  {
    title: 'Competition',
    links: [
      { label: 'Archives', href: ROUTES.archives },
      { label: 'League Rules', href: ROUTES.rules },
      { label: 'Student Handbook', href: ROUTES.handbook },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy Policy', href: ROUTES.privacy },
      { label: 'Terms of Service', href: ROUTES.terms },
    ],
  },
  {
    title: 'Portals',
    links: [
      { label: 'Manager Portal', href: '/portal' },
      { label: 'Staff Login', href: '/login' },
    ],
  },
];

export const FOOTER_LINKS: NavigationItem[] = FOOTER_COLUMNS.flatMap((column) => column.links);

// ============================================================================
// Component-Specific Constants
// ============================================================================

// Per-item width classes for a centered flex-wrap gallery (gap-6 = 1.5rem).
// Width = (100% - (cols-1) * gap) / cols, so full rows fill edge-to-edge and any
// partial last row stays centered instead of left-aligned. Mobile is always 2-up.
export const GALLERY_ITEM_WIDTHS: Record<2 | 3 | 4 | 5, string> = {
  2: 'w-[calc(50%_-_0.75rem)]',
  3: 'w-[calc(50%_-_0.75rem)] md:w-[calc(33.333%_-_1rem)]',
  4: 'w-[calc(50%_-_0.75rem)] md:w-[calc(25%_-_1.125rem)]',
  5: 'w-[calc(50%_-_0.75rem)] md:w-[calc(20%_-_1.2rem)]',
} as const;

export const BUTTON_VARIANTS = {
  primary: 'primary',
  secondary: 'secondary',
} as const;

// ============================================================================
// Metadata Constants
// ============================================================================

export const METADATA = {
  defaultTitle: 'EZ Esports | NYC High School Esports League',
  defaultDescription: SITE_CONFIG.description,
  siteName: SITE_CONFIG.company,
} as const;

// ============================================================================
// Loading Screen Constants
// ============================================================================

export const LOADING_SCREEN_TIMINGS = {
  showLogo: 800,
  barsExtend: 800,
  cleanup: 400,
} as const;

export const LOADING_SCREEN_ANIMATIONS = {
  barsExtend: {
    duration: 0.6,
    ease: [0.4, 0, 0.2, 1] as [number, number, number, number],
  },
  overlayFade: {
    duration: 0.3,
  },
} as const;