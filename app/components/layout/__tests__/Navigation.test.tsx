// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const route = vi.hoisted(() => ({ pathname: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => route.pathname }));

import Navigation from '../Navigation';

afterEach(() => {
  cleanup();
  route.pathname = '/';
});

const supportTab = () => screen.getByRole('link', { name: 'Support Us' });

describe('Navigation', () => {
  it('has two menus and direct Support Us and Contact links', () => {
    render(<Navigation />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Competition', 'About']);
    expect(supportTab()).toHaveAttribute('href', '/sponsors');
  });

  it('lists only the shown games and Past Seasons in the Competition menu', async () => {
    render(<Navigation />);
    await userEvent.click(screen.getByRole('button', { name: 'Competition' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.getAttribute('href'))).toEqual([
      '/valorant',
      '/team-fight-tactics',
      '/league-of-legends',
      '/archives',
    ]);
  });

  it('announces the current page on its menu item', async () => {
    route.pathname = '/about';
    render(<Navigation />);
    await userEvent.click(screen.getByRole('button', { name: 'About' }));
    expect(screen.getByRole('menuitem', { name: /About the League\s*\(current page\)/ })).toBeInTheDocument();
    expect(screen.getAllByRole('menuitem').map((item) => item.getAttribute('href'))).toEqual([
      '/about',
      '/leadership',
      '/careers',
    ]);
  });

  it('lists Careers in the About menu', async () => {
    render(<Navigation />);
    await userEvent.click(screen.getByRole('button', { name: 'About' }));
    expect(screen.getByRole('menuitem', { name: 'Careers' })).toHaveAttribute('href', '/careers');
  });

  it('highlights About on a careers subpage', () => {
    route.pathname = '/careers/apply/general';
    render(<Navigation />);
    expect(screen.getByRole('button', { name: 'About' }).className).toContain('bg-accent/10');
  });

  it.each(['/archives', '/archives/valorant', '/archives/tetris'])('highlights Competition on %s', async (path) => {
    route.pathname = path;
    render(<Navigation />);
    const competition = screen.getByRole('button', { name: 'Competition' });
    expect(competition).toHaveClass('text-accent');
    await userEvent.click(competition);
    expect(screen.getByRole('menuitem', { name: /Past Seasons\s*\(current page\)/ })).toBeInTheDocument();
  });

  it('marks Support Us as current only on /sponsors', () => {
    const { rerender } = render(<Navigation />);
    expect(supportTab()).not.toHaveAttribute('aria-current');

    route.pathname = '/sponsors';
    rerender(<Navigation />);
    expect(supportTab()).toHaveAttribute('aria-current', 'page');
  });

  it('turns a tab pink on hover and keyboard focus, and keeps it pink while selected', async () => {
    render(<Navigation />);
    const about = screen.getByRole('button', { name: 'About' });
    for (const tab of [about, supportTab()]) {
      expect(tab).toHaveClass('text-white', 'hover:text-accent', 'focus-visible:text-accent');
    }

    await userEvent.click(about);
    expect(about).toHaveClass('text-accent');
    expect(about).not.toHaveClass('text-white');
  });

  it('keeps the current section tab pink', () => {
    route.pathname = '/sponsors';
    render(<Navigation />);
    expect(supportTab()).toHaveClass('text-accent');
    expect(supportTab()).not.toHaveClass('text-white');
    expect(screen.getByRole('button', { name: 'About' })).toHaveClass('text-white');
  });

  it('marks the Contact tab as current only on /contact', () => {
    const { rerender } = render(<Navigation />);
    const contact = () => screen.getByRole('link', { name: 'Contact' });
    expect(contact()).toHaveAttribute('href', '/contact');
    expect(contact()).not.toHaveAttribute('aria-current');

    route.pathname = '/contact';
    rerender(<Navigation />);
    expect(contact()).toHaveAttribute('aria-current', 'page');
    expect(supportTab()).not.toHaveAttribute('aria-current');
  });

  it('calls onNavigate when the Support Us link is pressed, so the mobile drawer closes', async () => {
    const onNavigate = vi.fn();
    render(<Navigation onNavigate={onNavigate} />);
    await userEvent.click(supportTab());
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });
});
