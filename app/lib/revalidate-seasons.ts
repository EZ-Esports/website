import 'server-only';
import { revalidatePath } from 'next/cache';
import { updateCacheTags } from './cache';
import { canonicalGameSlug } from './constants';
import { getSeasonIdsOfMembers, getSeasonIdsOfSchool } from './db/season-pages';
import { SCHOOL_MISSING_TAG, schoolTag, seasonListTag, seasonTag } from './season-tags';

/*
 * What a save expires among the season pages. Server Actions only (`updateTag`). Ids come from the
 * rows the action wrote; a missing id is skipped, since every caller passes what its write returned.
 */

type Id = string | null | undefined;

function expire(tags: string[]): void {
  updateCacheTags(...new Set(tags));
}

const ids = (values: Id[]) => values.filter((v): v is string => Boolean(v));

/** The pages of these seasons: standings, schedule, bracket, teams, school pages and the game's archive. */
export function revalidateSeasons(...seasonIds: Id[]): void {
  expire(ids(seasonIds).map(seasonTag));
}

/** A season was added, removed, renamed or (de)activated: the game's season pickers and current season. */
export function revalidateSeasonList(...gameSlugs: Id[]): void {
  expire(ids(gameSlugs).map((slug) => seasonListTag(canonicalGameSlug(slug))));
}

/** A school's own pages, for a change to which seasons it is in. */
export function revalidateSchoolPages(...schoolIds: Id[]): void {
  expire(ids(schoolIds).map(schoolTag));
}

/**
 * The write is already committed, so a failed lookup must not report it as failed. Expire every
 * public page instead: costly, but nothing stale lingers.
 */
async function lookup(run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    console.error('Season revalidation lookup failed; refreshing all public pages', error);
    revalidatePath('/(marketing)', 'layout');
  }
}

/** A school was added: replaces school pages that answered 404. */
export function revalidateMissingSchools(): void {
  expire([SCHOOL_MISSING_TAG]);
}

/** A school was edited, hidden, restored or removed. */
export async function revalidateSchool(schoolId: string): Promise<void> {
  expire([schoolTag(schoolId), SCHOOL_MISSING_TAG]);
  await lookup(async () => revalidateSeasons(...(await getSeasonIdsOfSchool(schoolId))));
}

/** A member's name changed, which shows on every season roster they are on. */
export async function revalidateMembers(memberIds: Id[]): Promise<void> {
  await lookup(async () => revalidateSeasons(...(await getSeasonIdsOfMembers(ids(memberIds)))));
}
