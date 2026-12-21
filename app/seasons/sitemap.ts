import type { MetadataRoute } from 'next';
import { CANONICAL_APP_URL, GAMES, GAME_SLUGS } from '@/app/lib/constants';
import { getGameSeasonList } from '@/app/lib/db/season-pages';
import { getGameTournaments } from '@/app/lib/db/queries';
import { resolveSelectedSeason } from '@/app/lib/db/match-page';
import { rethrowUnlessBuild } from '@/app/lib/build-phase';
import { seasonPath } from '@/app/lib/season-routes';
import { seasonListTag, tagPage } from '@/app/lib/season-tags';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || CANONICAL_APP_URL;

// A change to any game's season list revalidates it at once.
export const revalidate = 86400;

/** The current season is the bare URL, listed in /sitemap.xml; these are every other season's pages. */
async function pastSeasonPaths(): Promise<string[]> {
  // At runtime a failed read escapes, so a sitemap without its seasons is never cached.
  try {
    await tagPage(...GAME_SLUGS.map(seasonListTag));
    const perGame = await Promise.all(
      GAME_SLUGS.map(async (slug) => {
        if (GAMES[slug].competitionModel === 'tournament') {
          const tournaments = await getGameTournaments(slug);
          const current = tournaments.find((t) => t.isSeasonActive) ?? tournaments[0];
          return tournaments.filter((t) => t.id !== current?.id).map((t) => seasonPath(slug, 'bracket', t.slug));
        }
        const seasons = await getGameSeasonList(slug);
        const current = resolveSelectedSeason(seasons, undefined);
        return seasons
          .filter((s) => s.id !== current?.id)
          .flatMap((s) => (['schedule', 'standings', 'teams'] as const).map((view) => seasonPath(slug, view, s.name)));
      })
    );
    return perGame.flat();
  } catch (error) {
    rethrowUnlessBuild(error);
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return (await pastSeasonPaths()).map((path) => ({
    url: `${BASE_URL}${path}`,
    changeFrequency: 'monthly',
    priority: 0.4,
  }));
}
