import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  findLocalSponsorLogo,
  normalizeSponsorName,
  resolveSponsorLogo,
} from '@/app/lib/sponsor-logos';
import SponsorLogo from '../SponsorLogo';

const queries = vi.hoisted(() => ({
  getCachedSponsors: vi.fn(),
  getCachedSchools: vi.fn(),
  getCachedPlayers: vi.fn(),
  getSeasonsWithGames: vi.fn(),
}));
vi.mock('@/app/lib/db/queries', () => queries);

const { default: SponsorsPage, metadata } = await import('../page');

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `row-${i}` }));
const LIVE_SPONSORS = ['Nike', 'Roc Nation', 'Gen.G', 'ByteDance'].map((name, i) => ({
  id: `sp-${i}`,
  name,
  logoUrl: null,
}));

const renderPage = async () => renderToStaticMarkup(await SponsorsPage());

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  queries.getCachedSponsors.mockResolvedValue(LIVE_SPONSORS);
  queries.getCachedSchools.mockResolvedValue(rows(37));
  queries.getCachedPlayers.mockResolvedValue(rows(812));
  queries.getSeasonsWithGames.mockResolvedValue(rows(14));
});

describe('sponsor logo fallback', () => {
  it('normalizes names to letters and digits', () => {
    expect(normalizeSponsorName('Gen.G')).toBe('geng');
    expect(normalizeSponsorName(' Roc  Nation ')).toBe('rocnation');
    expect(normalizeSponsorName('BYTEDANCE')).toBe('bytedance');
  });

  it('has a bundled logo for each current sponsor, and the file exists', () => {
    for (const { name } of LIVE_SPONSORS) {
      const logo = findLocalSponsorLogo(name);
      expect(logo, name).not.toBeNull();
      expect(existsSync(resolve(process.cwd(), 'public', logo!.src.slice(1))), logo!.src).toBe(true);
    }
  });

  it('keeps bundled SVGs free of scripts and fixed fills so they tint cleanly', () => {
    for (const file of ['nike.svg', 'bytedance.svg', 'gen-g.svg']) {
      const svg = readFileSync(resolve(process.cwd(), 'public/images/sponsors', file), 'utf8');
      expect(svg, file).not.toMatch(/<script|<image|fill="#|href=/i);
    }
  });

  it('prefers an uploaded logo, then a bundled one, then text', () => {
    expect(resolveSponsorLogo({ name: 'Nike', logoUrl: 'https://cdn.example/nike.png' })).toEqual({
      kind: 'uploaded',
      src: 'https://cdn.example/nike.png',
    });
    expect(resolveSponsorLogo({ name: 'nike', logoUrl: '  ' })).toMatchObject({
      kind: 'local',
      src: '/images/sponsors/nike.svg',
    });
    expect(resolveSponsorLogo({ name: 'Acme Gaming', logoUrl: null })).toEqual({ kind: 'text' });
  });

  it('renders each form with the sponsor name once for assistive tech', () => {
    const local = renderToStaticMarkup(<SponsorLogo name="Gen.G" logoUrl={null} />);
    expect(local).toContain('role="img"');
    expect(local).toContain('aria-label="Gen.G logo"');
    expect(local).toContain('/images/sponsors/gen-g.svg');

    const uploaded = renderToStaticMarkup(<SponsorLogo name="Gen.G" logoUrl="/uploads/geng.png" />);
    expect(uploaded).toContain('alt="Gen.G logo"');
    expect(uploaded).not.toContain('/images/sponsors/gen-g.svg');

    expect(renderToStaticMarkup(<SponsorLogo name="Acme Gaming" logoUrl={null} />)).toContain('>Acme Gaming<');
  });
});

describe('Sponsors page', () => {
  it('describes the page in its metadata', () => {
    expect(metadata.title).toBe('Sponsors & Partners | EZ Esports');
    expect(metadata.description).toMatch(/Support EZ Esports/);
  });

  it('keeps the landing: one h1, the wordmark and the marquee of bundled logos', async () => {
    const html = await renderPage();
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toMatch(/Reach &amp; Inspire/);
    expect(html).toContain('wordmark.png');
    expect(html).toContain('Join others in supporting EZ Esports');
    for (const file of ['nike.svg', 'roc-nation.png', 'gen-g.svg', 'bytedance.svg']) {
      expect(html).toContain(`/images/sponsors/${file}`);
    }
    expect(html).toContain('href="#support"');
  });

  it('shows live league counts in the impact band', async () => {
    const html = await renderPage();
    for (const [value, label] of [
      ['37', 'Member schools'],
      ['812', 'Student players'],
      ['6', 'Game titles'],
      ['14', 'Seasons played'],
    ]) {
      expect(html).toContain(label);
      expect(html).toContain(`<span class="sr-only">${value}</span>`);
    }
  });

  it('builds every section, and the closing call to action offers email and /contact', async () => {
    const html = await renderPage();
    for (const id of ['impact', 'students', 'reach', 'support', 'tiers']) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain('Fund something specific');
    expect(html).toContain('Tournament naming rights');
    expect(html).toContain('mailto:info@ezesports.org?subject=Sponsoring%20EZ%20Esports');
    expect(html).toContain('href="/contact"');
    expect(html).not.toMatch(/\$\d/);
  });

  it('falls back to published figures and drops seasons when the database is down', async () => {
    queries.getCachedSponsors.mockRejectedValue(new Error('db down'));
    queries.getCachedSchools.mockRejectedValue(new Error('db down'));
    queries.getCachedPlayers.mockRejectedValue(new Error('db down'));
    queries.getSeasonsWithGames.mockRejectedValue(new Error('db down'));

    const html = await renderPage();
    expect(html).toContain('Partner announcements coming soon.');
    expect(html).not.toContain('Join others in supporting EZ Esports');
    expect(html).toContain('<span class="sr-only">40+</span>');
    expect(html).toContain('<span class="sr-only">1K+</span>');
    expect(html).not.toContain('Seasons played');
    expect(html).toContain('Fund something specific');
  });
});
