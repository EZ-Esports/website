// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HubMatch, HubSchool, HubTeam, SeasonHubData } from '@/app/lib/season-hub';
import { getGameHubData, getSeasonHubData } from '@/app/lib/db/queries';
import { SCHEDULE_PENDING_NOTICE } from '@/app/lib/season-outcomes';
import GameHubView from '../GameHubView';
import SeasonHub from '../_hub/SeasonHub';

vi.mock('@/app/lib/db/queries', () => ({
  getGameHubData: vi.fn(),
  getGameTournaments: vi.fn(),
  getSeasonHubData: vi.fn(),
}));

const NOW = new Date('2027-01-10T12:00:00Z');
const school = (name: string, logoUrl: string | null = null): HubSchool => ({
  name,
  slug: name.toLowerCase().replace(/ /g, '-'),
  logoUrl,
});
const TECH = school('Brooklyn Technical High School', 'https://x.supabase.co/tech.png');
const MIDWOOD = school('Midwood High School');
const BAYSIDE = school('Bayside High School');

const match = (id: string, at: string, extra: Partial<HubMatch> = {}): HubMatch => ({
  id,
  scheduledAt: new Date(at),
  status: 'scheduled',
  homeScore: null,
  awayScore: null,
  home: TECH,
  away: MIDWOOD,
  homeSquad: 'Varsity',
  awaySquad: 'Varsity',
  ...extra,
});
const PLAYED = match('m1', '2027-01-08T01:00:00Z', { status: 'completed', homeScore: 2, awayScore: 1 });
const NEXT = match('m2', '2027-01-15T01:00:00Z');

const team = (s: HubSchool, rank: number | null, extra: Partial<HubTeam> = {}): HubTeam => ({
  rank,
  team: s.name,
  teamLabel: s.name,
  schoolSlug: s.slug,
  division: 'Varsity',
  wins: rank === null ? null : 7,
  losses: rank === null ? null : 3,
  winPct: rank === null ? null : 0.7,
  form: rank === null ? [] : ['W', 'D', 'L'],
  logoUrl: s.logoUrl,
  ...extra,
});

const data = (extra: Partial<SeasonHubData> = {}): SeasonHubData => ({
  now: NOW,
  division: 'Varsity',
  seasonName: '2026-27',
  outcomesPublic: true,
  standingsFormat: 'divided',
  standingsReconstructed: false,
  ranked: true,
  matches: [PLAYED, NEXT],
  teams: [team(TECH, 1), team(MIDWOOD, 2)],
  schools: [TECH, MIDWOOD],
  ...extra,
});

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('GameHubView', () => {
  it('sends Valorant to its own hub and its own read', async () => {
    vi.mocked(getSeasonHubData).mockResolvedValue(data({ division: 'JV' }));
    render(await GameHubView({ params: Promise.resolve({ game: 'valorant' }), division: 'JV' }));
    expect(getSeasonHubData).toHaveBeenCalledWith('valorant', 'JV');
    expect(getGameHubData).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Junior Varsity' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Varsity' })).not.toHaveAttribute('aria-current');
  });
});

describe('SeasonHub', () => {
  it('has one h1 naming the game, season and division', () => {
    render(<SeasonHub game="valorant" data={data()} />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Valorant 2026-27 Varsity');
  });

  it('server-renders the next match with its Eastern time and no computed countdown', () => {
    const html = renderToStaticMarkup(<SeasonHub game="valorant" data={data()} />);
    expect(html).toContain('Next match');
    expect(html).toContain('Thursday, January 14, 2027');
    expect(html).toContain('8:00 PM ET');
    expect(html).not.toMatch(/>(hr|min|sec)</);
  });

  it('counts down in the browser, hidden from screen readers behind a fixed sentence', () => {
    render(<SeasonHub game="valorant" data={data()} />);
    const stage = screen.getByRole('region', { name: 'Featured match' });
    expect(within(stage).getByText('Starts Thursday, January 14, 2027, 8:00 PM ET')).toBeInTheDocument();
    expect(within(stage).getByText('days').closest('[aria-hidden="true"]')).toHaveTextContent('4days13hr00min00sec');
    act(() => void vi.advanceTimersByTime(1000));
    expect(within(stage).getByText('days').closest('[aria-hidden="true"]')).toHaveTextContent('4days12hr59min59sec');
  });

  it('counts whole seconds to a start that is not on one', () => {
    render(<SeasonHub game="valorant" data={data({ matches: [match('m', '2027-01-10T12:00:05.510Z')] })} />);
    expect(screen.getByText('sec').closest('[aria-hidden="true"]')).toHaveTextContent(/^6sec$/);
  });

  it('says the start has passed at zero, and never that the match is live', () => {
    vi.setSystemTime(new Date(NEXT.scheduledAt.getTime() - 1000));
    const { container } = render(<SeasonHub game="valorant" data={data()} />);
    expect(screen.getByText('sec')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(1000));
    expect(screen.getByRole('heading', { name: 'Scheduled start' })).toBeInTheDocument();
    expect(screen.getByText(/This start time has passed/)).toBeInTheDocument();
    expect(screen.queryByText('Next match')).toBeNull();
    expect(container.textContent).not.toMatch(/live/i);
    // The date is said once on the stage, by the slab.
    const stage = screen.getByRole('region', { name: 'Featured match' });
    expect(stage.querySelectorAll('time')).toHaveLength(1);
    expect(stage.textContent).not.toContain('January 14, 2027');
  });

  describe('as start times pass', () => {
    const SAME_TIME = match('m2b', '2027-01-15T01:00:00Z', { home: MIDWOOD, away: TECH });
    const LATER = match('m3', '2027-01-22T01:00:00Z', { home: BAYSIDE });
    const LATER_TOO = match('m4', '2027-01-22T01:00:00Z');
    const season = data({ matches: [PLAYED, NEXT, SAME_TIME, LATER, LATER_TOO] });
    const highlighted = () => document.querySelector('[data-next]')?.textContent;

    it('moves the stage and the strip to the following match in the same second', () => {
      vi.setSystemTime(new Date(NEXT.scheduledAt.getTime() - 1000));
      render(<SeasonHub game="valorant" data={season} />);
      const stage = screen.getByRole('region', { name: 'Featured match' });
      expect(within(stage).getByText('One more match scheduled for the same time')).toBeInTheDocument();
      expect(highlighted()).toContain('Brooklyn Technical High School against Midwood High School. 8:00 PM ET.');

      act(() => void vi.advanceTimersByTime(1000));
      expect(within(stage).getByRole('heading', { name: 'Next match' })).toBeInTheDocument();
      expect(within(stage).getByRole('link', { name: 'Bayside High School' })).toBeInTheDocument();
      expect(within(stage).getByText('One more match scheduled for the same time')).toBeInTheDocument();
      expect(highlighted()).toContain('Bayside High School against Midwood High School. 8:00 PM ET.');
      expect(document.querySelectorAll('[data-next]')).toHaveLength(1);
      expect(screen.getAllByText(/against .*No result yet\.$/)).toHaveLength(2);
      expect(screen.queryByText(/This start time has passed/)).toBeNull();
    });

    it('corrects a page served days after it was rendered, without a hydration mismatch', async () => {
      const container = document.createElement('div');
      document.body.append(container);
      container.innerHTML = renderToString(<SeasonHub game="valorant" data={season} />);
      expect(container.querySelector('[data-next]')?.textContent).toContain('Brooklyn Technical High School against');

      vi.setSystemTime(new Date('2027-01-18T12:00:00Z'));
      const onRecoverableError = vi.fn();
      const root = await act(async () => hydrateRoot(container, <SeasonHub game="valorant" data={season} />, { onRecoverableError }));
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(within(screen.getByRole('region', { name: 'Featured match' })).getByRole('link', { name: 'Bayside High School' })).toBeInTheDocument();
      expect(highlighted()).toContain('Bayside High School against');
      act(() => root.unmount());
      container.remove();
    });
  });

  it('names the squads of a cross-division match, and only of that one', () => {
    const cross = match('x', '2027-01-15T01:00:00Z', { away: TECH, awaySquad: 'JV' });
    render(<SeasonHub game="valorant" data={data({ matches: [PLAYED, cross] })} />);
    const stage = within(screen.getByRole('region', { name: 'Featured match' }));
    expect(stage.getByRole('link', { name: 'Brooklyn Technical High School Varsity' })).toBeInTheDocument();
    expect(stage.getByRole('link', { name: 'Brooklyn Technical High School Junior Varsity' })).toBeInTheDocument();
    expect(screen.getByText('Brooklyn Technical High School Varsity against Brooklyn Technical High School JV. 8:00 PM ET.')).toBeInTheDocument();
    expect(screen.getByText('Brooklyn Technical High School 2, Midwood High School 1. Final.')).toBeInTheDocument();
  });

  it('names every squad in a combined season', () => {
    render(<SeasonHub game="valorant" data={data({ standingsFormat: 'combined' })} />);
    expect(screen.getByText('Brooklyn Technical High School Varsity 2, Midwood High School Varsity 1. Final.')).toBeInTheDocument();
  });

  it('lists a published season with no results as teams, once, without ranks', () => {
    render(<SeasonHub game="valorant" data={data({ ranked: false, matches: [NEXT], teams: [team(TECH, null), team(MIDWOOD, null)] })} />);
    const heading = screen.getByRole('heading', { name: 'Varsity teams' });
    expect(within(heading.closest('section')!).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByRole('heading', { name: 'Teams & Rosters' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Teams & Rosters' })).toHaveAttribute('href', '/valorant/teams');
    expect(screen.queryByText(/Rank|Record/)).toBeNull();
  });

  it('gives the leader treatment to rank 1, not to the first row', () => {
    render(<SeasonHub game="valorant" data={data({ teams: [team(TECH, 2), team(MIDWOOD, 3)] })} />);
    expect(document.querySelector('[class*="rowLeader"]')).toBeNull();
    cleanup();
    render(<SeasonHub game="valorant" data={data({ teams: [team(TECH, 1), team(MIDWOOD, 1)] })} />);
    expect(document.querySelectorAll('[class*="rowLeader"]')).toHaveLength(2);
  });

  it('gives the stage to the latest result when nothing is upcoming', () => {
    render(<SeasonHub game="valorant" data={data({ matches: [PLAYED] })} />);
    const stage = screen.getByRole('region', { name: 'Latest result' });
    expect(within(stage).getByText('Brooklyn Technical High School 2, Midwood High School 1')).toBeInTheDocument();
    expect(within(stage).getByText('Final')).toBeInTheDocument();
  });

  it('labels a forfeit as one', () => {
    render(<SeasonHub game="valorant" data={data({ matches: [{ ...PLAYED, status: 'forfeit' }] })} />);
    expect(within(screen.getByRole('region', { name: 'Latest result' })).getByText('Forfeit')).toBeInTheDocument();
  });

  it('lists the season in the strip, one item per day', () => {
    render(<SeasonHub game="valorant" data={data()} />);
    const strip = screen.getByRole('region', { name: 'Varsity matches in date order' });
    expect(within(strip).getByText('Brooklyn Technical High School 2, Midwood High School 1. Final.')).toBeInTheDocument();
    expect(within(strip).getByText('Brooklyn Technical High School against Midwood High School. 8:00 PM ET.')).toBeInTheDocument();
    expect(within(strip).getByText('Thursday, January 14, 2027')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Full schedule' })).toHaveAttribute('href', '/valorant/schedule?division=Varsity');
  });

  it('shows an unpublished season as unranked teams with the notice, and nothing else', () => {
    render(
      <SeasonHub
        game="valorant"
        data={data({ outcomesPublic: false, ranked: false, matches: [], teams: [team(TECH, null), team(MIDWOOD, null)] })}
      />
    );
    expect(screen.getByText(SCHEDULE_PENDING_NOTICE)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Varsity teams' })).toBeInTheDocument();
    expect(screen.queryByText(/Rank/)).toBeNull();
    expect(screen.queryByText(/Record/)).toBeNull();
    expect(screen.queryByText('Season matches')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Full table' })).toBeNull();
  });

  it('points to the archives when there is no active season', () => {
    render(<SeasonHub game="valorant" data={data({ seasonName: null, outcomesPublic: false, ranked: false, matches: [], teams: [], schools: [] })} />);
    expect(screen.getByText('No active season')).toBeInTheDocument();
    expect(screen.queryByText(SCHEDULE_PENDING_NOTICE)).toBeNull();
    expect(screen.getAllByRole('link', { name: 'Archives' })[0]).toHaveAttribute('href', '/archives/valorant');
  });

  it('loads logos directly and marks a school without one with its initial', () => {
    const { container } = render(<SeasonHub game="valorant" data={data({ matches: [NEXT] })} />);
    expect(container.querySelector('img[src="https://x.supabase.co/tech.png"]')).not.toBeNull();
    expect(container.innerHTML).not.toContain('_next/image');
    const midwood = within(screen.getByRole('region', { name: 'Featured match' })).getByRole('link', { name: 'Midwood High School' });
    expect(midwood.querySelector('img')).toBeNull();
    expect(midwood.querySelector('[aria-hidden="true"]')).toHaveTextContent('M');
  });

  it('labels a combined table as the season, with the squad on every row', () => {
    render(
      <SeasonHub
        game="valorant"
        data={data({
          standingsFormat: 'combined',
          standingsReconstructed: true,
          teams: [team(TECH, 1, { teamLabel: `${TECH.name} — JV`, division: 'JV' }), team(TECH, 2, { teamLabel: `${TECH.name} — Varsity` })],
        })}
      />
    );
    expect(screen.getByRole('heading', { name: 'Season standings' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: `${TECH.name} — JV` })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Full table' })).toHaveAttribute('href', '/valorant/standings?division=Combined');
    expect(screen.getByText('single table')).toBeInTheDocument();
    expect(screen.getByText('Reconstructed from match results')).toBeInTheDocument();
  });
});
