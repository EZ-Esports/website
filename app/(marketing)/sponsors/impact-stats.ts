import 'server-only';
import { getCachedPlayers, getCachedSchools, getSeasonsWithGames } from '@/app/lib/db/queries';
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
 * already stand behind. Seasons have no published figure, so that stat is
 * left out rather than guessed.
 */
const PUBLISHED_SCHOOLS = { value: 40, suffix: '+' } as const;
const PUBLISHED_PLAYERS = { value: 1, suffix: 'K+' } as const;

async function countOrNull(load: () => Promise<unknown[]>, what: string): Promise<number | null> {
  try {
    const rows = await load();
    return rows.length > 0 ? rows.length : null;
  } catch (error) {
    console.error(`Failed to load ${what} for the Sponsors page`, error);
    return null;
  }
}

/** League reach for the Sponsors impact band, counted from the same cached queries the rest of the site uses. */
export async function getImpactStats(): Promise<ImpactStat[]> {
  const [schools, players, seasons] = await Promise.all([
    countOrNull(getCachedSchools, 'schools'),
    countOrNull(getCachedPlayers, 'players'),
    countOrNull(getSeasonsWithGames, 'seasons'),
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
      detail: 'Rostered since the first season',
    },
    {
      value: GAME_SLUGS.length,
      label: 'Game titles',
      detail: 'From Valorant to League of Legends',
    },
  ];

  if (seasons) {
    stats.push({ value: seasons, label: 'Seasons played', detail: 'Since the league began in 2021' });
  }

  return stats;
}
