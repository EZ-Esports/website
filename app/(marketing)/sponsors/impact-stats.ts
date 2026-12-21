import 'server-only';
import {
  getCachedLifetimeSchoolCount,
  getCachedStudentPlayerCount,
  getSeasonsWithGames,
} from '@/app/lib/db/queries';
import { seasonStartYear } from '@/app/lib/school-roster-view';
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
 * already stand behind. Game titles come from the site's own list
 * (`GAME_SLUGS`). School years have no published figure, so on failure
 * that stat is left out rather than guessed.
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
 * First calendar year of the school year in progress on `now`. School years
 * roll over on 1 July, so December 2026 is in 2026-27.
 */
export function currentSchoolYearStart(now: Date): number {
  return now.getMonth() >= 6 ? now.getFullYear() : now.getFullYear() - 1;
}

/**
 * League history from the seasons list. Seasons are stored one row per game
 * per school year, named for the year (`2025-26`), so years are distinct
 * names, not rows. A year counts as completed once the school year after it
 * has begun (by date, not by `is_active`, which only marks the season the
 * public site shows per game).
 */
export function summarizeSeasons(
  seasons: { name: string; gameId: string }[],
  now: Date,
): { completedYears: number; firstYear: string | null } {
  const current = currentSchoolYearStart(now);
  const completed = [...new Set(seasons.map((s) => s.name.trim()))]
    .filter((name) => {
      const start = seasonStartYear(name);
      return start !== null && start < current;
    })
    .sort();
  return {
    completedYears: completed.length,
    firstYear: completed[0] ?? null,
  };
}

/** League reach for the Sponsors impact band, lifetime figures from the same cached queries the rest of the site uses. */
export async function getImpactStats(now: Date = new Date()): Promise<ImpactStat[]> {
  let history: ReturnType<typeof summarizeSeasons> | null = null;
  const [schools, players] = await Promise.all([
    countOrNull(getCachedLifetimeSchoolCount, 'schools'),
    countOrNull(getCachedStudentPlayerCount, 'players'),
    (async () => {
      try {
        history = summarizeSeasons(await getSeasonsWithGames(), now);
      } catch (error) {
        console.error('Failed to load seasons for the Sponsors page', error);
      }
    })(),
  ]);
  const h = history as ReturnType<typeof summarizeSeasons> | null;

  const stats: ImpactStat[] = [
    {
      ...(schools ? { value: schools } : PUBLISHED_SCHOOLS),
      label: 'Schools',
      detail: 'Public, private and charter, across all five boroughs',
    },
    {
      ...(players ? { value: players } : PUBLISHED_PLAYERS),
      label: 'Student players',
      detail: 'On a school roster since the league began',
    },
  ];
  // The titles the league offers, as the homepage game showcase lists them.
  stats.push({ value: GAME_SLUGS.length, label: 'Game titles offered', detail: 'From Valorant to League of Legends' });
  if (h && h.completedYears > 0) {
    stats.push({
      value: h.completedYears,
      label: 'School years',
      detail: h.firstYear ? `Of league play completed, since ${h.firstYear}` : 'Of league play completed',
    });
  }
  return stats;
}
