// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';

import Footer from '../Footer';

afterEach(cleanup);

describe('Footer', () => {
  it('groups every footer link into its column, once', () => {
    render(<Footer />);
    const nav = screen.getByRole('navigation', { name: 'Footer' });
    const columns = within(nav)
      .getAllByRole('heading')
      .map((heading) => [
        heading.textContent,
        within(heading.parentElement!)
          .getAllByRole('link')
          .map((link) => `${link.textContent} ${link.getAttribute('href')}`),
      ]);

    expect(columns).toEqual([
      ['Who We Are', ['About /about', 'Leadership /leadership', 'News /news', 'Gallery /gallery', 'Sponsors /sponsors']],
      ['Get Involved', ['Apply to Play /apply', 'Careers /careers', 'Contact /contact']],
      ['Competition', ['Archives /archives', 'League Rules /rules', 'Student Handbook /handbook']],
      ['Legal', ['Privacy Policy /privacy', 'Terms of Service /terms']],
      ['Portals', ['Manager Portal /portal', 'Staff Login /login']],
    ]);
  });

  it('links to LinkedIn in a new tab', () => {
    render(<Footer />);
    const link = screen.getByRole('link', { name: 'LinkedIn (opens in new tab)' });
    expect(link).toHaveAttribute('href', 'https://www.linkedin.com/company/nyc-ez-esports/posts/?feedView=all');
    expect(link).toHaveAttribute('target', '_blank');
  });
});
