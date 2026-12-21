import 'server-only';
import { getCachedSchools, getCachedStudentPlayerCount, getSeasonsWithGames } from '@/app/lib/db/queries';
import { GAME_SLUGS } from '@/app/lib/constants';

export interface ImpactStat {
  value: number;
  suffix?: string;
  label: string;
  detail: string;
}

/**
 * Fallbacks are the figures the About page already publishes ("40+ Schools",
 * "1K+ Players"), so a database outage never shows a number the site doesn't
 * already stand behind. School years have no published figure, so that stat
 * is left out rather than guessed.
 */
const PUBLISHED_SCHOOLS = { value: 40, suffix: '+' } as const;
const PUBLISHED_PLAYERS = { value: 1, suffix: 'K+' } as const;

/** Runs one count; a failure or a zero means "unknown", never a figure. */
async function countOrNull(load: () => Promise<number>, what: string): Promise<number | null> {
  try {
    const value = await load();
    return value > 0 ? value : null;
  } catch (error) {
    console.error(`Failed to load ${what} for the Sponsors page`, error);
    return null;
  }
}

/**
 * Seasons are stored one row per game per school year, all named for the
 * year (`2025-26`), so the number of years the league has run is the number
 * of distinct names, not the number of rows.
 */
export function summarizeSchoolYears(seasons: { name: string }[]): { count: number; first: string | null } {
  const years = [...new Set(seasons.map((s) => s.name.trim()).filter(Boolean))].sort();
  return { count: years.length, first: years[0] ?? null };
}

/** League reach for the Sponsors impact band, counted from the same cached queries the rest of the site uses. */
export async function getImpactStats(): Promise<ImpactStat[]> {
  let firstYear: string | null = null;
  const [schools, players, schoolYears] = await Promise.all([
    countOrNull(async () => (await getCachedSchools()).length, 'schools'),
    countOrNull(getCachedStudentPlayerCount, 'players'),
    countOrNull(async () => {
      const years = summarizeSchoolYears(await getSeasonsWithGames());
      firstYear = years.first;
      return years.count;
    }, 'seasons'),
  ]);

  const stats: ImpactStat[] = [
    {
      ...(schools ? { value: schools } : PUBLISHED_SCHOOLS),
      label: 'Member schools',
      detail: 'Public, private and charter, across all five boroughs',
    },
    {
      ...(players ? { value: players } : PUBLISHED_PLAYERS),
      label: 'Student players',
      detail: 'Who have competed on a school roster',
    },
    {
      value: GAME_SLUGS.length,
      label: 'Game titles offered',
      detail: 'From Valorant to League of Legends',
    },
  ];

  if (schoolYears) {
    stats.push({ value: schoolYears, label: 'School years', detail: firstYear ? `Of league play, since ${firstYear}` : 'Of league play' });
  }

  return stats;
}
