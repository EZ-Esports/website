'use server';

import { requirePermission } from '@/app/lib/auth';
import { Permissions } from '@/app/lib/roles';
import { revalidatePath, updateTag } from 'next/cache';
import { sanitizeDbError } from '@/app/lib/text-utils';
import { isValidSeasonName, SEASON_NAME_ERROR } from '@/app/lib/season-name';
import { db } from '@/app/lib/db';
import * as schema from '@/app/lib/db/schema';
import { and, eq, isNull } from 'drizzle-orm';
import {
  createGameInDb,
  updateGameInDb,
  deleteGameInDb,
  createSeasonInDb,
  updateSeasonInDb,
  deleteSeasonInDb,
} from '@/app/lib/db/queries';
import { revalidateGameHubs } from '@/app/lib/revalidate-public';
import { revalidateSeasonList, revalidateSeasons } from '@/app/lib/revalidate-seasons';
import { getGameSeasonRefs, getGameSeasonRefsOfSeason } from '@/app/lib/db/season-pages';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * The staff-facing reason when a delete was refused on purpose (matches exist, `DeleteRefusedError`),
 * so it is shown instead of a generic message; null for any other failure.
 */
function refusalMessage(error: unknown): string | null {
  return error instanceof Error && error.name === 'DeleteRefusedError' ? error.message : null;
}

function revalidateLeague() {
  updateTag('games');
  updateTag('seasons');
  updateTag('teams');
  // 'layout' also covers the per-season pages (/admin/league/[seasonId]), whose header chips and
  // lock / publish state must follow a change made on them.
  revalidatePath('/admin/league', 'layout');
  revalidatePath('/admin/matches');
  // The per-school roster pages (/admin/schools/[schoolId]/rosters) show seasons and games.
  revalidatePath('/admin/schools', 'layout');
  revalidatePath('/');
  revalidateGameHubs();
}

// --- GAME ACTIONS ---

export async function createGame(formData: FormData) {
  await requirePermission(Permissions.MANAGE_LEAGUE);
  try {
    const displayName = (formData.get('displayName') as string)?.trim();
    const shortName = (formData.get('shortName') as string)?.trim();
    const imageUrl = (formData.get('imageUrl') as string) || null;

    if (!displayName || !shortName) {
      return { success: false, error: 'Display name and short name are required.' };
    }

    const slug = slugify(displayName);
    const game = await createGameInDb({ displayName, shortName, slug, imageUrl });

    revalidateLeague();
    return { success: true, game };
  } catch (error) {
    console.error(error);
    return { success: false, error: sanitizeDbError(error) };
  }
}

export async function updateGame(id: string, formData: FormData) {
  await requirePermission(Permissions.MANAGE_LEAGUE);
  try {
    const displayName = (formData.get('displayName') as string)?.trim();
    const shortName = (formData.get('shortName') as string)?.trim();
    const imageUrl = (formData.get('imageUrl') as string) || null;

    if (!displayName || !shortName) {
      return { success: false, error: 'Display name and short name are required.' };
    }

    const game = await updateGameInDb(id, { displayName, shortName, imageUrl });

    revalidateLeague();
    return { success: true, game };
  } catch (error) {
    console.error(error);
    return { success: false, error: sanitizeDbError(error) };
  }
}

export async function deleteGame(id: string) {
  await requirePermission(Permissions.MANAGE_LEAGUE);
  try {
    const { gameSlug, seasons } = await getGameSeasonRefs(id);
    await deleteGameInDb(id);
    revalidateLeague();
    revalidateSeasons(...seasons.map((s) => s.id));
    revalidateSeasonList(gameSlug);
    return { success: true };
  } catch (error) {
    console.error(error);
    return { success: false, error: refusalMessage(error) ?? 'Cannot delete game — it may have active seasons or teams linked to it.' };
  }
}

// --- SEASON ACTIONS ---

export async function createSeason(formData: FormData) {
  await requirePermission(Permissions.MANAGE_LEAGUE);
  try {
    const gameId = (formData.get('gameId') as string)?.trim();
    const name = (formData.get('name') as string)?.trim();
    const isActive = formData.get('isActive') === 'true';
    const standingsFormatRaw = (formData.get('standingsFormat') as string)?.trim();
    const standingsFormat = standingsFormatRaw === 'combined' ? 'combined' : 'divided';

    if (!gameId || !name) {
      return { success: false, error: 'Game and season name are required.' };
    }
    if (!isValidSeasonName(name)) {
      return { success: false, error: SEASON_NAME_ERROR };
    }

    const before = await getGameSeasonRefs(gameId);
    const season = await createSeasonInDb({ gameId, name, isActive, standingsFormat });

    revalidateLeague();
    // Activating retires (and publishes) the season that was active.
    if (isActive) revalidateSeasons(...before.seasons.filter((s) => s.isActive).map((s) => s.id));
    revalidateSeasonList(before.gameSlug);
    return { success: true, season };
  } catch (error) {
    console.error(error);
    return { success: false, error: sanitizeDbError(error) };
  }
}

export async function updateSeason(id: string, formData: FormData) {
  await requirePermission(Permissions.MANAGE_LEAGUE);
  try {
    const name = (formData.get('name') as string)?.trim();
    const isActive = formData.get('isActive') === 'true';
    const standingsFormatRaw = (formData.get('standingsFormat') as string)?.trim();
    const standingsFormat = standingsFormatRaw ? (standingsFormatRaw === 'combined' ? 'combined' : 'divided') : undefined;

    if (!name) {
      return { success: false, error: 'Season name is required.' };
    }
    if (!isValidSeasonName(name)) {
      // A legacy non-conforming name may be kept as-is (for example when only toggling
      // Active), but it can never be changed to another non-conforming name.
      const [existing] = await db
        .select({ name: schema.seasons.name })
        .from(schema.seasons)
        .where(eq(schema.seasons.id, id))
        .limit(1);
      if (!existing || existing.name !== name) {
        return { success: false, error: SEASON_NAME_ERROR };
      }
    }

    const before = await getGameSeasonRefsOfSeason(id);
    const season = await updateSeasonInDb(id, { name, isActive, standingsFormat });

    revalidateLeague();
    const old = before.seasons.find((s) => s.id === id);
    // Activating also retires (and publishes) the season that was active.
    revalidateSeasons(id, ...(isActive ? before.seasons.filter((s) => s.isActive).map((s) => s.id) : []));
    // Every page of the game shows its season picker, so only a change to what that lists reaches them.
    if (old?.name !== name || old.isActive !== isActive) revalidateSeasonList(before.gameSlug);
    return { success: true, season };
  } catch (error) {
    console.error(error);
    return { success: false, error: sanitizeDbError(error) };
  }
}

export async function deleteSeason(id: string) {
  await requirePermission(Permissions.MANAGE_LEAGUE);
  try {
    const { gameSlug } = await getGameSeasonRefsOfSeason(id);
    await deleteSeasonInDb(id);
    revalidateLeague();
    revalidateSeasons(id);
    revalidateSeasonList(gameSlug);
    return { success: true };
  } catch (error) {
    console.error(error);
    return { success: false, error: refusalMessage(error) ?? sanitizeDbError(error) };
  }
}

// --- SEASON ROSTER LOCK ---

/**
 * Sets or clears `seasons.rosters_locked_at`. The manager portal reads the column straight from
 * the database on every request (no unstable_cache), so the change is effective immediately;
 * `revalidateLeague` still refreshes the `seasons`/`teams` tags and the admin pages.
 */
async function setSeasonRostersLocked(seasonId: string, locked: boolean) {
  await requirePermission(Permissions.MANAGE_LEAGUE);
  try {
    if (!seasonId) {
      return { success: false, error: 'Season is required.' };
    }
    // Locking only stamps an unlocked season, so a repeat lock keeps the original timestamp.
    const updated = await db
      .update(schema.seasons)
      .set({ rostersLockedAt: locked ? new Date() : null })
      .where(
        locked
          ? and(eq(schema.seasons.id, seasonId), isNull(schema.seasons.rostersLockedAt))
          : eq(schema.seasons.id, seasonId)
      )
      .returning({ id: schema.seasons.id });
    if (updated.length === 0) {
      const [existing] = await db
        .select({ id: schema.seasons.id })
        .from(schema.seasons)
        .where(eq(schema.seasons.id, seasonId))
        .limit(1);
      if (!existing) {
        return { success: false, error: 'Season not found.' };
      }
    }
    revalidateLeague();
    revalidatePath('/portal');
    return { success: true };
  } catch (error) {
    console.error(error);
    return { success: false, error: sanitizeDbError(error) };
  }
}

export async function lockSeasonRosters(seasonId: string) {
  return setSeasonRostersLocked(seasonId, true);
}

export async function unlockSeasonRosters(seasonId: string) {
  return setSeasonRostersLocked(seasonId, false);
}

// --- SEASON OUTCOMES PUBLICATION ---

/**
 * Sets or clears `seasons.outcomes_finalized_at`, which gates every public view of
 * the season's matches, scores, results, standings and records (see `areOutcomesPublic`).
 * Public reads sit behind the `seasons`, `matches`, `teams` and `rosters` tags and
 * several per-route pages, so all of them are refreshed here.
 */
async function setSeasonOutcomesFinalized(seasonId: string, finalized: boolean) {
  await requirePermission(Permissions.MANAGE_LEAGUE);
  try {
    if (!seasonId) {
      return { success: false, error: 'Season is required.' };
    }
    // Publishing only stamps an unpublished season, so a repeat keeps the original timestamp.
    const updated = await db
      .update(schema.seasons)
      .set({ outcomesFinalizedAt: finalized ? new Date() : null })
      .where(
        finalized
          ? and(eq(schema.seasons.id, seasonId), isNull(schema.seasons.outcomesFinalizedAt))
          : eq(schema.seasons.id, seasonId)
      )
      .returning({ id: schema.seasons.id });
    if (updated.length === 0) {
      const [existing] = await db
        .select({ id: schema.seasons.id })
        .from(schema.seasons)
        .where(eq(schema.seasons.id, seasonId))
        .limit(1);
      if (!existing) {
        return { success: false, error: 'Season not found.' };
      }
    }
    revalidateLeague();
    // `matches` backs the cached homepage results; `seasons` (via revalidateLeague, which also
    // refreshes `/`) backs the public season list that carries the published flag.
    updateTag('matches');
    updateTag('rosters');
    revalidateSeasons(seasonId);
    return { success: true };
  } catch (error) {
    console.error(error);
    return { success: false, error: sanitizeDbError(error) };
  }
}

export async function publishSeasonOutcomes(seasonId: string) {
  return setSeasonOutcomesFinalized(seasonId, true);
}

export async function hideSeasonOutcomes(seasonId: string) {
  return setSeasonOutcomesFinalized(seasonId, false);
}
