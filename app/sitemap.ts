import type { MetadataRoute } from 'next';
import { CANONICAL_APP_URL, GAMES, GAME_SLUGS, getGameDivisionRoute, getGameSubRoute } from '@/app/lib/constants';
import { archivePath } from '@/app/lib/season-routes';

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || CANONICAL_APP_URL;

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: now, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${BASE_URL}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${BASE_URL}/contact`, lastModified: now, changeFrequency: 'yearly', priority: 0.6 },
    { url: `${BASE_URL}/apply`, lastModified: now, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${BASE_URL}/news`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE_URL}/leadership`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${BASE_URL}/gallery`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE_URL}/sponsors`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${BASE_URL}/archives`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE_URL}/rules`, lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${BASE_URL}/handbook`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE_URL}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${BASE_URL}/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ];

  // Game hubs — derived from GAME_SLUGS so a new game division is covered
  // automatically. The bare `/[game]` is deliberately absent: it redirects to
  // the Varsity hub, and a sitemap should name the page that answers, not the
  // one that forwards.
  const gameRoutes: MetadataRoute.Sitemap = GAME_SLUGS.flatMap((slug) => [
    { url: `${BASE_URL}${getGameDivisionRoute(slug, 'Varsity')}`, lastModified: now, changeFrequency: 'daily' as const, priority: 0.9 },
    // The JV route is structurally empty for a game with no JV split (its
    // division always collapses to Varsity — see `hasJvSplit` in
    // app/lib/constants.ts) — a permanently-empty page has no business being
    // submitted to search engines.
    ...(GAMES[slug].hasJvSplit
      ? [{ url: `${BASE_URL}${getGameDivisionRoute(slug, 'JV')}`, lastModified: now, changeFrequency: 'daily' as const, priority: 0.7 }]
      : []),
    // Tournament games have one competition page: their schedule and standings redirect to it.
    ...(GAMES[slug].competitionModel === 'tournament' ? (['bracket'] as const) : (['schedule', 'standings'] as const))
      .map((view) => ({ url: `${BASE_URL}${getGameSubRoute(slug, view)}`, lastModified: now, changeFrequency: 'daily' as const, priority: 0.8 })),
    { url: `${BASE_URL}${getGameSubRoute(slug, 'teams')}`, lastModified: now, changeFrequency: 'weekly' as const, priority: 0.7 },
  ]);

  const archiveRoutes: MetadataRoute.Sitemap = GAME_SLUGS.slice(1).map((slug) => ({
    url: `${BASE_URL}${archivePath(slug)}`, lastModified: now, changeFrequency: 'monthly', priority: 0.5,
  }));
  return [...staticRoutes, ...gameRoutes, ...archiveRoutes];
}
