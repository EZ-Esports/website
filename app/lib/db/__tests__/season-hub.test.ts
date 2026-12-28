import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The hub's read against a queued fake db: `db.select()` resolves to the next queued result, in
 * call order. What is not queued was not expected, so a leaked query shows up in the call count.
 */
const mocks = vi.hoisted(() => {
  const queue: unknown[][] = [];
  const chainFor = (result: unknown[]) => {
    const chain: any = new Proxy(() => chain, {
      get: (_t, prop) =>
        prop === 'then'
          ? (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(result).then(res, rej)
          : () => chain,
      apply: () => chain,
    });
    return chain;
  };
  return { queue, select: vi.fn((_columns?: unknown) => chainFor(queue.shift() ?? [])), season: vi.fn() };
});

vi.mock('next/cache', () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock('../index', () => ({ db: { select: mocks.select } }));
vi.mock('../league', () => ({ getActiveSeasonForGame: mocks.season }));

import { getSeasonFixtures, getSeasonHubData } from '../season-hub';

const standing = (schoolName: string, rank: number) => ({
  schoolName, schoolSlug: schoolName.toLowerCase(), division: 'Varsity', rank, wins: 9 - rank, losses: rank, winPct: 0.5, playerName: null, notes: null,
});
const SCHOOLS = [
  { name: 'Alpha', slug: 'alpha', logoUrl: 'https://x/alpha.png' },
  { name: 'Zulu', slug: 'zulu', logoUrl: null },
];
const ROW = {
  id: 'm1', scheduledAt: new Date('2027-01-08T01:00:00Z'), status: 'completed', homeScore: 2, awayScore: 1,
  homeTeam: 'Zulu', homeSlug: 'zulu', homeLogoUrl: null, awayTeam: 'Alpha', awaySlug: 'alpha', awayLogoUrl: 'https://x/alpha.png',
  homeSquad: 'Varsity', awaySquad: 'JV',
};
const selectsMatches = () =>
  mocks.select.mock.calls.some(([columns]) => columns && 'homeLogoUrl' in (columns as object));

beforeEach(() => {
  mocks.queue.length = 0;
  mocks.select.mockClear();
  mocks.season.mockReset().mockResolvedValue({ id: 's1', name: '2026-27' });
});

describe('getSeasonHubData', () => {
  it('returns matches with both schools, and the table with logos', async () => {
    mocks.queue.push(
      [{ id: 'g1' }],
      [standing('Zulu', 1), standing('Alpha', 2)],
      [{ standingsFormat: 'divided', outcomesFinalizedAt: new Date() }],
      // JV has no snapshot: its season meta, snapshot and computed reads.
      [{ standingsFormat: 'divided', outcomesFinalizedAt: new Date() }], [], [],
      SCHOOLS,
      [ROW],
    );
    const data = await getSeasonHubData('valorant', 'Varsity');
    expect(data.matches).toEqual([
      expect.objectContaining({ id: 'm1', homeScore: 2, home: { name: 'Zulu', slug: 'zulu', logoUrl: null }, away: SCHOOLS[0], homeSquad: 'Varsity', awaySquad: 'JV' }),
    ]);
    expect(data.ranked).toBe(true);
    expect(data.teams.map((t) => [t.rank, t.team, t.logoUrl])).toEqual([[1, 'Zulu', null], [2, 'Alpha', 'https://x/alpha.png']]);
  });

  it('returns every team unranked while a published season has no results', async () => {
    const names = ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Zulu'];
    mocks.queue.push(
      [{ id: 'g1' }],
      names.map((name, i) => ({ ...standing(name, i + 1), wins: 0, losses: 0 })),
      [{ standingsFormat: 'divided', outcomesFinalizedAt: new Date() }],
      [{ standingsFormat: 'divided', outcomesFinalizedAt: new Date() }], [], [],
      SCHOOLS,
      [],
    );
    const data = await getSeasonHubData('valorant', 'Varsity');
    expect(data).toMatchObject({ outcomesPublic: true, ranked: false });
    expect(data.teams.map((t) => t.team)).toEqual(names);
    expect(data.teams.every((t) => t.rank === null && t.wins === null)).toBe(true);
  });

  it('never queries matches for an unpublished season, and returns no rank, record or order', async () => {
    mocks.queue.push(
      [{ id: 'g1' }],
      [standing('Zulu', 1), standing('Alpha', 2)],
      [{ standingsFormat: 'divided', outcomesFinalizedAt: null }],
      [{ standingsFormat: 'divided', outcomesFinalizedAt: null }], [], [],
      SCHOOLS,
      [ROW],
    );
    const data = await getSeasonHubData('valorant', 'Varsity');
    expect(selectsMatches()).toBe(false);
    expect(data).toMatchObject({ outcomesPublic: false, ranked: false, matches: [], standingsReconstructed: false });
    expect(data.teams.map((t) => t.team)).toEqual(['Alpha', 'Zulu']);
    for (const team of data.teams) {
      expect(team).toMatchObject({ rank: null, wins: null, losses: null, winPct: null, form: [] });
    }
  });

  it('reads nothing past the game when there is no active season', async () => {
    mocks.season.mockResolvedValue(null);
    mocks.queue.push([{ id: 'g1' }]);
    const data = await getSeasonHubData('valorant', 'JV');
    expect(data).toMatchObject({ seasonName: null, outcomesPublic: false, matches: [], teams: [], schools: [], division: 'JV' });
    expect(mocks.select).toHaveBeenCalledTimes(1);
  });
});

describe('getSeasonFixtures', () => {
  it('returns every match by division, ready to show, with both logos', async () => {
    mocks.queue.push([{ standingsFormat: 'divided', outcomesFinalizedAt: new Date() }], [ROW], []);
    const { Varsity, JV } = await getSeasonFixtures('s1');
    expect(Varsity).toEqual([
      expect.objectContaining({ id: 'm1', dayKey: '2027-01-07', time: '8:00 PM ET', homeScore: 2, away: { name: 'Alpha', slug: 'alpha', logoUrl: 'https://x/alpha.png', squad: 'JV' } }),
    ]);
    expect(JV).toEqual([]);
  });

  it.each([['unpublished', [{ standingsFormat: 'divided', outcomesFinalizedAt: null }]], ['unknown', []]])(
    'never queries the matches of an %s season',
    async (_name, meta) => {
      mocks.queue.push(meta, [ROW], [ROW]);
      expect(await getSeasonFixtures('s1')).toEqual({ Varsity: [], JV: [] });
      expect(selectsMatches()).toBe(false);
    }
  );
});
