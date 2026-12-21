import 'server-only';
import { getSeasonsWithGames } from '@/app/lib/db/queries';
import { seasonStartYear } from '@/app/lib/school-roster-view';
import { GAME_SLUGS } from '@/app/lib/constants';
import { rethrowUnlessBuild } from '@/app/lib/build-phase';

export interface ImpactStat {
  value: number;
  suffix?: string;
  label: string;
  detail: string;
}

/**
 * Schools and students are the figures the About page publishes ("40+
 * Schools", "1K+ Players"), so the two pages never disagree. The owner chose
 * these over live counts. School years have no published figure, so if the
 * seasons query fails that stat is left out rather than guessed.
 */
const PUBLISHED_SCHOOLS = { value: 40, suffix: '+' } as const;
const PUBLISHED_STUDENTS = { value: 1000, suffix: '+' } as const;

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

/** League reach for the Sponsors impact band: About's published figures plus completed school years from the cached seasons query. */
export async function getImpactStats(now: Date = new Date()): Promise<ImpactStat[]> {
  let h: ReturnType<typeof summarizeSeasons> | null = null;
  try {
    h = summarizeSeasons(await getSeasonsWithGames(), now);
  } catch (error) {
    rethrowUnlessBuild(error);
    console.error('Failed to load seasons for the Sponsors page', error);
  }

  const stats: ImpactStat[] = [
    {
      ...PUBLISHED_SCHOOLS,
      label: 'Schools',
      detail: 'Public, private and charter, across all five boroughs',
    },
    {
      ...PUBLISHED_STUDENTS,
      label: 'Students',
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
