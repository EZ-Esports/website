import 'server-only';
import { unstable_cache } from 'next/cache';
import { db } from './index';
import * as schema from './schema';
import { bothMembers, inScope, snapshotMember } from './season-membership';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias, unionAll } from 'drizzle-orm/pg-core';
import {
  COMBINED_DIVISION,
  cursorFor,
  matchOrderKey,
  FINISHED_MATCH_STATUSES,
  canonicalDivision,
  clampPageLimit,
  normalizeSort,
  type CanonicalDivision,
  type HubDivision,
  type MatchesPage,
  type MatchTab,
  type MatchTabCounts,
  type MatchesPageParams,
  type StandingsFormat,
} from './match-page';
import { FORM_LENGTH, buildFormGuide, type FormOutcome } from '@/app/lib/game-hub-form';
import { getActiveSeasonForGame } from './league';
import {
  canonicalDivisionSql,
  getGameSeasonSummary,
  getOutcomesPublicSeasonIds,
  hubDivisionSql,
} from './standings';
import type { SchoolMatchRow } from '../school-matches';
import { canonicalGameSlug, dbGameSlug } from '../constants';

/** Default page size for public-facing paginated lists. */
export const DEFAULT_PAGE_SIZE = 20;

export const getCachedMatches = unstable_cache(
  async (limit = DEFAULT_PAGE_SIZE, offset = 0) => {
    return db
      .select()
      .from(schema.matches)
      .orderBy(desc(schema.matches.scheduledAt))
      .limit(limit)
      .offset(offset);
  },
  ['matches-list'],
  { tags: ['matches'] }
);

/** Uncached: returns all matches for staff views. */
export const getStaffMatches = () =>
  db.select().from(schema.matches).orderBy(desc(schema.matches.scheduledAt));

const homeRoster = alias(schema.rosters, 'home_roster');
const awayRoster = alias(schema.rosters, 'away_roster');
const homeTeam = alias(schema.seasonSchools, 'home_team');
const awayTeam = alias(schema.seasonSchools, 'away_team');
const homeSchool = alias(schema.schools, 'home_school');
const awaySchool = alias(schema.schools, 'away_school');

/** The SQL mirror of `matchTabOf` (match-page.ts); keep the two in step. */
export function matchTabCondition(tab: MatchTab, now: Date): SQL | undefined {
  switch (tab) {
    case 'needs-results':
      return and(eq(schema.matches.status, 'scheduled'), lt(schema.matches.scheduledAt, now));
    case 'upcoming':
      return or(
        eq(schema.matches.status, 'live'),
        and(eq(schema.matches.status, 'scheduled'), gte(schema.matches.scheduledAt, now))
      );
    case 'completed':
      return inArray(schema.matches.status, [...FINISHED_MATCH_STATUSES]);
    default:
      return undefined;
  }
}

/** Eastern calendar day of the kickoff as YYYY-MM-DD; `scheduled_at` stores a UTC instant. */
const matchDayEtSql = () =>
  sql`to_char((${schema.matches.scheduledAt} at time zone 'UTC') at time zone 'America/New_York', 'YYYY-MM-DD')`;

/** Varsity 0, JV 1, All 2 (see DIVISION_RANK). */
const divisionRankSql = () =>
  sql`(case ${canonicalDivisionSql(homeRoster.division)} when 'Varsity' then 0 when 'JV' then 1 else 2 end)`;

/**
 * The staff/public list order: date, then one block per division, then time, home school, id.
 * Used with one direction for every key so a reversed list is the exact mirror image.
 */
function matchListOrder(direction: typeof asc | typeof desc) {
  return [
    direction(matchDayEtSql()),
    direction(divisionRankSql()),
    direction(schema.matches.scheduledAt),
    direction(homeSchool.name),
    direction(schema.matches.id),
  ];
}

/** Every facet except the tab, sort and cursor: shared by the page query and the tab counts. */
function facetConditions(params: MatchesPageParams, publicOnly = false): SQL[] {
  const conditions: SQL[] = [];
  // Public reads see only published seasons' matches; an unpublished season's schedule is as
  // hidden as its scores. `seasons` is joined by every query that passes this flag.
  if (publicOnly) {
    conditions.push(isNotNull(schema.seasons.outcomesFinalizedAt));
    // Both schools must be members of the season (spec-060); a removed school's fixtures stay in the database for staff.
    conditions.push(bothMembers(homeTeam, awayTeam));
  }
  if (params.seasonId) conditions.push(eq(schema.matches.seasonId, params.seasonId));
  if (params.gameId) conditions.push(eq(schema.seasons.gameId, params.gameId));
  if (params.division && params.division !== COMBINED_DIVISION) {
    const targetDiv = canonicalDivision(params.division);
    conditions.push(
      or(
        eq(canonicalDivisionSql(homeRoster.division), targetDiv),
        eq(canonicalDivisionSql(awayRoster.division), targetDiv)
      )!
    );
  }
  if (params.status) conditions.push(eq(schema.matches.status, params.status));
  if (params.from) conditions.push(gte(schema.matches.scheduledAt, params.from));
  if (params.to) conditions.push(lte(schema.matches.scheduledAt, params.to));
  if (params.search) {
    const pattern = `%${params.search.replace(/[%_\\]/g, '\\$&')}%`;
    conditions.push(or(ilike(homeSchool.name, pattern), ilike(awaySchool.name, pattern))!);
  }
  return conditions;
}

/**
 * Keyset-paginated match list with division + school names joined in.
 * Sorted by (Eastern day, division rank, scheduledAt, home school name, id); `cursor` is the sort key of the last row of
 * the previous page. Fetches one extra row to detect whether more remain.
 * Uncached: filter permutations are unbounded and admin edits must be fresh.
 */
export function buildMatchesPageQuery(params: MatchesPageParams, publicOnly = false) {
  const sort = normalizeSort(params.sort);
  const limit = clampPageLimit(params.limit, DEFAULT_PAGE_SIZE);

  const conditions: SQL[] = facetConditions(params, publicOnly);
  if (params.tab) {
    const tabCondition = matchTabCondition(params.tab, params.now ?? new Date());
    if (tabCondition) conditions.push(tabCondition);
  }
  if (params.cursor) {
    // Lexicographic keyset over the same five keys as the ORDER BY below, all in one direction.
    const cmp = sort === 'desc' ? lt : gt;
    const [day, rank, at, home, id] = matchOrderKey({
      scheduledAt: params.cursor.scheduledAt,
      division: params.cursor.division,
      home: params.cursor.home,
      id: params.cursor.id,
    });
    const keys = [
      { col: matchDayEtSql(), value: day as unknown },
      { col: divisionRankSql(), value: rank as unknown },
      { col: sql`${schema.matches.scheduledAt}`, value: at as unknown },
      { col: sql`${homeSchool.name}`, value: home as unknown },
      { col: sql`${schema.matches.id}`, value: id as unknown },
    ];
    const branches = keys.map((k, i) =>
      and(...keys.slice(0, i).map((e) => eq(e.col, e.value)), cmp(k.col, k.value))!
    );
    conditions.push(or(...branches)!);
  }

  const direction = sort === 'desc' ? desc : asc;
  return db
    .select({
      id: schema.matches.id,
      seasonId: schema.matches.seasonId,
      scheduledAt: schema.matches.scheduledAt,
      status: schema.matches.status,
      homeScore: schema.matches.homeScore,
      awayScore: schema.matches.awayScore,
      division: canonicalDivisionSql(homeRoster.division),
      homeTeam: homeSchool.name,
      awayTeam: awaySchool.name,
    })
    .from(schema.matches)
    .innerJoin(schema.seasons, eq(schema.matches.seasonId, schema.seasons.id))
    .innerJoin(homeRoster, eq(schema.matches.homeRosterId, homeRoster.id))
    .leftJoin(homeTeam, inScope(homeRoster, homeTeam))
    .innerJoin(homeSchool, eq(homeRoster.schoolId, homeSchool.id))
    .innerJoin(awayRoster, eq(schema.matches.awayRosterId, awayRoster.id))
    .leftJoin(awayTeam, inScope(awayRoster, awayTeam))
    .innerJoin(awaySchool, eq(awayRoster.schoolId, awaySchool.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(...matchListOrder(direction))
    .limit(limit + 1);
}

export async function getMatchesPage(
  params: MatchesPageParams,
  publicOnly = false
): Promise<MatchesPage> {
  const limit = clampPageLimit(params.limit, DEFAULT_PAGE_SIZE);
  const rows = await buildMatchesPageQuery({ ...params, limit }, publicOnly);

  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? cursorFor(last)
        : null,
  };
}

/**
 * Per-tab totals for the staff Matches page, over the same facets (game, season,
 * division, search) as the list and one consistent `now`, so a tab's badge equals
 * the number of rows paging through that tab will deliver. Staff only: raw
 * (unredacted) statuses, like `getMatchesPage`.
 */
export async function getMatchTabCounts(
  params: Omit<MatchesPageParams, 'tab' | 'cursor' | 'sort' | 'limit'>
): Promise<MatchTabCounts> {
  const now = params.now ?? new Date();
  const conditions = facetConditions(params);
  const tally = (tab: Exclude<MatchTab, 'all'>) =>
    sql<number>`count(*) filter (where ${matchTabCondition(tab, now)})`.mapWith(Number);
  const [row] = await db
    .select({
      all: sql<number>`count(*)`.mapWith(Number),
      needsResults: tally('needs-results'),
      upcoming: tally('upcoming'),
      completed: tally('completed'),
    })
    .from(schema.matches)
    .innerJoin(schema.seasons, eq(schema.matches.seasonId, schema.seasons.id))
    .innerJoin(homeRoster, eq(schema.matches.homeRosterId, homeRoster.id))
    .leftJoin(homeTeam, inScope(homeRoster, homeTeam))
    .innerJoin(homeSchool, eq(homeRoster.schoolId, homeSchool.id))
    .innerJoin(awayRoster, eq(schema.matches.awayRosterId, awayRoster.id))
    .leftJoin(awayTeam, inScope(awayRoster, awayTeam))
    .innerJoin(awaySchool, eq(awayRoster.schoolId, awaySchool.id))
    .where(conditions.length ? and(...conditions) : undefined);
  return {
    'needs-results': row?.needsResults ?? 0,
    upcoming: row?.upcoming ?? 0,
    completed: row?.completed ?? 0,
    all: row?.all ?? 0,
  };
}

/**
 * Public schedule page: same rows, but only for seasons staff have published.
 * Matches of an unpublished season (scheduled or played) are filtered in SQL so
 * keyset paging stays exact. Public code must use this (and
 * `getPublicSeasonMatches`), not the raw `getMatchesPage`, which is for staff views.
 */
export async function getPublicMatchesPage(params: MatchesPageParams): Promise<MatchesPage> {
  return getMatchesPage(params, true);
}

export function buildSeasonMatchesQuery(seasonId: string, division?: string, publicOnly = false) {
  const conditions: SQL[] = [eq(schema.matches.seasonId, seasonId)];
  if (publicOnly) conditions.push(bothMembers(homeTeam, awayTeam));
  if (division && division !== COMBINED_DIVISION) {
    const targetDiv = canonicalDivision(division);
    conditions.push(
      or(
        eq(canonicalDivisionSql(homeRoster.division), targetDiv),
        eq(canonicalDivisionSql(awayRoster.division), targetDiv)
      )!
    );
  }
  return db
    .select({
      id: schema.matches.id,
      seasonId: schema.matches.seasonId,
      scheduledAt: schema.matches.scheduledAt,
      status: schema.matches.status,
      homeScore: schema.matches.homeScore,
      awayScore: schema.matches.awayScore,
      division: canonicalDivisionSql(homeRoster.division),
      homeTeam: homeSchool.name,
      awayTeam: awaySchool.name,
    })
    .from(schema.matches)
    .innerJoin(homeRoster, eq(schema.matches.homeRosterId, homeRoster.id))
    .leftJoin(homeTeam, inScope(homeRoster, homeTeam))
    .innerJoin(homeSchool, eq(homeRoster.schoolId, homeSchool.id))
    .innerJoin(awayRoster, eq(schema.matches.awayRosterId, awayRoster.id))
    .leftJoin(awayTeam, inScope(awayRoster, awayTeam))
    .innerJoin(awaySchool, eq(awayRoster.schoolId, awaySchool.id))
    .where(and(...conditions))
    .orderBy(...matchListOrder(asc));
}

/**
 * All matches of a season (optionally one division) with names joined in,
 * oldest first. Used by the calendar view, which needs the whole season.
 */
export async function getSeasonMatches(seasonId: string, division?: string, publicOnly = false) {
  return buildSeasonMatchesQuery(seasonId, division, publicOnly);
}

/** Public counterpart of `getSeasonMatches`: an unpublished (or unknown) season yields no matches. */
export async function getPublicSeasonMatches(seasonId: string, division?: string) {
  const publicIds = await getOutcomesPublicSeasonIds();
  if (!publicIds.has(seasonId)) return [];
  return getSeasonMatches(seasonId, division, true);
}

/**
 * Every match a school plays in (either side), oldest first, with raw outcomes. `seasonIds`
 * restricts to those seasons (a manager's resolved seasons); omit it for a staff admin. Callers
 * that are not staff must redact unpublished outcomes themselves (`redactHiddenMatches`).
 */
export async function getSchoolMatchRows(params: {
  schoolId: string;
  seasonIds?: string[];
  gameId?: string;
}): Promise<SchoolMatchRow[]> {
  const conditions: SQL[] = [
    or(eq(homeRoster.schoolId, params.schoolId), eq(awayRoster.schoolId, params.schoolId))!,
    // A removed school's fixtures are hidden everywhere else, so the opponent's manager must not
    // keep seeing a match against it.
    isNull(homeSchool.deletedAt),
    isNull(awaySchool.deletedAt),
    bothMembers(homeTeam, awayTeam),
  ];
  if (params.seasonIds) conditions.push(inArray(schema.matches.seasonId, params.seasonIds));
  if (params.gameId) conditions.push(eq(schema.seasons.gameId, params.gameId));

  return db
    .select({
      id: schema.matches.id,
      seasonId: schema.matches.seasonId,
      seasonName: schema.seasons.name,
      gameId: schema.games.id,
      gameName: schema.games.displayName,
      gameSlug: schema.games.slug,
      scheduledAt: schema.matches.scheduledAt,
      status: schema.matches.status,
      homeScore: schema.matches.homeScore,
      awayScore: schema.matches.awayScore,
      division: canonicalDivisionSql(homeRoster.division),
      ownDivision: canonicalDivisionSql(
        sql`case when ${homeRoster.schoolId} = ${params.schoolId} then ${homeRoster.division} else ${awayRoster.division} end`
      ),
      homeSchoolId: homeSchool.id,
      homeSchoolName: homeSchool.name,
      awaySchoolId: awaySchool.id,
      awaySchoolName: awaySchool.name,
    })
    .from(schema.matches)
    .innerJoin(schema.seasons, eq(schema.matches.seasonId, schema.seasons.id))
    .innerJoin(schema.games, eq(schema.seasons.gameId, schema.games.id))
    .innerJoin(homeRoster, eq(schema.matches.homeRosterId, homeRoster.id))
    .leftJoin(homeTeam, inScope(homeRoster, homeTeam))
    .innerJoin(homeSchool, eq(homeRoster.schoolId, homeSchool.id))
    .innerJoin(awayRoster, eq(schema.matches.awayRosterId, awayRoster.id))
    .leftJoin(awayTeam, inScope(awayRoster, awayTeam))
    .innerJoin(awaySchool, eq(awayRoster.schoolId, awaySchool.id))
    .where(and(...conditions))
    .orderBy(...matchListOrder(asc));
}

/** Count of all scheduled matches (for dashboard). */
export const countScheduledMatches = async (): Promise<number> => {
  const [row] = await db
    .select({ value: count() })
    .from(schema.matches)
    .where(eq(schema.matches.status, 'scheduled'));
  return row?.value ?? 0;
};

/**
 * Count of past scheduled matches still missing a final score (dashboard alert).
 */
export const countPendingResults = async (): Promise<number> => {
  const [row] = await db
    .select({ value: count() })
    .from(schema.matches)
    .where(
      and(
        eq(schema.matches.status, 'scheduled'),
        lt(schema.matches.scheduledAt, new Date()),
        or(isNull(schema.matches.homeScore), isNull(schema.matches.awayScore))
      )
    );
  return row?.value ?? 0;
};

/** Latest matches with recorded results across all games (homepage pulse). */
export const getCachedRecentResults = unstable_cache(
  async () => {
    const leagueRows = await db
      .select({
        id: schema.matches.id,
        scheduledAt: schema.matches.scheduledAt,
        status: schema.matches.status,
        homeScore: schema.matches.homeScore,
        awayScore: schema.matches.awayScore,
        division: homeRoster.division,
        homeTeam: homeSchool.name,
        awayTeam: awaySchool.name,
        gameSlug: schema.games.slug,
        gameShortName: schema.games.shortName,
        seasonName: schema.seasons.name,
        seasonKey: schema.seasons.name,
        isCurrentSeason: schema.seasons.isActive,
      })
      .from(schema.matches)
      .innerJoin(schema.seasons, eq(schema.matches.seasonId, schema.seasons.id))
      .innerJoin(schema.games, eq(schema.seasons.gameId, schema.games.id))
      .innerJoin(homeRoster, eq(schema.matches.homeRosterId, homeRoster.id))
      .leftJoin(homeTeam, inScope(homeRoster, homeTeam))
      .innerJoin(homeSchool, eq(homeRoster.schoolId, homeSchool.id))
      .innerJoin(awayRoster, eq(schema.matches.awayRosterId, awayRoster.id))
      .leftJoin(awayTeam, inScope(awayRoster, awayTeam))
      .innerJoin(awaySchool, eq(awayRoster.schoolId, awaySchool.id))
      .where(
        and(
          // Seasons whose outcomes staff have not published contribute nothing.
          isNotNull(schema.seasons.outcomesFinalizedAt),
          inArray(schema.matches.status, ['completed', 'forfeit']),
          isNotNull(schema.matches.homeScore),
          isNotNull(schema.matches.awayScore),
          eq(homeSchool.isActive, true),
          eq(awaySchool.isActive, true),
          isNull(homeSchool.deletedAt),
          isNull(awaySchool.deletedAt),
          bothMembers(homeTeam, awayTeam)
        )
      )
      .orderBy(desc(schema.matches.scheduledAt), desc(schema.matches.id))
      .limit(3);

    const tournamentRows = await db
      .select({
        id: schema.tournamentMatches.id,
        scheduledAt: schema.tournamentMatches.scheduledAt,
        status: schema.tournamentMatches.status,
        homeScore: schema.tournamentMatches.homeScore,
        awayScore: schema.tournamentMatches.awayScore,
        division: sql<string>`'All'`,
        homeTeam: sql<string>`COALESCE(${homeSchool.name}, ${schema.tournamentMatches.homePlayerTitle})`,
        awayTeam: sql<string>`COALESCE(${awaySchool.name}, ${schema.tournamentMatches.awayPlayerTitle})`,
        gameSlug: schema.games.slug,
        gameShortName: schema.games.shortName,
        seasonName: schema.tournaments.name,
        seasonKey: schema.tournaments.slug,
        isCurrentSeason: sql<boolean>`coalesce(${schema.seasons.isActive}, false)`,
      })
      .from(schema.tournamentMatches)
      .innerJoin(schema.tournaments, eq(schema.tournamentMatches.tournamentId, schema.tournaments.id))
      .innerJoin(schema.games, eq(schema.tournaments.gameId, schema.games.id))
      .leftJoin(schema.seasons, eq(schema.tournaments.seasonId, schema.seasons.id))
      .leftJoin(homeSchool, eq(schema.tournamentMatches.homeSchoolId, homeSchool.id))
      .leftJoin(awaySchool, eq(schema.tournamentMatches.awaySchoolId, awaySchool.id))
      .where(
        and(
          inArray(schema.tournamentMatches.status, ['completed', 'forfeit']),
          isNotNull(schema.tournamentMatches.homeScore),
          isNotNull(schema.tournamentMatches.awayScore)
        )
      )
      .orderBy(desc(schema.tournamentMatches.scheduledAt), desc(schema.tournamentMatches.id))
      .limit(3);

    const combined = [...leagueRows, ...tournamentRows]
      .sort((a, b) => b.scheduledAt.getTime() - a.scheduledAt.getTime())
      .slice(0, 3);

    return combined.map((r) => ({
      ...r,
      gameSlug: canonicalGameSlug(r.gameSlug),
      scheduledAt: r.scheduledAt.toISOString(),
    }));
  },
  ['recent-results-v2'],
  { tags: ['matches', 'tournament_matches', 'schools', 'rosters', 'teams', 'games', 'seasons', 'tournaments'] }
);

interface ArchiveChampionRow {
  seasonId: string;
  division: string;
  schoolName: string;
  playerName: string | null;
  schoolSlug?: string;
  schoolLogoUrl?: string | null;
}

interface ArchiveChampion {
  champion: string;
  championSchool: string;
  championSlug?: string;
  championLogoUrl?: string | null;
}

export function pickChampionsBySeason(champions: ArchiveChampionRow[]): Map<string, ArchiveChampion> {
  const bySeason = new Map<string, ArchiveChampion>();
  for (const division of ['Varsity', 'All', 'JV']) {
    for (const champ of champions) {
      if (champ.division === division && !bySeason.has(champ.seasonId)) {
        bySeason.set(champ.seasonId, {
          champion: champ.playerName ?? champ.schoolName,
          championSchool: champ.schoolName,
          championSlug: champ.schoolSlug,
          championLogoUrl: champ.schoolLogoUrl,
        });
      }
    }
  }
  return bySeason;
}

/** Match count and champion for each of a game's seasons. */
export async function getArchiveSeasons<T extends { id: string; outcomesPublic: boolean }>(seasons: T[]) {
  if (seasons.length === 0) return [];
  const seasonIds = seasons.map((s) => s.id);
  const [counts, champions] = await Promise.all([
    db
      .select({ seasonId: schema.matches.seasonId, matchCount: count() })
      .from(schema.matches)
      .innerJoin(homeRoster, eq(schema.matches.homeRosterId, homeRoster.id))
      .innerJoin(awayRoster, eq(schema.matches.awayRosterId, awayRoster.id))
      .leftJoin(homeTeam, inScope(homeRoster, homeTeam))
      .leftJoin(awayTeam, inScope(awayRoster, awayTeam))
      // Only fixtures between two members of the season are public, so only they are counted.
      .where(and(bothMembers(homeTeam, awayTeam), inArray(schema.matches.seasonId, seasonIds)))
      .groupBy(schema.matches.seasonId),
    db
      .select({
        seasonId: schema.seasonStandings.seasonId,
        division: schema.seasonStandings.division,
        schoolName: schema.schools.name,
        schoolSlug: schema.schools.slug,
        schoolLogoUrl: schema.schools.logoUrl,
        playerName: schema.seasonStandings.playerName,
      })
      .from(schema.seasonStandings)
      .innerJoin(schema.schools, eq(schema.seasonStandings.schoolId, schema.schools.id))
      .innerJoin(schema.seasonSchools, snapshotMember(schema.seasonStandings))
      .where(and(eq(schema.seasonStandings.rank, 1), inArray(schema.seasonStandings.seasonId, seasonIds))),
  ]);

  const countBySeason = new Map(counts.map((c) => [c.seasonId, c.matchCount]));
  const championBySeason = pickChampionsBySeason(champions);

  return seasons.map((s) => {
    // No champion until staff publish the season's outcomes.
    const c = s.outcomesPublic ? championBySeason.get(s.id) : undefined;
    return {
      ...s,
      // An unpublished season's match count would reveal its schedule size.
      matchCount: s.outcomesPublic ? (countBySeason.get(s.id) ?? 0) : 0,
      champion: c?.champion ?? null,
      championSchool: c?.championSchool ?? null,
      championSlug: c?.championSlug ?? null,
      championLogoUrl: c?.championLogoUrl ?? null,
    };
  });
}

const RECENT_RESULTS_LIMIT = 3;

export function buildHubMatchQuery(opts: {
  seasonId: string;
  division: HubDivision;
  conditions: (SQL | undefined)[];
  direction: 'asc' | 'desc';
  limit: number;
}) {
  const dir = opts.direction === 'desc' ? desc : asc;
  return db
    .select({
      id: schema.matches.id,
      scheduledAt: schema.matches.scheduledAt,
      status: schema.matches.status,
      homeScore: schema.matches.homeScore,
      awayScore: schema.matches.awayScore,
      homeTeam: homeSchool.name,
      homeSlug: homeSchool.slug,
      homeLogoUrl: homeSchool.logoUrl,
      homeSquad: hubDivisionSql(homeRoster.division),
      awayTeam: awaySchool.name,
      awaySlug: awaySchool.slug,
      awayLogoUrl: awaySchool.logoUrl,
      awaySquad: hubDivisionSql(awayRoster.division),
    })
    .from(schema.matches)
    .innerJoin(homeRoster, eq(schema.matches.homeRosterId, homeRoster.id))
    .leftJoin(homeTeam, inScope(homeRoster, homeTeam))
    .innerJoin(homeSchool, eq(homeRoster.schoolId, homeSchool.id))
    .innerJoin(awayRoster, eq(schema.matches.awayRosterId, awayRoster.id))
    .leftJoin(awayTeam, inScope(awayRoster, awayTeam))
    .innerJoin(awaySchool, eq(awayRoster.schoolId, awaySchool.id))
    .where(
      and(
        eq(schema.matches.seasonId, opts.seasonId),
        or(
          eq(hubDivisionSql(homeRoster.division), opts.division),
          eq(hubDivisionSql(awayRoster.division), opts.division)
        ),
        isNull(homeSchool.deletedAt),
        isNull(awaySchool.deletedAt),
        bothMembers(homeTeam, awayTeam),
        ...opts.conditions
      )
    )
    .orderBy(dir(schema.matches.scheduledAt), dir(schema.matches.id))
    .limit(opts.limit);
}

export function buildFormGuideQuery(opts: {
  seasonId: string;
  division: HubDivision;
  schools: string[];
  perSchool: number;
}) {
  const side = (which: 'home' | 'away') => {
    const school = which === 'home' ? homeSchool : awaySchool;
    const roster = which === 'home' ? homeRoster : awayRoster;
    const scored = which === 'home' ? schema.matches.homeScore : schema.matches.awayScore;
    const conceded = which === 'home' ? schema.matches.awayScore : schema.matches.homeScore;
    return db
      .select({
        id: schema.matches.id,
        scheduledAt: schema.matches.scheduledAt,
        school: school.name,
        scored: sql<number>`${scored}`.as('scored'),
        conceded: sql<number>`${conceded}`.as('conceded'),
      })
      .from(schema.matches)
      .innerJoin(homeRoster, eq(schema.matches.homeRosterId, homeRoster.id))
      .leftJoin(homeTeam, inScope(homeRoster, homeTeam))
      .innerJoin(homeSchool, eq(homeRoster.schoolId, homeSchool.id))
      .innerJoin(awayRoster, eq(schema.matches.awayRosterId, awayRoster.id))
      .leftJoin(awayTeam, inScope(awayRoster, awayTeam))
      .innerJoin(awaySchool, eq(awayRoster.schoolId, awaySchool.id))
      .where(
        and(
          eq(schema.matches.seasonId, opts.seasonId),
          eq(canonicalDivisionSql(roster.division), opts.division),
          inArray(school.name, opts.schools),
          inArray(schema.matches.status, ['completed', 'forfeit']),
          isNotNull(schema.matches.homeScore),
          isNotNull(schema.matches.awayScore),
          isNull(homeSchool.deletedAt),
          isNull(awaySchool.deletedAt),
          bothMembers(homeTeam, awayTeam)
        )
      );
  };

  const sides = unionAll(side('home'), side('away')).as('form_sides');
  const ranked = db
    .select({
      id: sides.id,
      scheduledAt: sides.scheduledAt,
      school: sides.school,
      scored: sides.scored,
      conceded: sides.conceded,
      recency:
        sql<number>`row_number() over (partition by ${sides.school} order by ${sides.scheduledAt} desc, ${sides.id} desc)`.as(
          'recency'
        ),
    })
    .from(sides)
    .as('ranked_sides');

  return db
    .select({
      id: ranked.id,
      scheduledAt: ranked.scheduledAt,
      school: ranked.school,
      scored: ranked.scored,
      conceded: ranked.conceded,
    })
    .from(ranked)
    .where(lte(ranked.recency, opts.perSchool));
}

export interface GameHubData {
  nextMatch: { date: string; teams: string } | null;
  recentResults: {
    date: string;
    teams: string;
    outcome: FormOutcome;
    result: string;
    forfeit: boolean;
  }[];
  /** Stat fields are null (and the list alphabetical) while `outcomesPublic` is false. */
  topTeams: {
    rank: number | null;
    team: string;
    teamLabel: string;
    schoolSlug: string;
    division: CanonicalDivision;
    wins: number | null;
    losses: number | null;
    winPct: number | null;
    form: FormOutcome[];
  }[];
  /** False when the active season's outcomes are unpublished; results and form are then empty. */
  outcomesPublic: boolean;
  seasonName: string | null;
  standingsFormat: StandingsFormat;
  standingsReconstructed: boolean;
  division: HubDivision;
}

/**
 * A division's top teams with their recent form. Form is left empty when the season is hidden, when
 * the table is an official snapshot (its records may not come from the matches here), and when the
 * season is combined.
 */
export async function withForm(
  seasonId: string,
  division: HubDivision,
  summary: Awaited<ReturnType<typeof getGameSeasonSummary>>
): Promise<GameHubData['topTeams']> {
  const shownTeams = summary.topTeamsByDivision[division];
  const formRows =
    !summary.outcomesPublic ||
    summary.standingsSource[division] === 'snapshot' ||
    summary.standingsFormat === 'combined' ||
    shownTeams.length === 0
      ? []
      : await buildFormGuideQuery({
          seasonId,
          division,
          schools: shownTeams.map((entry) => entry.team),
          perSchool: FORM_LENGTH,
        });
  const formGuides = buildFormGuide(formRows, FORM_LENGTH);
  return shownTeams.map((entry) => ({ ...entry, form: formGuides.get(entry.team) ?? [] }));
}

export async function getGameHubData(
  gameSlug: string,
  division: HubDivision
): Promise<GameHubData> {
  let nextMatch: GameHubData['nextMatch'] = null;
  let recentResults: GameHubData['recentResults'] = [];
  let topTeams: GameHubData['topTeams'] = [];
  let seasonName: string | null = null;
  let standingsFormat: StandingsFormat = 'divided';
  let standingsReconstructed = false;
  let outcomesPublic = true;

  const gameRow = await db
    .select()
    .from(schema.games)
    .where(
      or(
        eq(schema.games.slug, gameSlug),
        eq(schema.games.slug, dbGameSlug(gameSlug))
      )
    )
    .limit(1);

  if (gameRow[0]) {
    const gameId = gameRow[0].id;

    const activeSeason = await getActiveSeasonForGame(gameId);

    if (activeSeason) {
      seasonName = activeSeason.name;

      const [scheduledRows, completedRows, summary] = await Promise.all([
        buildHubMatchQuery({
          seasonId: activeSeason.id,
          division,
          conditions: [
            eq(schema.matches.status, 'scheduled'),
            gte(schema.matches.scheduledAt, new Date()),
          ],
          direction: 'asc',
          limit: 1,
        }),
        buildHubMatchQuery({
          seasonId: activeSeason.id,
          division,
          conditions: [
            inArray(schema.matches.status, ['completed', 'forfeit']),
            isNotNull(schema.matches.homeScore),
            isNotNull(schema.matches.awayScore),
          ],
          direction: 'desc',
          limit: RECENT_RESULTS_LIMIT,
        }),
        getGameSeasonSummary(activeSeason.id),
      ]);

      standingsFormat = summary.standingsFormat;
      standingsReconstructed = summary.standingsReconstructed;
      outcomesPublic = summary.outcomesPublic;
      topTeams = await withForm(activeSeason.id, division, summary);

      // An unpublished season's next fixture is hidden along with the rest of its schedule.
      if (outcomesPublic && scheduledRows[0]) {
        nextMatch = {
          date: scheduledRows[0].scheduledAt.toLocaleDateString('en-US', {
            timeZone: 'America/New_York',
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            year: 'numeric',
          }),
          teams: `${scheduledRows[0].homeTeam} vs. ${scheduledRows[0].awayTeam}`,
        };
      }

      // `completedRows` is fetched in parallel with the summary, so it is
      // dropped (not never-fetched) when the summary reports hidden outcomes.
      recentResults = (outcomesPublic ? completedRows : []).map((r) => {
        const home = r.homeScore ?? 0;
        const away = r.awayScore ?? 0;
        const outcome: FormOutcome = home > away ? 'W' : home < away ? 'L' : 'D';
        return {
          date: r.scheduledAt.toLocaleDateString('en-US', {
            timeZone: 'America/New_York',
            month: 'long',
            day: 'numeric',
            year: 'numeric',
          }),
          teams: `${r.homeTeam} vs. ${r.awayTeam}`,
          outcome,
          result: `${outcome} ${home}-${away}`,
          forfeit: r.status === 'forfeit',
        };
      });
    }
  }

  return {
    nextMatch,
    recentResults,
    topTeams,
    seasonName,
    standingsFormat,
    standingsReconstructed,
    outcomesPublic,
    division,
  };
}
