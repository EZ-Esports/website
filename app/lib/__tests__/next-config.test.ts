import { describe, expect, it } from 'vitest';

import nextConfig from '@/next.config';
import { GAME_SLUGS } from '@/app/lib/constants';
import { buildCsp } from '@/app/lib/csp';
import { legacyRedirects } from '@/app/lib/legacy-redirects';

describe('Next.js development configuration', () => {
  it('disables the broken Next 16.2 React debug channel reload path', () => {
    expect(nextConfig.experimental?.reactDebugChannel).toBe(false);
  });
});

describe('retired Teams & Rosters page', () => {
  it('redirects the old admin route to Schools so bookmarks do not 404', async () => {
    const redirects = await nextConfig.redirects!();
    expect(redirects).toContainEqual({ source: '/admin/roster', destination: '/admin/schools', permanent: true });
  });
});

describe('game hub division redirects', () => {
  it('sends every bare game URL to that game\'s Varsity hub, permanently', async () => {
    const redirects = await nextConfig.redirects!();

    const legacy = legacyRedirects().map((r) => r.source);
    const gameRedirects = redirects.filter((r) => r.source !== '/admin/roster' && !legacy.includes(r.source));
    expect(gameRedirects.map((r) => r.source).sort()).toEqual(
      GAME_SLUGS.map((slug) => `/${slug}`).sort()
    );
    for (const redirect of gameRedirects) {
      expect(redirect.destination).toBe(`${redirect.source}/varsity`);
      expect(redirect.permanent).toBe(true);
    }
  });

  it('enumerates slugs rather than matching a wildcard, so unknown games still 404', async () => {
    // `/:game` as a source would swallow every top-level path — /about, /news,
    // /apply — and forward it to a game hub that does not exist.
    for (const redirect of await nextConfig.redirects!()) {
      // Named segments are fine after a fixed game slug (the legacy season redirects).
      expect(redirect.source).not.toMatch(/^\/:/);
      expect(redirect.source).not.toContain('*');
    }
  });
});

describe('Content-Security-Policy header', () => {
  it('sends the fixed public policy on every path', async () => {
    const [rule] = await nextConfig.headers!();
    expect(rule.source).toBe('/(.*)');
    expect(rule.headers).toContainEqual({ key: 'Content-Security-Policy', value: buildCsp() });
    expect(buildCsp()).not.toContain('nonce-');
  });
});
