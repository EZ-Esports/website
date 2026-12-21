import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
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
  getCachedStudentPlayerCount: vi.fn(),
  getSeasonsWithGames: vi.fn(),
}));
vi.mock('@/app/lib/db/queries', () => queries);

const { default: SponsorsPage, metadata } = await import('../page');
const { summarizeSchoolYears } = await import('../impact-stats');
const { PHOTOS } = await import('../photos');
const { PHOTO_FILES, PHOTO_WIDTHS } = await import('../photo-files');

const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `row-${i}` }));
// One season row per game per school year, as the real table stores them:
// three games over four years is twelve rows but four school years.
const SEASON_ROWS = ['2023-24', '2024-25', '2022-23', '2025-26'].flatMap((name) =>
  ['valorant', 'league-of-legends', 'team-fight-tactics'].map((game) => ({ id: `${game}-${name}`, name })),
);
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
  queries.getCachedStudentPlayerCount.mockResolvedValue(812);
  queries.getSeasonsWithGames.mockResolvedValue(SEASON_ROWS);
});

describe('sponsor logo fallback', () => {
  it('normalizes names to letters and digits', () => {
    expect(normalizeSponsorName('Gen.G')).toBe('geng');
    expect(normalizeSponsorName(' Roc  Nation ')).toBe('rocnation');
    expect(normalizeSponsorName('BYTEDANCE')).toBe('bytedance');
    expect(normalizeSponsorName('Nestlé Café')).toBe('nestlecafe');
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
    // The hero's two buttons glide down the page instead of opening email.
    expect(html).toContain('Become a sponsor');
    expect(html).toContain('href="#tiers"');
    expect(html).toContain('See your impact');
    expect(html).toContain('href="#impact"');
    expect(html).not.toContain('Ways to support');
  });

  it('counts school years, not one season row per game', () => {
    expect(summarizeSchoolYears(SEASON_ROWS)).toEqual({ count: 4, first: '2022-23' });
    expect(summarizeSchoolYears([])).toEqual({ count: 0, first: null });
  });

  it('shows live league counts in the impact band', async () => {
    const html = await renderPage();
    for (const [value, label] of [
      ['37', 'Member schools'],
      ['812', 'Student players'],
      ['6', 'Game titles offered'],
      ['4', 'School years'],
    ]) {
      expect(html).toContain(label);
      expect(html).toContain(`<span class="sr-only">${value}</span>`);
    }
    expect(html).toContain('Of league play, since 2022-23');
  });

  it('announces the tier marks as text and hides the marquee repeats', async () => {
    const html = await renderPage();
    expect(html).toContain('<span class="sr-only">Included</span>');
    expect(html).toContain('<span class="sr-only">Not included</span>');
    expect(html).not.toContain('aria-label="Included"');
    // Four sponsors padded to 32 tiles: only the first four are announced.
    expect(html.match(/role="img" aria-label="[^"]+ logo"/g)).toHaveLength(32);
    expect(html.match(/<div aria-hidden="true" class="flex h-12 /g)).toHaveLength(28);
    expect(html.match(/<div class="flex h-12 /g)).toHaveLength(4);
  });

  it('builds every section, and the closing call to action offers email and /contact', async () => {
    const html = await renderPage();
    for (const id of ['impact', 'students', 'reach', 'fund', 'tiers']) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toMatch(/Fund something <span[^>]*>specific/);
    expect(html).toContain('Tournament naming rights');
    expect(html).toContain('mailto:info@ezesports.org?subject=Sponsoring%20EZ%20Esports');
    expect(html).toContain('href="/contact"');
    expect(html).not.toMatch(/\$\d/);
  });

  it('opens an email about each opportunity card', async () => {
    const html = await renderPage();
    expect(html).toContain('mailto:info@ezesports.org?subject=Sponsoring%20EZ%20Esports%3A%20Power%20the%20broadcast');
    expect(html).toContain('mailto:info@ezesports.org?subject=Sponsoring%20EZ%20Esports%3A%20Host%20a%20tournament%20day');
  });

  it('shows at most eight pre-sized local photos, with no transformations and nothing from Supabase', async () => {
    const html = await renderPage();
    expect(html).not.toMatch(/supabase\.co/);
    expect(html).not.toMatch(/\/_next\/image\?url=%2Fimages%2F(gallery|sponsors)/);
    expect(html).not.toMatch(/\/images\/gallery\//);
    const slugs = new Set([...html.matchAll(/src="\/images\/sponsors\/photos\/([a-z-]+)-(?:640|1280)\.webp"/g)].map((m) => m[1]));
    expect(slugs.size).toBe(Object.keys(PHOTOS).length);
    expect(slugs.size).toBeLessThanOrEqual(8);
    for (const tag of html.match(/<img[^>]*\/images\/sponsors\/photos\/[^>]*>/g) ?? []) {
      expect(tag).toContain('loading="lazy"');
      expect(tag).not.toContain('srcSet');
    }
  });

  it('ships every derivative the page can ask for, each within the 150 KB budget', () => {
    for (const { slug } of PHOTO_FILES) {
      for (const width of PHOTO_WIDTHS) {
        const file = resolve(process.cwd(), 'public/images/sponsors/photos', `${slug}-${width}.webp`);
        expect(existsSync(file), file).toBe(true);
        expect(statSync(file).size, file).toBeLessThanOrEqual(150 * 1024);
      }
    }
  });

  it('marks every photo and logo <Image> on the page unoptimized (only the hero wordmark is exempt)', () => {
    const dir = resolve(process.cwd(), 'app/(marketing)/sponsors');
    const sources = readdirSync(dir).filter((f) => f.endsWith('.tsx'));
    let checked = 0;
    for (const file of sources) {
      const source = readFileSync(join(dir, file), 'utf8');
      for (const tag of source.match(/<Image\b[\s\S]*?\/>/g) ?? []) {
        if (tag.includes('/images/logos/wordmark.png')) continue;
        checked += 1;
        expect(tag, `${file}: ${tag.slice(0, 80)}`).toMatch(/\bunoptimized\b/);
      }
    }
    expect(checked).toBeGreaterThanOrEqual(3);
  });

  it('falls back to published figures and drops seasons when the database is down', async () => {
    queries.getCachedSponsors.mockRejectedValue(new Error('db down'));
    queries.getCachedSchools.mockRejectedValue(new Error('db down'));
    queries.getCachedStudentPlayerCount.mockRejectedValue(new Error('db down'));
    queries.getSeasonsWithGames.mockRejectedValue(new Error('db down'));

    const html = await renderPage();
    expect(html).toContain('Partner announcements coming soon.');
    expect(html).not.toContain('Join others in supporting EZ Esports');
    expect(html).toContain('<span class="sr-only">40+</span>');
    expect(html).toContain('<span class="sr-only">1K+</span>');
    expect(html).not.toContain('School years');
    expect(html).toMatch(/Fund something <span[^>]*>specific/);
  });
});
