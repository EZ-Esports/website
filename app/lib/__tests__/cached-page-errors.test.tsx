import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { fail, connection } = vi.hoisted(() => {
  const fail = vi.fn(async (): Promise<never> => {
    throw new Error('db down');
  });
  return { fail, connection: vi.fn(async () => {}) };
});

vi.mock('next/server', () => ({ connection }));
vi.mock('@/app/lib/db/queries', () => ({
  getCachedHomepageContent: fail,
  getCachedHomepageGallery: fail,
  getCachedSchools: fail,
  getCachedPlayers: fail,
  getCachedGames: fail,
  getCachedRecentResults: fail,
  getCachedLeadership: fail,
  getCachedSponsors: fail,
  getCachedHandbookPdfKey: fail,
  getSeasonsWithGames: fail,
  getPublishedCareerPostings: fail,
}));
// Every query chain used by the news pages ends in a rejected promise.
vi.mock('@/app/lib/db', () => {
  const chain: Record<string, unknown> = {};
  for (const step of ['select', 'from', 'where']) chain[step] = () => chain;
  chain.orderBy = fail;
  chain.limit = fail;
  return { db: chain };
});

import AboutPage from '@/app/(marketing)/about/page';
import CareersPage from '@/app/(marketing)/careers/page';
import GalleryPage from '@/app/(marketing)/gallery/page';
import HomePage from '@/app/(marketing)/page';
import LeadershipIndex from '@/app/(marketing)/leadership/page';
import LeadershipPage from '@/app/(marketing)/leadership/[year]/page';
import NewsPage from '@/app/(marketing)/news/page';
import NewsArticlePage, { generateMetadata as newsMetadata } from '@/app/(marketing)/news/[id]/page';
import LeaguePulse from '@/app/components/sections/LeaguePulse';
import SchoolWall from '@/app/components/sections/SchoolWall';

const params = Promise.resolve({ id: '0b0e6a3e-2d2b-4c57-9a57-4b1f4f8d9c11' });

/** Every read on a cached page, apart from those covered by their own page tests (handbook, sponsors). */
const READS: [string, () => Promise<unknown>][] = [
  ['home', () => HomePage()],
  ['about', () => AboutPage()],
  ['careers', () => CareersPage()],
  ['gallery', () => GalleryPage()],
  ['leadership year', () => LeadershipPage({ params: Promise.resolve({ year: '2026' }) })],
  ['news list', () => NewsPage()],
  ['news article', () => NewsArticlePage({ params })],
  ['news metadata', () => newsMetadata({ params })],
  ['League Pulse', () => LeaguePulse()],
  ['School Wall', () => SchoolWall()],
];

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  connection.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe('a database error on a cached page', () => {
  it.each(READS)('escapes at runtime: %s', async (_name, read) => {
    await expect(read()).rejects.toThrow('db down');
  });

  it('escapes at runtime from the leadership index without opting out of caching', async () => {
    await expect(LeadershipIndex()).rejects.toThrow('db down');
    expect(connection).not.toHaveBeenCalled();
  });

  // The news article is left out: at build it has no paths to render.
  it.each(READS.filter(([name]) => name !== 'news article'))('does not fail a build: %s', async (_name, read) => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    await expect(read()).resolves.toBeDefined();
  });

  it('leaves the leadership index to render on request when a build has no database', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    await expect(LeadershipIndex()).rejects.toThrow('db down');
    expect(connection).toHaveBeenCalled();
  });

  it('answers a malformed article id with a 404, not an error', async () => {
    const bad = Promise.resolve({ id: 'not-a-uuid' });
    await expect(NewsArticlePage({ params: bad })).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404');
  });
});

describe('rendering sanity', () => {
  it('keeps the League Pulse notice for the build fallback', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    expect(renderToStaticMarkup(await LeaguePulse())).toContain('Unable to Load');
  });
});
