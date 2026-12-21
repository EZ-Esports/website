import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { renderArchives } from '../ArchivesView';

vi.mock('@/app/lib/season-tags', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/season-tags')>()),
  tagPage: vi.fn(),
}));
const seasons = vi.hoisted(() => [
  { id: 's3', name: '2026-27', isActive: true, outcomesPublic: true },
  { id: 's2', name: '2025-26', isActive: false, outcomesPublic: true },
  { id: 's1', name: '2024-25', isActive: false, outcomesPublic: true },
]);
vi.mock('@/app/lib/db/season-pages', () => ({ getGameSeasonList: vi.fn(async () => seasons) }));
vi.mock('@/app/lib/db/queries', () => ({
  getArchiveSeasons: vi.fn(async () => seasons.map((s) => ({ ...s, matchCount: 0, championSchool: null, championPlayer: null }))),
  // The active season has no tournament yet, so the latest one is on the bare URL.
  getGameTournaments: vi.fn(async () => [
    { id: 't2', seasonId: 's2', slug: 'spring-open', isSeasonActive: false },
    { id: 't1', seasonId: 's1', slug: 'first-cup', isSeasonActive: false },
  ]),
}));

describe('archive bracket links', () => {
  it('links only the seasons that have a bracket, to where it is', async () => {
    const html = renderToStaticMarkup(await renderArchives('tetris'));
    const links = [...html.matchAll(/href="(\/tetris\/[^"]*bracket)"/g)].map((m) => m[1]);
    expect(links).toEqual(['/tetris/bracket', '/tetris/seasons/first-cup/bracket']);
  });
});
