import 'server-only';
import { unstable_cache } from 'next/cache';

/**
 * Cache tags of the season pages. A page carries the tags of what it shows, so a save expires only
 * the pages that show the thing it changed (see revalidate-seasons.ts).
 */
export const seasonTag = (seasonId: string) => `season:${seasonId}`;
/** Which seasons and tournaments a game has, what they are called and which one is current. */
export const seasonListTag = (gameSlug: string) => `season-list:${gameSlug}`;
/** A school's own page: its name, logo, visibility and which seasons it is in. */
export const schoolTag = (schoolId: string) => `school:${schoolId}`;
/** School pages that answered 404, so a new or restored school replaces them. */
export const SCHOOL_MISSING_TAG = 'school-missing';

/**
 * Tags the page being rendered. The cached value is irrelevant: `unstable_cache` records its tags on
 * the page, while the page's data is read straight from the database on every regeneration, so a
 * regeneration can never serve rows from an older data cache entry.
 */
export async function tagPage(...tags: string[]): Promise<void> {
  if (tags.length === 0) return;
  await unstable_cache(async () => true, ['page-tags', ...tags], { tags })();
}
