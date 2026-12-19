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
    expect(href('Email us instead')).toContain('mailto:info@ezesports.org?subject=Joining%20the%20league');
  });

  it('routes each topic to its destination', async () => {
    render(<ContactPage />);

    await userEvent.click(screen.getByRole('radio', { name: /Join the staff/ }));
    expect(href('See open roles')).toBe('/careers');
    expect(href('Open application')).toBe('/careers/apply/general');

    await userEvent.click(screen.getByRole('radio', { name: /Sponsorship/ }));
    expect(href('See sponsor tiers')).toBe('/sponsors');
    expect(href('Write the email')).toContain('subject=Sponsorship%20inquiry');
    expect(screen.queryByRole('link', { name: 'Apply to Play' })).not.toBeInTheDocument();
  });

  it('can be picked with the keyboard', async () => {
    render(<ContactPage />);
    // The hero's "reach us directly" link comes first, then the picker.
    await userEvent.tab();
    expect(screen.getByRole('link', { name: 'reach us directly' })).toHaveAttribute('href', '#direct');
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: /Join the league/ })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: /Join the staff/ })).toBeChecked();
  });

  it('jumps to a topic with its number key while the picker has focus', async () => {
    render(<ContactPage />);
    screen.getByRole('radio', { name: /Join the league/ }).focus();
    await userEvent.keyboard('4');
    const press = screen.getByRole('radio', { name: /Press & media/ });
    expect(press).toBeChecked();
    expect(press).toHaveFocus();
    expect(screen.getByRole('heading', { level: 2, name: 'Cover the league' })).toBeInTheDocument();
    expect(href('Write the email')).toContain('subject=Press%20inquiry');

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
    const heading = screen.getByRole('heading', { level: 2, name: 'Ask us anything' });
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
    expect(await navigator.clipboard.readText()).toBe('info@ezesports.org');
  });

  it('says so when copying fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'));
    render(<ContactPage />);
    await user.click(screen.getByRole('button', { name: 'Copy address' }));
    expect(screen.getByRole('status')).toHaveTextContent('Copy failed.');
  });

  it('encodes spaces and line breaks in the mail link', () => {
    expect(mailtoHref({ subject: 'A & B', prompts: ['My name'] })).toBe(
      'mailto:info@ezesports.org?subject=A%20%26%20B&body=Hi%20EZ%20Esports%2C%0D%0A%0D%0AMy%20name%3A%20',
    );
  });
});
