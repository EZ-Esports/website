// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COMBINED_DIVISION, type StandingRow } from '@/app/lib/db/match-page';
import { getGameTeamsPageData, getSchoolGameTeamsPageData, getSeasonDivisions, getSeasonFixtures, getSeasonStandingsFor } from '@/app/lib/db/queries';
import { getGameSeasonList } from '@/app/lib/db/season-pages';
import { toFixture, type HubFixture, type HubMatch } from '@/app/lib/season-hub';
import { OUTCOMES_PENDING_NOTICE, SCHEDULE_PENDING_NOTICE } from '@/app/lib/season-outcomes';
import { renderSchedule } from '../schedule/ScheduleView';
import { renderStandings } from '../standings/StandingsView';
import { renderTeams } from '../teams/TeamsView';
import { renderSchool } from '../teams/[school]/SchoolView';

vi.mock('@/app/lib/season-tags', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/season-tags')>()),
  tagPage: vi.fn(),
}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock('@/app/lib/db/season-pages', () => ({
  getGameSeasonList: vi.fn(),
  getPublicSchools: vi.fn(async () => [{ id: 'sc1', name: 'Midwood High School', slug: 'midwood' }]),
}));
vi.mock('@/app/lib/db/queries', () => ({
  buildSeasonSchoolsQuery: vi.fn(async () => [{ name: 'Midwood High School', slug: 'midwood', logoUrl: 'https://x/midwood.png' }]),
  getGameTeamsPageData: vi.fn(),
  getPublicSeasonMatches: vi.fn(),
  getSchoolGameTeamsPageData: vi.fn(),
  getSeasonDivisions: vi.fn(async () => ['Varsity', 'JV']),
  getSeasonFixtures: vi.fn(),
  getSeasonStandingsFor: vi.fn(),
}));

const NOW = new Date('2027-01-10T12:00:00Z');
const seasons = (outcomesPublic: boolean) => [
  { id: 's2', name: '2026-27', gameSlug: 'valorant', isActive: true, outcomesPublic },
  { id: 's1', name: '2025-26', gameSlug: 'valorant', isActive: false, outcomesPublic: true },
];
const publish = (outcomesPublic: boolean) =>
  vi.mocked(getGameSeasonList).mockResolvedValue(seasons(outcomesPublic) as never);

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('scrollTo', vi.fn());
  window.history.replaceState(null, '', '/');
  publish(true);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const h1 = () => screen.getByRole('heading', { level: 1 });

describe('schedule', () => {
  const side = (name: string) => ({ name, slug: name.toLowerCase(), logoUrl: null });
  const match = (id: string, at: string, extra: Partial<HubMatch> = {}): HubFixture =>
    toFixture({
      id, scheduledAt: new Date(at), status: 'scheduled', homeScore: null, awayScore: null,
      home: side('Midwood'), away: side('Bayside'), homeSquad: 'Varsity', awaySquad: 'Varsity', ...extra,
    }, 'divided');
  const final = (id: string, at: string, homeScore = 2) => match(id, at, { status: 'completed', homeScore, awayScore: 1 });
  const FIXTURES = [
    final('m1', '2027-01-01T01:00:00Z'),
    final('m2', '2027-01-08T01:00:00Z', 0),
    match('m3', '2027-01-15T01:00:00Z'),
    match('m4', '2027-01-15T01:00:00Z', { status: 'cancelled', home: side('Cancelled') }),
    match('m5', '2027-02-05T01:00:00Z'),
    match('m6', '2027-02-05T02:00:00Z', { away: side('Newtown') }),
  ];
  const show = async (fixtures = FIXTURES, season?: string) => {
    vi.mocked(getSeasonFixtures).mockResolvedValue({ Varsity: fixtures, JV: [] });
    return render(await renderSchedule('valorant', season));
  };
  const rows = () => screen.getAllByRole('button').filter((el) => el.getAttribute('aria-haspopup') === 'dialog').map((el) => el.querySelector('.sr-only')!.textContent);
  const days = () => screen.getAllByRole('heading', { level: 3 }).map((el) => el.querySelector('.sr-only')!.textContent);
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

  it('leads with what is coming up, soonest first, then the results, newest first', async () => {
    await show();
    expect(h1()).toHaveAccessibleName('Valorant Schedule');
    expect(screen.getAllByRole('heading', { level: 2 }).map((el) => el.textContent)).toEqual(expect.arrayContaining(['January 2027', 'Coming up', 'Results']));
    expect(days()[0]).toBe('Thursday, January 14, 2027');
    expect(days().slice(-2)).toEqual(['Thursday, January 7, 2027', 'Thursday, December 31, 2026']);
    // The current season leaves cancelled matches out.
    expect(rows().join()).not.toContain('Cancelled');
    expect(rows()).toHaveLength(5);
  });

  it('finds a date: only match days can be chosen, and every date can be brought back', async () => {
    await show();
    click('Later month');
    expect(screen.getByRole('button', { name: 'Later month' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('button', { name: /February 5/ })).toBeNull();
    click('Thursday, February 4: 2 matches');
    expect(screen.getByRole('heading', { name: 'Thursday, February 4, 2027', level: 2 })).toBeInTheDocument();
    expect(rows()).toHaveLength(2);
    click('Show every date');
    expect(rows()).toHaveLength(5);
  });

  describe('moving to another date', () => {
    const scrollTo = vi.fn();
    const headingAt = (top: number) =>
      vi.spyOn(HTMLHeadingElement.prototype, 'getBoundingClientRect').mockReturnValue({ top, bottom: top + 40 } as DOMRect);
    const reduceMotion = (matches: boolean) => vi.stubGlobal('matchMedia', () => ({ matches }));
    const dateButton = () => screen.getByRole('button', { name: 'Thursday, January 14: 1 match' });
    beforeEach(() => {
      vi.stubGlobal('scrollTo', scrollTo);
      vi.stubGlobal('scrollY', 1000);
    });
    afterEach(() => vi.restoreAllMocks());

    it.each([[false, 'smooth'], [true, 'instant']])(
      'brings a hidden heading to just under the fixed header (reduced motion: %s)',
      async (reduced, behavior) => {
        reduceMotion(reduced);
        await show();
        headingAt(-400);
        fireEvent.click(dateButton());
        expect(scrollTo.mock.calls).toEqual([[{ top: 438, behavior }]]);
      }
    );

    it('treats a heading behind the fixed header as hidden, and leaves a visible one alone', async () => {
      await show();
      headingAt(100);
      fireEvent.click(dateButton());
      expect(scrollTo).toHaveBeenCalledTimes(1);
      headingAt(200);
      click('Show every date');
      expect(scrollTo).toHaveBeenCalledTimes(1);
    });

    it('moves focus to the new heading when the pressed control disappears, and only then', async () => {
      await show();
      headingAt(200);
      // Beside the list the calendar stays, and so does focus.
      dateButton().focus();
      fireEvent.click(dateButton());
      expect(dateButton()).toHaveFocus();
      click('Show every date');
      expect(screen.getByRole('heading', { name: 'Coming up' })).toHaveFocus();
      // On a phone it closes.
      click('Find a date');
      fireEvent.click(dateButton());
      expect(screen.getByRole('heading', { name: 'Thursday, January 14, 2027', level: 2 })).toHaveFocus();
    });
  });

  it('opens a match with its score and links to both schools and the standings', async () => {
    await show();
    fireEvent.click(screen.getAllByRole('button').find((el) => el.getAttribute('aria-haspopup') === 'dialog' && el.textContent!.includes('Final'))!);
    const dialog = within(screen.getByRole('dialog', { name: 'Thu, Jan 7' }));
    expect(dialog.getByText('Score:').parentElement).toHaveTextContent('0 to 1');
    expect(dialog.getByRole('link', { name: 'Bayside' })).toHaveAttribute('href', '/valorant/teams/bayside');
    expect(dialog.getByRole('link', { name: 'Varsity standings' })).toHaveAttribute('href', '/valorant/standings?division=Varsity');
    fireEvent.click(dialog.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows a past season as results that can be reversed and loaded a page at a time', async () => {
    const past = Array.from({ length: 30 }, (_, i) => final(`p${i}`, `2026-0${i < 15 ? 3 : 4}-${String((i % 15) + 10)}T18:00:00Z`));
    await show([...past, match('p-lost', '2026-05-01T18:00:00Z')], '2025-26');
    expect(getSeasonFixtures).toHaveBeenCalledWith('s1');
    expect(screen.queryByText('Coming up')).toBeNull();
    expect(days()[0]).toBe('Friday, May 1, 2026');
    expect(rows()[0]).toContain('No result recorded');
    expect(rows()).toHaveLength(20);
    click('Load more matches');
    expect(rows()).toHaveLength(31);
    expect(screen.getByText('End of season')).toBeInTheDocument();
    click('Oldest first');
    expect(days()[0]).toBe('Tuesday, March 10, 2026');
    expect(window.location.search).toBe('?sort=asc');
  });

  it('switches division in the browser and says when it is empty', async () => {
    await show();
    click('Junior Varsity');
    expect(screen.getByText('No Junior Varsity matches are on the schedule yet.')).toBeInTheDocument();
    expect(window.location.search).toBe('?division=JV');
  });

  it('never reads the matches of an unpublished season', async () => {
    publish(false);
    await show();
    expect(getSeasonFixtures).not.toHaveBeenCalled();
    expect(screen.getByRole('note')).toHaveTextContent(SCHEDULE_PENDING_NOTICE);
    expect(document.body).not.toHaveTextContent('Midwood');
  });

  it('sends complete HTML and hydrates it cleanly after a match has started', async () => {
    vi.mocked(getSeasonFixtures).mockResolvedValue({ Varsity: FIXTURES, JV: [] });
    const page = await renderSchedule('valorant');
    const host = document.body.appendChild(document.createElement('div'));
    host.innerHTML = renderToString(page);
    expect(host).toHaveTextContent('Coming up');
    vi.setSystemTime(new Date('2027-01-20T12:00:00Z'));
    const onRecoverableError = vi.fn();
    const root = await act(async () => hydrateRoot(host, page, { onRecoverableError }));
    expect(onRecoverableError).not.toHaveBeenCalled();
    // The started match moved down to the results.
    expect(host.querySelector('h3 .sr-only')).toHaveTextContent('February 4');
    act(() => root.unmount());
    host.remove();
  });
});

describe('standings', () => {
  const row = (schoolName: string, extra: Partial<StandingRow> = {}): StandingRow => ({
    schoolName, schoolSlug: 'midwood', division: 'Varsity', rank: 1, wins: 5, losses: 1, gamesPlayed: 6, winPct: 5 / 6,
    points: null, playerName: null, playerIgn: null, notes: null, ...extra,
  });
  const show = async (rows: StandingRow[], outcomesPublic = true, standingsFormat: 'divided' | 'combined' = 'divided', season?: string) => {
    vi.mocked(getSeasonStandingsFor).mockResolvedValue({ source: 'snapshot', standingsFormat, outcomesPublic, rows });
    return render(await renderStandings('valorant', season));
  };
  const cells = () => screen.getAllByRole('row').map((tr) => [...tr.children].map((c) => c.textContent));

  it('is one real table with every column, and ranks exactly as supplied', async () => {
    const { container } = await show([row('Midwood High School'), row('Bayside', { rank: 2, schoolSlug: null }), row('Newtown', { rank: 2 }), row('Cardozo', { rank: 4, wins: 0, losses: 6, winPct: 0 })]);
    expect(h1()).toHaveAccessibleName('Valorant Standings');
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['Rank', 'Team', 'Record', 'Win %Percentage', 'Games']);
    expect(cells().slice(1).map((c) => c[0])).toEqual(['1', '2', '2', '4']);
    expect(cells()[1].slice(2)).toEqual(['5-1', '83.3%', '6']);
    expect(screen.getByRole('link', { name: 'Midwood High School' })).toHaveAttribute('href', '/valorant/teams/midwood');
    expect(screen.queryByRole('link', { name: 'Bayside' })).toBeNull();
    expect(container.querySelector('img[src="https://x/midwood.png"]')).toBeInTheDocument();
  });

  it('shows nothing but zeros while outcomes are hidden', async () => {
    publish(false);
    await show([row('Midwood High School', { rank: 7, wins: 8, losses: 3, gamesPlayed: 11, winPct: 0.73 })], false);
    expect(screen.getByRole('note')).toHaveTextContent(OUTCOMES_PENDING_NOTICE);
    expect(cells()[1].filter((_, i) => i !== 1)).toEqual(['0', '0-0', '0%', '0']);
  });

  it('names the squad in a combined season, which has no division to switch', async () => {
    vi.mocked(getSeasonDivisions).mockResolvedValueOnce([COMBINED_DIVISION]);
    await show([row('Midwood High School'), row('Midwood High School', { rank: 2, division: 'JV' })], true, 'combined');
    expect(screen.getByRole('link', { name: 'Midwood High School — JV' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Division' })).toBeNull();
  });

  it('keeps a past season in its links', async () => {
    await show([row('Midwood High School')], true, 'divided', '2025-26');
    expect(screen.getByRole('link', { name: 'Midwood High School' })).toHaveAttribute('href', '/valorant/seasons/2025-26/teams/midwood');
  });
});

const player = (name: string, role = 'Player', isCaptain = false) => ({ name, role, bio: 'Active Player', isCaptain });
const roster = (name: string, players: ReturnType<typeof player>[], record = '3-1') => ({ id: name, name, division: name, record, players });
const schoolGroup = (record?: string) => ({
  schoolId: 'sc1',
  schoolName: 'Midwood High School',
  schoolSlug: 'midwood',
  logoUrl: 'https://x/midwood.png',
  websiteUrl: null,
  seasons: [
    { seasonId: 's2', seasonName: '2026-27', isSeasonActive: true, rosters: [
      roster('JV', [player('Di Fox')], record),
      roster('Varsity', [player('Cy Ng', 'Sub'), player('Bo "Bolt#NA1" Chu'), player('Ann "Ace" Lee', 'Player', true)], record),
    ] },
    { seasonId: 's1', seasonName: '2025-26', isSeasonActive: false, rosters: [roster('Varsity', [])] },
  ],
});

describe('teams', () => {
  const show = async () => {
    vi.mocked(getGameTeamsPageData).mockResolvedValue([
      schoolGroup(),
      { schoolId: 'sc2', schoolName: 'Bayside', schoolSlug: 'bayside', logoUrl: null, websiteUrl: null, seasons: [{ seasonId: 's2', seasonName: '2026-27', isSeasonActive: true, rosters: [] }] },
    ] as never);
    return render(await renderTeams('valorant'));
  };
  const schools = () => screen.getAllByRole('listitem').map((li) => within(li).getByRole('link'));

  it('makes each school one link, with its logo and roster sizes', async () => {
    const { container } = await show();
    expect(h1()).toHaveAccessibleName('Valorant Teams');
    expect(schools().map((a) => a.getAttribute('href'))).toEqual(['/valorant/teams/midwood', '/valorant/teams/bayside']);
    expect(schools()[0]).toHaveTextContent('Varsity 3 playersJunior Varsity 1 player');
    expect(schools()[1]).toHaveTextContent('No rosters yet');
    expect(container.querySelector('img[src="https://x/midwood.png"]')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('2 schools, 4 players');
  });

  it('filters in the browser, names the players found, and clears', async () => {
    await show();
    fireEvent.click(screen.getByRole('button', { name: 'Captains only' }));
    expect(screen.getByRole('status')).toHaveTextContent('1 school, 1 player');
    expect(schools()[0]).toHaveTextContent('Ann Lee (Ace)');
    expect(window.location.search).toBe('?captains=1');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'nobody' } });
    expect(screen.getByText('No schools match these filters.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('status')).toHaveTextContent('2 schools, 4 players');
    expect(window.location.search).toBe('');
  });

  it.each(['Clear filters', 'Clear search'])('%s hands focus to the search field', async (name) => {
    window.history.replaceState(null, '', '/?q=fox');
    await show();
    fireEvent.click(screen.getByRole('button', { name }));
    expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.getByRole('textbox')).toHaveFocus();
    expect(screen.getByRole('textbox')).toHaveValue('');
  });

  it('opens on the filters in the address', async () => {
    window.history.replaceState(null, '', '/?division=jv&q=fox');
    await show();
    expect(screen.getByRole('button', { name: 'Junior Varsity' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('textbox')).toHaveValue('fox');
    expect(screen.getByRole('status')).toHaveTextContent('1 school, 1 player');
  });
});

describe('school', () => {
  const show = async (season?: string, record?: string) => {
    vi.mocked(getSchoolGameTeamsPageData).mockResolvedValue(schoolGroup(record) as never);
    return render(await renderSchool('valorant', 'midwood', season));
  };
  const division = (name: string) => within(screen.getByRole('heading', { name, level: 2 }).closest('section')!);

  it('sets out each roster: captain first, in-game names leading, substitutes apart', async () => {
    await show();
    expect(h1()).toHaveTextContent('Midwood High School');
    expect(screen.getAllByRole('heading', { level: 2 }).map((el) => el.textContent)).toEqual(['Varsity', 'Junior Varsity']);
    const varsity = division('Varsity');
    expect(varsity.getByText('3-1')).toBeInTheDocument();
    expect(varsity.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Ace Ann LeeCaptain', 'Bolt#NA1 Bo Chu', 'Cy Ng ']);
    expect(varsity.getByRole('heading', { name: 'Substitute', level: 3 })).toBeInTheDocument();
    // The read's stand-in for an empty bio is not a fact about anyone.
    expect(document.body).not.toHaveTextContent('Active Player');
  });

  it('links its seasons and stays in a past one', async () => {
    await show('2025-26');
    const tabs = within(screen.getByRole('navigation', { name: 'Season' }));
    expect(tabs.getByRole('link', { name: '2026-27' })).toHaveAttribute('href', '/valorant/teams/midwood');
    expect(tabs.getByRole('link', { name: '2025-26' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'All teams' })).toHaveAttribute('href', '/valorant/seasons/2025-26/teams');
    expect(screen.getByText('No players are registered on this roster.')).toBeInTheDocument();
  });

  it('shows 0-0 while the season is unpublished', async () => {
    publish(false);
    await show(undefined, '9-9');
    expect(division('Varsity').getByText('0-0')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('9-9');
  });
});
