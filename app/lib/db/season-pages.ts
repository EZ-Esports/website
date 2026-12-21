import 'server-only';
import { and, asc, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { db } from './index';
import * as schema from './schema';
import { dbGameSlug } from '../constants';
import { areOutcomesPublic } from '../season-outcomes';

/*
 * Reads for the season pages. Deliberately uncached: the cached `seasons` and `schools` reads carry
 * tags that would tie every season's page to any save of either.
 */

export interface GameSeason {
  id: string;
  name: string;
  isActive: boolean;
  outcomesPublic: boolean;
}

/** A game's seasons, newest first. */
export async function getGameSeasonList(gameSlug: string): Promise<GameSeason[]> {
  const rows = await db
    .select({
      id: schema.seasons.id,
      name: schema.seasons.name,
      isActive: schema.seasons.isActive,
      outcomesFinalizedAt: schema.seasons.outcomesFinalizedAt,
    })
    .from(schema.seasons)
    .innerJoin(schema.games, eq(schema.seasons.gameId, schema.games.id))
    .where(inArray(schema.games.slug, [gameSlug, dbGameSlug(gameSlug)]))
    .orderBy(desc(schema.seasons.name));

  return rows.map(({ outcomesFinalizedAt, ...r }) => ({
    ...r,
    outcomesPublic: areOutcomesPublic({ outcomesFinalizedAt }),
  }));
}

/** The same schools `getCachedSchools` lists. */
export async function getPublicSchools() {
  return db
    .select()
    .from(schema.schools)
    .where(and(eq(schema.schools.isActive, true), isNull(schema.schools.deletedAt)))
    .orderBy(asc(schema.schools.displayOrder), asc(schema.schools.name));
}

/** Every season whose pages can name this school: membership, rosters, standings or a bracket match. */
export async function getSeasonIdsOfSchool(schoolId: string): Promise<string[]> {
  const [members, rosters, standings, brackets] = await Promise.all([
    db.select({ seasonId: schema.seasonSchools.seasonId }).from(schema.seasonSchools)
      .where(eq(schema.seasonSchools.schoolId, schoolId)),
    db.select({ seasonId: schema.rosters.seasonId }).from(schema.rosters)
      .where(eq(schema.rosters.schoolId, schoolId)),
    db.select({ seasonId: schema.seasonStandings.seasonId }).from(schema.seasonStandings)
      .where(eq(schema.seasonStandings.schoolId, schoolId)),
    db.select({ seasonId: schema.tournaments.seasonId }).from(schema.tournamentMatches)
      .innerJoin(schema.tournaments, eq(schema.tournamentMatches.tournamentId, schema.tournaments.id))
      .where(or(eq(schema.tournamentMatches.homeSchoolId, schoolId), eq(schema.tournamentMatches.awaySchoolId, schoolId))),
  ]);
  return [...new Set([...members, ...rosters, ...standings, ...brackets].flatMap((r) => (r.seasonId ? [r.seasonId] : [])))];
}

/** Seasons whose rosters list any of these members. */
export async function getSeasonIdsOfMembers(memberIds: string[]): Promise<string[]> {
  if (memberIds.length === 0) return [];
  const rows = await db
    .select({ seasonId: schema.rosters.seasonId })
    .from(schema.players)
    .innerJoin(schema.rosters, eq(schema.players.rosterId, schema.rosters.id))
    .where(inArray(schema.players.memberId, memberIds));
  return [...new Set(rows.map((r) => r.seasonId))];
}

export interface GameSeasonRefs {
  gameSlug: string | null;
  seasons: { id: string; name: string; isActive: boolean }[];
}

/** A game's seasons as they stand before a write, for working out what the write expires. */
export async function getGameSeasonRefs(gameId: string): Promise<GameSeasonRefs> {
  const rows = await db
    .select({
      gameSlug: schema.games.slug,
      id: schema.seasons.id,
      name: schema.seasons.name,
      isActive: schema.seasons.isActive,
    })
    .from(schema.games)
    .leftJoin(schema.seasons, eq(schema.seasons.gameId, schema.games.id))
    .where(eq(schema.games.id, gameId));
  return {
    gameSlug: rows[0]?.gameSlug ?? null,
    seasons: rows.flatMap((r) => (r.id ? [{ id: r.id, name: r.name!, isActive: r.isActive! }] : [])),
  };
}

export async function getGameSeasonRefsOfSeason(seasonId: string): Promise<GameSeasonRefs> {
  const [row] = await db
    .select({ gameId: schema.seasons.gameId })
    .from(schema.seasons)
    .where(eq(schema.seasons.id, seasonId))
    .limit(1);
  return row ? getGameSeasonRefs(row.gameId) : { gameSlug: null, seasons: [] };
}
