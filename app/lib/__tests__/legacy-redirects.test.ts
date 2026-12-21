import { matchHas, prepareDestination } from 'next/dist/shared/lib/router/utils/prepare-destination';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';
import { describe, expect, it } from 'vitest';

import nextConfig from '@/next.config';
import { seasonPath } from '@/app/lib/season-routes';

/**
 * Where the router sends a request, or null when a page handles it. Composed from Next's own
 * matchers as its router does (its `unstable_getResponseFromNextConfig` drops the named groups
 * captured by `has`).
 */
async function destination(path: string): Promise<URL | null> {
  const url = new URL(path, 'https://ezesports.test');
  const query = Object.fromEntries(url.searchParams);
  for (const rule of await nextConfig.redirects!()) {
    let params = getPathMatch(rule.source, { strict: true, removeUnnamedParams: true })(url.pathname);
    if (params && rule.has) {
      const captured = matchHas({ headers: {} } as never, query, rule.has, rule.missing);
      params = captured ? { ...params, ...captured } : false;
    }
    if (!params) continue;
    const { newUrl, parsedDestination } = prepareDestination({
      appendParamsToQuery: false,
      destination: rule.destination,
      params,
      query: { ...query },
    });
    const to = new URL(newUrl, url);
    to.search = new URLSearchParams(parsedDestination.query as Record<string, string>).toString();
    return to;
  }
  return null;
}

describe('old season query links', () => {
  it.each([
    ['/valorant/standings?season=2025-26', '/valorant/seasons/2025-26/standings'],
    ['/valorant/schedule?season=2025-26', '/valorant/seasons/2025-26/schedule'],
    ['/minecraft/standings?season=2025-26', '/minecraft/seasons/2025-26/standings'],
    ['/osu/bracket?season=2025-26', '/osu/seasons/2025-26/bracket'],
    ['/tetris/bracket?tournament=2025-26', '/tetris/seasons/2025-26/bracket'],
    ['/osu/standings', '/osu/bracket'],
    ['/osu/schedule?season=2025-26', '/osu/seasons/2025-26/bracket'],
    ['/osu/seasons/2025-26/standings', '/osu/seasons/2025-26/bracket'],
    ['/archives?game=valorant', '/archives/valorant'],
    ['/archives?game=tetr-io', '/archives/tetris'],
    ['/archives/tetrio', '/archives/tetris'],
  ])('%s goes to %s', async (from, to) => {
    expect((await destination(from))?.pathname).toBe(to);
  });

  it.each(['2024-25', 'Fall%202024', 'Spring_Open.v2'])('accepts the season name %s', async (name) => {
    expect((await destination(`/valorant/standings?season=${name}`))?.pathname).toContain('/seasons/');
  });

  // `..` looped and non-ASCII answered 500: neither may reach a Location header.
  it.each(['..', '.', '.%2E', '%E2%9C%93', '2025-26%E2%9C%93', 'a%2Fb', 'a%0D%0Ab', '%20', ''])(
    'does not redirect ?season=%s by its value',
    async (value) => {
      expect(await destination(`/valorant/standings?season=${value}`)).toBeNull();
      expect(await destination(`/valorant/schedule?season=${value}`)).toBeNull();
      expect(await destination(`/osu/bracket?season=${value}`)).toBeNull();
      expect(await destination(`/osu/bracket?tournament=${value}`)).toBeNull();
      // A tournament game still moves to its bracket, which shows the current one.
      expect((await destination(`/osu/schedule?season=${value}`))?.pathname).toBe('/osu/bracket');
    }
  );

  // A browser remembers a permanent redirect, and a renamed season would stay wrong in it.
  it('is temporary where the destination names a season from the query', async () => {
    for (const rule of await nextConfig.redirects!()) {
      const keys = rule.has?.map((h) => (h as { key?: string }).key);
      if (keys?.some((k) => k === 'season' || k === 'tournament')) expect(rule.permanent).toBe(false);
    }
  });

  it('keeps the filters that still apply', async () => {
    const to = await destination('/valorant/standings?season=2025-26&division=JV');
    expect(to?.searchParams.get('division')).toBe('JV');
  });

  // The router passes the old query on, so a destination must not match a rule again.
  it.each([
    '/valorant/standings',
    '/valorant/standings?division=JV',
    '/valorant/seasons/2025-26/standings?season=2025-26',
    '/osu/bracket',
    '/osu/seasons/2025-26/bracket?season=2025-26',
    '/archives',
    '/archives/valorant?game=valorant',
    '/archives?game=nonsense',
  ])('%s is served as it is', async (path) => {
    expect(await destination(path)).toBeNull();
  });
});

describe('season paths', () => {
  it('puts the current season on the bare URL and others under seasons/', () => {
    expect(seasonPath('valorant', 'standings')).toBe('/valorant/standings');
    expect(seasonPath('valorant', 'standings', '2025-26')).toBe('/valorant/seasons/2025-26/standings');
    expect(seasonPath('valorant', 'teams', null, 'midwood')).toBe('/valorant/teams/midwood');
    // A school slug only follows `teams/`, so even one that looks like a season or view is unambiguous.
    expect(seasonPath('valorant', 'teams', '2025-26', 'seasons')).toBe('/valorant/seasons/2025-26/teams/seasons');
    expect(seasonPath('valorant', 'schedule', 'Fall 2024')).toBe('/valorant/seasons/Fall%202024/schedule');
  });
});
