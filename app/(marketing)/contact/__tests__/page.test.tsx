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
    await userEvent.tab();
    expect(screen.getByRole('radio', { name: /Join the league/ })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: /Join the staff/ })).toBeChecked();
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
