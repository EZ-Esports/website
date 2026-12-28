import 'server-only';
import { and, asc, eq, isNull, or } from 'drizzle-orm';
import { db } from './index';
import * as schema from './schema';
import { dbGameSlug } from '../constants';
import { toFixture, type HubFixture, type HubMatch, type HubSchool, type SeasonHubData } from '../season-hub';
import { getActiveSeasonForGame } from './league';
import { HUB_DIVISIONS, type HubDivision } from './match-page';
import { buildHubMatchQuery, withForm } from './matches';
import { getGameSeasonSummary, readSeasonStandingsMeta } from './standings';

/** Far above any real season (about 30 to 60 matches per division); it only bounds a runaway read. */
const SEASON_MATCH_CAP = 500;

/** The schools entered in a season, alphabetically. Membership is public even before publication. */
export function buildSeasonSchoolsQuery(seasonId: string) {
  return db
    .select({
      name: schema.schools.name,
      slug: schema.schools.slug,
      logoUrl: schema.schools.logoUrl,
    })
    .from(schema.seasonSchools)
    .innerJoin(schema.schools, eq(schema.seasonSchools.schoolId, schema.schools.id))
    .where(and(eq(schema.seasonSchools.seasonId, seasonId), isNull(schema.schools.deletedAt)))
    .orderBy(asc(schema.schools.name));
}

type MatchRow = Awaited<ReturnType<typeof buildHubMatchQuery>>[number];

const toHubMatch = (row: MatchRow): HubMatch => ({
  id: row.id,
  scheduledAt: row.scheduledAt,
  status: row.status,
  homeSquad: row.homeSquad,
  awaySquad: row.awaySquad,
  homeScore: row.homeScore,
  awayScore: row.awayScore,
  home: { name: row.homeTeam, slug: row.homeSlug, logoUrl: row.homeLogoUrl },
  away: { name: row.awayTeam, slug: row.awaySlug, logoUrl: row.awayLogoUrl },
});

const seasonMatches = (seasonId: string, division: HubDivision) =>
  buildHubMatchQuery({ seasonId, division, conditions: [], direction: 'asc', limit: SEASON_MATCH_CAP });

/**
 * Every match of a season, by division, oldest first, for the schedule page. An unpublished (or
 * unknown) season has none: its matches are never queried.
 */
export async function getSeasonFixtures(seasonId: string): Promise<Record<HubDivision, HubFixture[]>> {
  const { outcomesPublic, standingsFormat } = await readSeasonStandingsMeta(seasonId);
  if (!outcomesPublic) return { Varsity: [], JV: [] };
  const [Varsity, JV] = await Promise.all(
    HUB_DIVISIONS.map(async (division) =>
      (await seasonMatches(seasonId, division)).map((row) => toFixture(toHubMatch(row), standingsFormat))
    )
  );
  return { Varsity, JV };
}

/**
 * Everything the broadcast-style hub shows for a game's active season: every match of one division
 * with both schools' crests, the top of the table, and the schools entered.
 *
 * The matches of an unpublished season are never queried, so they cannot reach the page, and the
 * summary comes back already redacted (no ranks or records, alphabetical).
 */
export async function getSeasonHubData(
  gameSlug: string,
  division: HubDivision
): Promise<SeasonHubData> {
  const now = new Date();
  const empty: SeasonHubData = {
    now,
    division,
    seasonName: null,
    outcomesPublic: false,
    standingsFormat: 'divided',
    standingsReconstructed: false,
    ranked: false,
    matches: [],
    teams: [],
    schools: [],
  };

  const [game] = await db
    .select({ id: schema.games.id })
    .from(schema.games)
    .where(or(eq(schema.games.slug, gameSlug), eq(schema.games.slug, dbGameSlug(gameSlug))))
    .limit(1);
  const season = game ? await getActiveSeasonForGame(game.id) : null;
  if (!season) return empty;

  const summary = await getGameSeasonSummary(season.id);
  const [topTeams, schools, rows] = await Promise.all([
    withForm(season.id, division, summary),
    buildSeasonSchoolsQuery(season.id),
    summary.outcomesPublic ? seasonMatches(season.id, division) : [],
  ]);

  // Before the first result every record is 0-0 and "first" only means first alphabetically, so the
  // page gets the whole division unranked instead of a top five.
  const allTeams = summary.teamsByDivision[division];
  const ranked = summary.outcomesPublic && allTeams.some((team) => (team.wins ?? 0) + (team.losses ?? 0) > 0);
  const teams = ranked
    ? topTeams
    : allTeams
        .map((team) => ({ ...team, rank: null, wins: null, losses: null, winPct: null, form: [] }))
        .sort((a, b) => a.teamLabel.localeCompare(b.teamLabel));

  const logoBySlug = new Map(schools.map((school: HubSchool) => [school.slug, school.logoUrl]));
  return {
    ...empty,
    seasonName: season.name,
    outcomesPublic: summary.outcomesPublic,
    standingsFormat: summary.standingsFormat,
    standingsReconstructed: summary.standingsReconstructed,
    matches: rows.map(toHubMatch),
    ranked,
    teams: teams.map((team) => ({ ...team, logoUrl: logoBySlug.get(team.schoolSlug) ?? null })),
    schools,
  };
}
