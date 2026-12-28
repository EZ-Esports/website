import type { GameSlug } from '@/app/types';
import { GAME_SLUGS, ROUTES } from './constants';

/**
 * One URL per season. The bare path is the game's current season; any other season has its own
 * path under `seasons/`. A school slug only ever comes after `teams/`, so it cannot collide with
 * a season or a view.
 *
 *   /{game}/standings                      current season
 *   /{game}/seasons/{season}/standings     another season
 *   /{game}/teams/{school}
 *   /{game}/seasons/{season}/teams/{school}
 */
export type SeasonView = 'standings' | 'schedule' | 'bracket' | 'teams';

/** `season` null or omitted is the current season. For brackets the key is the tournament slug. */
export function seasonPath(game: string, view: SeasonView, season?: string | null, school?: string): string {
  const base = season ? `/${game}/seasons/${encodeURIComponent(season)}` : `/${game}`;
  return `${base}/${view}${school ? `/${school}` : ''}`;
}

/** Dynamic params arrive percent-encoded when a season name needed it. */
export function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** Whether `pathname` is this view of the game, in any season (school pages count as `teams`). */
export function isSeasonViewPath(pathname: string, game: string, view: SeasonView): boolean {
  return new RegExp(`^/${game}(/seasons/[^/]+)?/${view}(/.*)?$`).test(pathname);
}

export const archivePath = (game: string): string => `/archives/${game}`;

/** The game whose archive `pathname` shows. `/archives` shows the first game's. */
export const getArchiveGame = (pathname: string): GameSlug | null =>
  pathname === ROUTES.archives ? GAME_SLUGS[0] : (GAME_SLUGS.find((slug) => pathname === archivePath(slug)) ?? null);

/** Old query parameters that are now part of the path. A redirected link still carries them. */
export const LEGACY_PARAMS = ['season', 'tournament', 'game'];

/**
 * The part of the current query to take along to another season's page. The old parameters stay
 * behind: the router would redirect on them, straight back to the season just left.
 */
export function carriedQuery(search: string): string {
  const params = new URLSearchParams(search);
  LEGACY_PARAMS.forEach((key) => params.delete(key));
  const query = params.toString();
  return query ? `?${query}` : '';
}
