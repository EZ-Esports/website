// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import sitemap from '@/app/sitemap';
import ContactPage, { metadata } from '../page';
import { mailtoHref } from '../topics';

afterEach(cleanup);

const href = (name: string | RegExp) => screen.getByRole('link', { name }).getAttribute('href');

describe('Contact page', () => {
  it('has a title without the site name, which the layout appends', () => {
    expect(metadata.title).toBe('Contact');
  });

  it('is in the sitemap', () => {
    expect(sitemap().some((entry) => entry.url.endsWith('/contact'))).toBe(true);
  });

  it('starts on joining the league and links to the application', () => {
    render(<ContactPage />);
    expect(screen.getByRole('radio', { name: /Join the league/ })).toBeChecked();
    expect(href('Apply to Play')).toBe('/apply');
    expect(href('League Rules')).toBe('/rules');
    // Only Something else offers an email button.
    expect(screen.queryByRole('link', { name: /^Email us/ })).not.toBeInTheDocument();
  });

  it('routes each topic to its destination', async () => {
    render(<ContactPage />);

    await userEvent.click(screen.getByRole('radio', { name: /Join the staff/ }));
    expect(href('See open roles')).toBe('/careers');
    expect(screen.queryByRole('link', { name: 'Open application' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: /Sponsorship/ }));
    expect(href('Learn how to support us')).toBe('/sponsors');
    expect(screen.queryByRole('link', { name: 'Apply to Play' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: /Something else/ }));
    expect(href('Email us')).toContain('mailto:info@ezesports.org?subject=Question%20for%20EZ%20Esports');
  });

  it('can be picked with the keyboard', async () => {
    render(<ContactPage />);
    // Landing order: the hero's "Pick a topic" button, the email, the copy
    // button, the three channels, then the picker's checked radio.
    const order = [
      screen.getByRole('link', { name: "Find what you're looking for" }),
      screen.getByRole('link', { name: 'info@ezesports.org' }),
      screen.getByRole('button', { name: 'Copy address' }),
      screen.getByRole('link', { name: /^Discord/ }),
      screen.getByRole('link', { name: /^Instagram/ }),
      screen.getByRole('link', { name: /^LinkedIn/ }),
      screen.getByRole('radio', { name: /Join the league/ }),
    ];
    for (const element of order) {
      await userEvent.tab();
      expect(element).toHaveFocus();
    }
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: /Join the staff/ })).toBeChecked();
  });

  it('opens with one h1 and a button into the picker', () => {
    render(<ContactPage />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Get in\s*Touch/);
    expect(href("Find what you're looking for")).toBe('#topics');
    expect(document.getElementById('topics')).toContainElement(screen.getByRole('radiogroup'));
    // The direct channels keep their #direct anchor for links from elsewhere.
    expect(document.getElementById('direct')).toHaveTextContent('Reach us directly at');
  });

  it('glides from the hero button to the picker and focuses the selected topic', async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    render(<ContactPage />);
    await userEvent.click(screen.getByRole('link', { name: "Find what you're looking for" }));
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(screen.getByRole('radio', { name: /Join the league/ })).toHaveFocus();
  });

  it('opens the topic named in the URL hash', () => {
    history.replaceState(null, '', '#topic-staff');
    render(<ContactPage />);
    expect(screen.getByRole('radio', { name: /Join the staff/ })).toBeChecked();
    history.replaceState(null, '', '#');
  });

  it('jumps to a topic with its number key while the picker has focus', async () => {
    render(<ContactPage />);
    screen.getByRole('radio', { name: /Join the league/ }).focus();
    await userEvent.keyboard('4');
    const press = screen.getByRole('radio', { name: /Press & media/ });
    expect(press).toBeChecked();
    expect(press).toHaveFocus();
    expect(screen.getByRole('heading', { level: 3, name: 'Cover the league' })).toBeInTheDocument();
    expect(href('About the league')).toBe('/about');

    // Keys past the last topic, and keys with modifiers, change nothing.
    await userEvent.keyboard('9');
    await userEvent.keyboard('{Control>}1{/Control}');
    expect(press).toBeChecked();
  });

  it('ignores number keys outside the picker', async () => {
    render(<ContactPage />);
    screen.getByRole('button', { name: 'Copy address' }).focus();
    await userEvent.keyboard('3');
    expect(screen.getByRole('radio', { name: /Join the league/ })).toBeChecked();
  });

  it('announces the topic change in a live region', async () => {
    render(<ContactPage />);
    await userEvent.click(screen.getByRole('radio', { name: /Something else/ }));
    const heading = screen.getByRole('heading', { level: 3, name: 'Ask us anything' });
    expect(heading.closest('[aria-live="polite"]')).not.toBeNull();
  });

  it('lists the direct channels', () => {
    render(<ContactPage />);
    expect(href('info@ezesports.org')).toBe('mailto:info@ezesports.org');
    expect(href(/^Discord/)).toBe('https://discord.com/invite/RajSZqNyvu');
    expect(href(/^Instagram/)).toBe('https://www.instagram.com/e.z.esports/');
    expect(href(/^LinkedIn/)).toBe('https://www.linkedin.com/company/nyc-ez-esports/posts/?feedView=all');
  });

  it('copies the email address', async () => {
    const user = userEvent.setup();
    render(<ContactPage />);
    await user.click(screen.getByRole('button', { name: 'Copy address' }));
    expect(screen.getByRole('status')).toHaveTextContent('Address copied.');
    expect(screen.getByRole('button', { name: 'Copied address' })).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe('info@ezesports.org');
  });

  it('says so when copying fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'));
    render(<ContactPage />);
    await user.click(screen.getByRole('button', { name: 'Copy address' }));
    expect(screen.getByRole('status')).toHaveTextContent('Copy failed.');
    expect(screen.getByRole('button', { name: "Couldn't copy address" })).toBeInTheDocument();
  });

  it('encodes spaces and line breaks in the mail link', () => {
    expect(mailtoHref({ subject: 'A & B', prompts: ['My name'] })).toBe(
      'mailto:info@ezesports.org?subject=A%20%26%20B&body=Hi%20EZ%20Esports%2C%0D%0A%0D%0AMy%20name%3A%20',
    );
  });
});
