import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  updateTag: vi.fn(),
  revalidatePath: vi.fn(),
  cached: [] as string[][],
  getSeasonIdsOfSchool: vi.fn(),
  getSeasonIdsOfMembers: vi.fn(),
  getGameSeasonList: vi.fn(),
  getGameTournaments: vi.fn(),
  returned: [] as Array<{ seasonId: string }>,
}));

vi.mock('next/cache', () => ({
  updateTag: mocks.updateTag,
  revalidatePath: mocks.revalidatePath,
  unstable_cache: (fn: () => unknown, _key: string[], options: { tags: string[] }) => {
    mocks.cached.push(options.tags);
    return fn;
  },
}));
vi.mock('@/app/lib/auth', () => ({ requirePermission: vi.fn(async () => ({})) }));
vi.mock('@/app/lib/db/season-pages', () => ({
  getSeasonIdsOfSchool: mocks.getSeasonIdsOfSchool,
  getSeasonIdsOfMembers: mocks.getSeasonIdsOfMembers,
  getGameSeasonList: mocks.getGameSeasonList,
}));
vi.mock('@/app/lib/db/queries', () => ({
  getGameTournaments: mocks.getGameTournaments,
  getTournamentMatches: vi.fn(async () => []),
}));
vi.mock('@/app/lib/db', () => {
  const write = () => ({ where: () => ({ returning: async () => mocks.returned }) });
  return {
    db: {
      update: () => ({ set: write }),
      delete: write,
      transaction: async (run: (tx: unknown) => unknown) => run({ delete: write }),
    },
  };
});

import { deleteMatch, deleteMatches, updateMatchScore } from '@/app/(admin)/admin/matches/actions';
import { renderBracket } from '@/app/(marketing)/[game]/bracket/BracketView';
import { loadSeason } from '@/app/(marketing)/[game]/season-context';
import {
  revalidateMembers,
  revalidateSchool,
  revalidateSeasonList,
  revalidateSeasons,
} from '@/app/lib/revalidate-seasons';

const expired = () => mocks.updateTag.mock.calls.map(([tag]) => tag as string).sort();
const seasonTags = () => expired().filter((tag) => tag.startsWith('season'));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cached.length = 0;
  mocks.returned = [{ seasonId: 'past' }];
});

describe('what a save expires among the season pages', () => {
  it('a season change expires that season only', () => {
    revalidateSeasons('past', undefined, null);
    expect(expired()).toEqual(['season:past']);
  });

  it('a season list change is per game', () => {
    revalidateSeasonList('tetr-io');
    expect(expired()).toEqual(['season-list:tetris']);
  });

  it('a school change expires its own pages and the seasons that show it', async () => {
    mocks.getSeasonIdsOfSchool.mockResolvedValue(['a', 'b']);
    await revalidateSchool('school-1');
    expect(expired()).toEqual(['school-missing', 'school:school-1', 'season:a', 'season:b']);
  });

  it('a member rename expires the seasons they are rostered in', async () => {
    mocks.getSeasonIdsOfMembers.mockResolvedValue(['a']);
    await revalidateMembers(['m1', undefined]);
    expect(mocks.getSeasonIdsOfMembers).toHaveBeenCalledWith(['m1']);
    expect(expired()).toEqual(['season:a']);
  });

  it('expires every public page when the lookup fails, without failing the save', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.getSeasonIdsOfSchool.mockRejectedValue(new Error('down'));
    await expect(revalidateSchool('school-1')).resolves.toBeUndefined();
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/(marketing)', 'layout');
  });

  it.each([
    ['editing a past result', () => updateMatchScore('m1', scoreForm())],
    ['deleting a match', () => deleteMatch('m1')],
    ['bulk deleting matches', () => deleteMatches(['00000000-0000-0000-0000-000000000001'])],
  ])('%s expires only the match\'s season', async (_name, act) => {
    await act();
    expect(seasonTags()).toEqual(['season:past']);
  });

  // Every write that changes what a season page shows has to say which pages.
  it.each([
    'app/(admin)/admin/league/actions.ts',
    'app/(admin)/admin/league/season-schools-actions.ts',
    'app/(admin)/admin/matches/actions.ts',
    'app/(admin)/admin/matches/generate-season-actions.ts',
    'app/(admin)/admin/standings/actions.ts',
    'app/(admin)/admin/schools/actions.ts',
    'app/(admin)/admin/schools/[schoolId]/rosters/actions.ts',
    'app/lib/onboarding/match-result-actions.ts',
    'app/lib/onboarding/reschedule-actions.ts',
    'app/lib/onboarding/portal-actions.ts',
    'app/lib/onboarding/wizard/submission-pipeline.ts',
  ])('%s targets season pages', (file) => {
    expect(fs.readFileSync(path.resolve(process.cwd(), file), 'utf-8')).toContain('@/app/lib/revalidate-seasons');
  });
});

function scoreForm(): FormData {
  const fd = new FormData();
  fd.set('status', 'completed');
  fd.set('homeScore', '2');
  fd.set('awayScore', '1');
  return fd;
}

describe('the season a page shows', () => {
  const seasons = [
    { id: 's2', name: '2026-27', isActive: true, outcomesPublic: false },
    { id: 's1', name: '2025-26', isActive: false, outcomesPublic: true },
  ];
  beforeEach(() => mocks.getGameSeasonList.mockResolvedValue(seasons));

  const tags = () => mocks.cached.flat();

  it('tags the bare URL with the current season and the game\'s season list', async () => {
    const context = await loadSeason('valorant', 'standings');
    expect(context.season?.id).toBe('s2');
    expect(context.pathSeason).toBeNull();
    expect(tags()).toEqual(['season-list:valorant', 'season:s2']);
    expect(context.options.map((o) => o.href)).toEqual([
      '/valorant/standings',
      '/valorant/seasons/2025-26/standings',
    ]);
  });

  it('tags a past season\'s page with that season only', async () => {
    const context = await loadSeason('valorant', 'standings', '2025-26');
    expect(context.pathSeason).toBe('2025-26');
    expect(tags()).toEqual(['season-list:valorant', 'season:s1']);
  });

  it('sends the current season\'s long address to the bare one', async () => {
    await expect(loadSeason('valorant', 'schedule', '2026-27')).rejects.toMatchObject({
      digest: expect.stringContaining('/valorant/schedule'),
    });
  });

  it.each(['standings', 'schedule'] as const)('sends an unknown season\'s %s to the current page, temporarily', async (view) => {
    await expect(loadSeason('valorant', view, '1999-00')).rejects.toMatchObject({
      digest: expect.stringContaining(`;/valorant/${view};307;`),
    });
  });

  it('404s an unknown season of Teams', async () => {
    await expect(loadSeason('valorant', 'teams', '1999-00')).rejects.toMatchObject({
      digest: expect.stringContaining('404'),
    });
  });

  it.each(['1999-00', '2026-27'])('sends the bracket of %s, which has no tournament, to the current one', async (name) => {
    mocks.getGameTournaments.mockResolvedValue([{ id: 't1', slug: '2025-26', seasonName: '2025-26', isSeasonActive: false }]);
    await expect(renderBracket('tetris', name)).rejects.toMatchObject({
      digest: expect.stringContaining(';/tetris/bracket;307;'),
    });
  });
});

describe('season route files', () => {
  const root = path.resolve(process.cwd(), 'app/(marketing)/[game]');
  const views = ['standings', 'schedule', 'bracket', 'teams', 'teams/[school]'];

  it.each(views)('%s: 30 minutes for the current season, a day for past ones', async (view) => {
    for (const [dir, seconds] of [['', 1800], ['seasons/[season]', 86400]] as const) {
      const source = fs.readFileSync(path.join(root, dir, view, 'page.tsx'), 'utf-8');
      expect(source).toContain(`export const revalidate = ${seconds};`);
      expect(source).toContain('export function generateStaticParams()');
      expect(source).not.toContain('searchParams');
    }
  });
});
