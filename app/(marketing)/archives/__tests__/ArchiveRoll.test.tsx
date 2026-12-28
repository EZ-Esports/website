// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import ArchiveRoll from '../_broadcast/ArchiveRoll';

const season = (name: string, extra: object = {}) =>
  ({
    id: name, name, isActive: false, outcomesPublic: true, matchCount: 12,
    champion: null, championSchool: null, championSlug: null, championLogoUrl: null, ...extra,
  }) as Parameters<typeof ArchiveRoll>[0]['seasons'][number];
const champion = (school: string) => ({ champion: school, championSchool: school, championSlug: school.toLowerCase(), championLogoUrl: `https://x/${school}.png` });
const rowOf = (name: string) => within(screen.getByRole('heading', { name, level: 2 }).closest('li')!);
afterEach(cleanup);

describe('ArchiveRoll', () => {
  it('lists each season with its champion, match count and links', () => {
    const { container } = render(
      <ArchiveRoll game="valorant" seasons={[season('2026-27', { isActive: true }), season('2025-26', champion('Midwood')), season('2024-25', { matchCount: 1 })]} />
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleName(/Archives/);

    const past = rowOf('2025-26');
    expect(past.getByRole('link', { name: 'Midwood' })).toHaveAttribute('href', '/valorant/seasons/2025-26/teams/midwood');
    expect(past.getByRole('link', { name: 'Schedule 2025-26' })).toHaveAttribute('href', '/valorant/seasons/2025-26/schedule');
    expect(past.getByRole('link', { name: 'Standings 2025-26' })).toHaveAttribute('href', '/valorant/seasons/2025-26/standings');
    expect(past.getByText('12').parentElement).toHaveTextContent('12 matches');
    expect(container.querySelector('img[src="https://x/Midwood.png"]')).toBeInTheDocument();

    expect(rowOf('2026-27').getByText('In progress')).toBeInTheDocument();
    expect(rowOf('2026-27').getByRole('link', { name: /Schedule/ })).toHaveAttribute('href', '/valorant/schedule');
    expect(rowOf('2024-25').getByText('No champion recorded')).toBeInTheDocument();
    expect(rowOf('2024-25').getByText('1').parentElement).toHaveTextContent('1 match');
  });

  it('gives an unpublished season no match count', () => {
    render(<ArchiveRoll game="valorant" seasons={[season('2026-27', { outcomesPublic: false, matchCount: 77 })]} />);
    expect(rowOf('2026-27').getByText('Not published yet')).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('77');
  });

  it('switches to every other game, also when it has no seasons', () => {
    render(<ArchiveRoll game="valorant" seasons={[]} />);
    const games = within(screen.getByRole('navigation', { name: 'Game' }));
    expect(games.getByRole('link', { name: 'Valorant' })).toHaveAttribute('aria-current', 'page');
    expect(games.getByRole('link', { name: 'League of Legends' })).toHaveAttribute('href', '/archives/league-of-legends');
    expect(screen.getByText('No archived seasons recorded for Valorant yet.')).toBeInTheDocument();
  });
});
