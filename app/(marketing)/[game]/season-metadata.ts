import type { Metadata } from 'next';
import { GAMES, GAME_SLUGS } from '@/app/lib/constants';
import type { GameSlug } from '@/app/types';
import { decodeSegment, seasonPath, type SeasonView } from '@/app/lib/season-routes';

/** Title, description and canonical address of one season view of a game. */
export function seasonMetadata(
  game: string,
  view: SeasonView,
  seasonParam: string | undefined,
  describe: (displayName: string, season: string | null) => { title: string; description: string }
): Metadata {
  if (!GAME_SLUGS.includes(game as GameSlug)) return {};
  const season = seasonParam === undefined ? null : decodeSegment(seasonParam);
  return {
    ...describe(GAMES[game as GameSlug].displayName, season),
    alternates: { canonical: seasonPath(game, view, season) },
  };
}
