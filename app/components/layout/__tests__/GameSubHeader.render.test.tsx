// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GAMES, GAME_SLUGS, usesBroadcast } from '@/app/lib/constants';
import { getArchiveGame } from '@/app/lib/season-routes';
import GameSubHeader from '../GameSubHeader';

const nav = vi.hoisted(() => ({ path: '/' }));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  usePathname: () => nav.path,
}));
const show = (path: string) => {
  nav.path = path;
  return render(<GameSubHeader />);
};
afterEach(cleanup);

describe('GameSubHeader', () => {
  it('uses the broadcast bar for VALORANT only', () => {
    expect(GAME_SLUGS.filter(usesBroadcast)).toEqual(['valorant']);
    expect(usesBroadcast('not-a-game')).toBe(false);
    show('/league-of-legends/schedule');
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByText(`${GAMES['league-of-legends'].shortName} Hub`)).toBeInTheDocument();
  });

  it.each([
    ['/valorant/varsity', 'Overview'],
    ['/valorant/schedule', 'Schedule'],
    ['/valorant/seasons/2025-26/schedule', 'Schedule'],
    ['/valorant/seasons/2025-26/standings', 'Standings'],
    ['/valorant/teams/midwood', 'Teams & Rosters'],
    ['/archives', 'Archives'],
    ['/archives/valorant', 'Archives'],
  ])('%s marks %s as the current page', (path, label) => {
    show(path);
    const links = within(screen.getByRole('navigation', { name: 'Valorant pages' })).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual(['Overview', 'Schedule', 'Standings', 'Teams & Rosters', 'Archives']);
    expect(links.filter((a) => a.hasAttribute('aria-current')).map((a) => a.textContent)).toEqual([label]);
  });

  it.each(['/archives/league-of-legends', '/archives/unknown', '/', '/news'])('shows no bar on %s', (path) => {
    expect(show(path).container).toBeEmptyDOMElement();
  });
});

describe('getArchiveGame', () => {
  it('reads the game out of an archive address', () => {
    expect(getArchiveGame('/archives')).toBe('valorant');
    expect(getArchiveGame('/archives/tetris')).toBe('tetris');
    expect(getArchiveGame('/archives/nope')).toBeNull();
    expect(getArchiveGame('/valorant')).toBeNull();
  });
});
