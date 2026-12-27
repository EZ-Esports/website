import 'server-only';
import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from './index';
import * as schema from './schema';
import { DIVISIONS, canonicalDivision, type CanonicalDivision } from './match-page';
import {
  allowanceKey,
  hasUsedRescheduleAllowance,
  type RescheduleRequestItem,
  type RescheduleStatus,
} from '../reschedule-rules';

const requesterSchool = alias(schema.schools, 'requester_school');
const homeRoster = alias(schema.rosters, 'home_roster');
const awayRoster = alias(schema.rosters, 'away_roster');

/**
 * The most recent request for each match, with its proposed times. A match can have many
 * resolved requests over time but at most one open one (a unique index), so the latest by
 * creation is the open one when there is one. Matches without a request are absent.
 */
export async function getLatestRescheduleRequests(
  matchIds: string[]
): Promise<Map<string, RescheduleRequestItem>> {
  const latest = new Map<string, RescheduleRequestItem>();
  if (matchIds.length === 0) return latest;

  const rows = await db
    .select({
      id: schema.matchRescheduleRequests.id,
      matchId: schema.matchRescheduleRequests.matchId,
      status: schema.matchRescheduleRequests.status,
      isLate: schema.matchRescheduleRequests.isLate,
      reason: schema.matchRescheduleRequests.reason,
      requestedBySchoolId: schema.matchRescheduleRequests.requestedBySchoolId,
      requestedBySchoolName: requesterSchool.name,
      originalScheduledAt: schema.matchRescheduleRequests.originalScheduledAt,
      acceptedOptionId: schema.matchRescheduleRequests.acceptedOptionId,
      staffNote: schema.matchRescheduleRequests.staffNote,
      createdAt: schema.matchRescheduleRequests.createdAt,
    })
    .from(schema.matchRescheduleRequests)
    .innerJoin(requesterSchool, eq(schema.matchRescheduleRequests.requestedBySchoolId, requesterSchool.id))
    .where(inArray(schema.matchRescheduleRequests.matchId, matchIds))
    .orderBy(desc(schema.matchRescheduleRequests.createdAt), desc(schema.matchRescheduleRequests.id));

  const picked = rows.filter((row) => {
    if (latest.has(row.matchId)) return false;
    latest.set(row.matchId, {
      id: row.id,
      matchId: row.matchId,
      status: row.status as RescheduleStatus,
      isLate: row.isLate,
      reason: row.reason,
      requestedBySchoolId: row.requestedBySchoolId,
      requestedBySchoolName: row.requestedBySchoolName,
      originalScheduledAt: row.originalScheduledAt.toISOString(),
      options: [],
      acceptedOptionId: row.acceptedOptionId,
      staffNote: row.staffNote,
      createdAt: row.createdAt.toISOString(),
    });
    return true;
  });
  if (picked.length === 0) return latest;

  const options = await db
    .select()
    .from(schema.matchRescheduleOptions)
    .where(inArray(schema.matchRescheduleOptions.requestId, picked.map((r) => r.id)))
    .orderBy(schema.matchRescheduleOptions.proposedAt);
  const byRequest = new Map(picked.map((r) => [r.id, latest.get(r.matchId)!]));
  for (const option of options) {
    byRequest.get(option.requestId)?.options.push({
      id: option.id,
      proposedAt: option.proposedAt.toISOString(),
      proposedBy: option.proposedBy === 'opponent' ? 'opponent' : 'requester',
    });
  }
  return latest;
}

/**
 * For each match staff have moved, the time it moved from (ISO), taken from its most recent
 * approved request. Kept apart from `getLatestRescheduleRequests` so the "rescheduled" marker
 * survives a later request being declined or cancelled.
 */
export async function getRescheduledFrom(matchIds: string[]): Promise<Map<string, string>> {
  const movedFrom = new Map<string, string>();
  if (matchIds.length === 0) return movedFrom;

  const rows = await db
    .select({
      matchId: schema.matchRescheduleRequests.matchId,
      originalScheduledAt: schema.matchRescheduleRequests.originalScheduledAt,
    })
    .from(schema.matchRescheduleRequests)
    .where(
      and(
        inArray(schema.matchRescheduleRequests.matchId, matchIds),
        eq(schema.matchRescheduleRequests.status, 'approved')
      )
    )
    .orderBy(desc(schema.matchRescheduleRequests.decidedAt), desc(schema.matchRescheduleRequests.id));
  for (const row of rows) {
    if (!movedFrom.has(row.matchId)) movedFrom.set(row.matchId, row.originalScheduledAt.toISOString());
  }
  return movedFrom;
}

/**
 * The season + league buckets (of the seasons given) in which a school has used up its reschedule
 * allowance, as `allowanceKey(seasonId, league)` entries. A bucket is used when the school's
 * non-cancelled requests in that season, on matches where its own roster is in that league,
 * reach `MAX_RESCHEDULE_REQUESTS_PER_LEAGUE`. Same counting rule as the request action, which
 * re-checks it under a lock before writing.
 */
export async function getRescheduleAllowancesUsed(
  schoolId: string,
  seasonIds: string[]
): Promise<Set<string>> {
  const used = new Set<string>();
  if (seasonIds.length === 0) return used;

  // Counted in JS rather than with GROUP BY: grouping on an expression that carries a bound
  // parameter makes Postgres treat the select and group-by copies as different expressions.
  const rows = await db
    .select({
      seasonId: schema.matches.seasonId,
      homeSchoolId: homeRoster.schoolId,
      homeDivision: homeRoster.division,
      awayDivision: awayRoster.division,
    })
    .from(schema.matchRescheduleRequests)
    .innerJoin(schema.matches, eq(schema.matchRescheduleRequests.matchId, schema.matches.id))
    .innerJoin(homeRoster, eq(schema.matches.homeRosterId, homeRoster.id))
    .innerJoin(awayRoster, eq(schema.matches.awayRosterId, awayRoster.id))
    .where(
      and(
        eq(schema.matchRescheduleRequests.requestedBySchoolId, schoolId),
        inArray(schema.matches.seasonId, seasonIds),
        ne(schema.matchRescheduleRequests.status, 'cancelled')
      )
    );
  const counts = new Map<string, number>();
  for (const row of rows) {
    const league = canonicalDivision(row.homeSchoolId === schoolId ? row.homeDivision : row.awayDivision);
    const key = allowanceKey(row.seasonId, league);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  for (const [key, n] of counts) if (hasUsedRescheduleAllowance(n)) used.add(key);
  return used;
}

/**
 * The active seasons a school is a member of, one per game. These are the seasons in which a
 * manager can hold an editable allowance, so they are the ones shown to a staff admin.
 */
export async function getSchoolActiveSeasons(
  schoolId: string
): Promise<{ seasonId: string; seasonName: string; gameId: string; gameName: string }[]> {
  return db
    .select({
      seasonId: schema.seasons.id,
      seasonName: schema.seasons.name,
      gameId: schema.seasons.gameId,
      gameName: schema.games.displayName,
    })
    .from(schema.seasonSchools)
    .innerJoin(schema.seasons, eq(schema.seasonSchools.seasonId, schema.seasons.id))
    .innerJoin(schema.games, eq(schema.seasons.gameId, schema.games.id))
    .where(and(eq(schema.seasonSchools.schoolId, schoolId), eq(schema.seasons.isActive, true)))
    .orderBy(schema.games.displayName);
}

/**
 * The leagues (canonical divisions) a school fields per season, from its rosters, in display
 * order. Drives the allowance banner, so a season with no matches yet still shows each league.
 */
export async function getSchoolLeaguesBySeason(
  schoolId: string,
  seasonIds: string[]
): Promise<Map<string, CanonicalDivision[]>> {
  const bySeason = new Map<string, CanonicalDivision[]>();
  if (seasonIds.length === 0) return bySeason;
  const rows = await db
    .select({ seasonId: schema.rosters.seasonId, division: schema.rosters.division })
    .from(schema.rosters)
    .where(and(eq(schema.rosters.schoolId, schoolId), inArray(schema.rosters.seasonId, seasonIds)));
  for (const row of rows) {
    const list = bySeason.get(row.seasonId) ?? [];
    const league = canonicalDivision(row.division);
    if (!list.includes(league)) list.push(league);
    bySeason.set(row.seasonId, list);
  }
  for (const list of bySeason.values()) list.sort((a, b) => DIVISIONS.indexOf(a) - DIVISIONS.indexOf(b));
  return bySeason;
}
