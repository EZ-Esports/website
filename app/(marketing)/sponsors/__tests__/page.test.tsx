import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  findLocalSponsorLogo,
  normalizeSponsorName,
  resolveSponsorLogo,
} from '@/app/lib/sponsor-logos';
import SponsorLogo from '../SponsorLogo';

const queries = vi.hoisted(() => ({
  getCachedSponsors: vi.fn(),
  getSeasonsWithGames: vi.fn(),
}));
vi.mock('@/app/lib/db/queries', () => queries);

const { default: SponsorsPage, metadata } = await import('../page');
const { summarizeSeasons, currentSchoolYearStart } = await import('../impact-stats');
const { PHOTOS } = await import('../photos');
const { PHOTO_FILES, PHOTO_WIDTHS } = await import('../photo-files');

// One season row per game per school year, as the real table stores them:
// three games over four finished years is twelve rows but four school years,
// plus the 2026-27 year still in progress (one game so far), which isn't counted.
const SEASON_ROWS = [
  ...['2023-24', '2024-25', '2022-23', '2025-26'].flatMap((name) =>
    ['valorant', 'league-of-legends', 'team-fight-tactics'].map((gameId) => ({ id: `${gameId}-${name}`, name, gameId })),
  ),
  { id: 'valorant-2026-27', name: '2026-27', gameId: 'valorant' },
];
const NOW = new Date('2026-12-21T12:00:00Z');
const LIVE_SPONSORS = ['Nike', 'Roc Nation', 'Gen.G', 'ByteDance'].map((name, i) => ({
  id: `sp-${i}`,
  name,
  logoUrl: null,
}));

const renderPage = async () => renderToStaticMarkup(await SponsorsPage());

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  queries.getCachedSponsors.mockResolvedValue(LIVE_SPONSORS);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  queries.getSeasonsWithGames.mockResolvedValue(SEASON_ROWS);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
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
    // The hero's two buttons are plain in-page links; the browser's own
    // smooth scrolling (scroll-smooth on <html>) does the glide.
    expect(html).toContain('Become a sponsor');
    expect(html).toContain('href="#tiers"');
    expect(html).toContain('See your impact');
    expect(html).toContain('href="#your-impact"');
    // The marker sits at the top of the impact + spotlight wrapper, moving down on short desktops.
    expect(html).toMatch(/<div class="relative"><span id="your-impact" class="[^"]*scroll-mt-\[89px\] lg:top-\[max\(0px,calc\(100%-100vh\+89px\)\)\]"/);
    expect(html.indexOf('id="your-impact"')).toBeLessThan(html.indexOf('id="impact"'));
    expect(html).toMatch(/<section id="tiers"[^>]*class="[^"]*scroll-mt-\[89px\]/);
    expect(html).not.toMatch(/tabindex="-1"/i);
    expect(html).not.toContain('Ways to support');
    expect(html).not.toContain('sign-ups, week one');
  });

  it('counts completed school years, not season rows', () => {
    expect(summarizeSeasons(SEASON_ROWS, NOW)).toEqual({ completedYears: 4, firstYear: '2022-23' });
    expect(summarizeSeasons([], NOW)).toEqual({ completedYears: 0, firstYear: null });
    // School years roll over on 1 July.
    expect(currentSchoolYearStart(new Date(2026, 5, 30))).toBe(2025);
    expect(currentSchoolYearStart(new Date(2026, 6, 1))).toBe(2026);
    expect(summarizeSeasons(SEASON_ROWS, new Date(2027, 6, 2)).completedYears).toBe(5);
  });

  it('shows the About page figures and completed school years in the impact band', async () => {
    const html = await renderPage();
    for (const [value, label] of [
      ['40+', 'Schools'],
      ['1,000+', 'Students'],
      ['6', 'Game titles offered'],
      ['4', 'School years'],
    ]) {
      expect(html).toContain(label);
      expect(html).toContain(`<span class="sr-only">${value}</span>`);
    }
    expect(html).toContain('Of league play completed, since 2022-23');
    expect(html).not.toContain('Member schools');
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
    expect(html).toMatch(/What you&#x27;ll be <span[^>]*>funding/);
    expect(html).toContain('Tournament naming rights');
    expect(html).toContain('mailto:info@ezesports.org?subject=Sponsoring%20EZ%20Esports');
    expect(html).toContain('href="/contact"');
    expect(html).not.toMatch(/\$\d/);
  });

  it('keeps the funding cards static: no links, numbers or calls to action', async () => {
    const html = await renderPage();
    const fund = html.slice(html.indexOf('id="fund"'), html.indexOf('id="tiers"'));
    expect(fund).toMatch(/What you&#x27;ll be <span[^>]*>funding/);
    expect(fund).not.toContain('<a ');
    expect(fund).not.toMatch(/Ask about this|Email us about this|hover:/);
    expect(fund).not.toMatch(/>0[123]</);
    // The photos carry real alt text now that they aren't inside links.
    expect(fund).toContain('alt="Students crowding around a monitor to watch a Valorant round"');
  });

  it('removes Talk to us and the closing band follows the tiers section', async () => {
    const html = await renderPage();
    expect(html).not.toContain('Talk to us');
    const afterTiers = html.slice(html.indexOf('id="tiers"'));
    expect(afterTiers.indexOf('closing-heading')).toBeGreaterThan(0);
    expect(afterTiers.slice(0, afterTiers.indexOf('closing-heading'))).not.toMatch(/<section[^>]*id="/);
  });

  it('shows at most eight pre-sized local photos, with no transformations and nothing from Supabase', async () => {
    const html = await renderPage();
    expect(html).not.toMatch(/supabase\.co/);
    expect(html).not.toMatch(/\/_next\/image\?url=%2Fimages%2F(gallery|sponsors)/);
    expect(html).not.toMatch(/\/images\/gallery\//);
    const slugs = new Set([...html.matchAll(/\/images\/sponsors\/photos\/([a-z-]+)-(?:640|1280)\.webp/g)].map((m) => m[1]));
    expect(slugs.size).toBe(Object.keys(PHOTOS).length);
    expect(slugs.size).toBeLessThanOrEqual(8);
    const tags = html.match(/<img[^>]*\/images\/sponsors\/photos\/[^>]*>/g) ?? [];
    expect(tags).toHaveLength(8);
    for (const tag of tags) {
      expect(tag).toContain('loading="lazy"');
      // next/image builds the srcset; the loader points every entry at a pre-sized file.
      const [, list] = tag.match(/srcset="([^"]*)"/i) ?? [];
      expect(list, tag).toBeTruthy();
      for (const entry of list.split(', ')) {
        expect(entry).toMatch(/^\/images\/sponsors\/photos\/[a-z-]+-(640|1280)\.webp \d+w$/);
      }
      // Small widths get the 640 file, so phones at DPR 1 download it.
      expect(list).toMatch(/-640\.webp 640w/);
      expect(tag).toMatch(/sizes="/);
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

  it('gives every photo and logo <Image> on the page a loader or unoptimized (only the hero wordmark is exempt)', () => {
    const dir = resolve(process.cwd(), 'app/(marketing)/sponsors');
    const sources = readdirSync(dir).filter((f) => f.endsWith('.tsx'));
    let checked = 0;
    for (const file of sources) {
      const source = readFileSync(join(dir, file), 'utf8');
      for (const tag of source.match(/<Image\b[\s\S]*?\/>/g) ?? []) {
        if (tag.includes('/images/logos/wordmark.png')) continue;
        checked += 1;
        expect(tag, `${file}: ${tag.slice(0, 80)}`).toMatch(/\bunoptimized\b|\bloader=\{/);
      }
      // No hand-written <img> and no optimizer URLs in these sources.
      expect(source, file).not.toMatch(/<img\b|\/_next\/image/);
    }
    expect(checked).toBeGreaterThanOrEqual(3);
  });

  it('server-renders every section visible, so nothing waits on JavaScript', async () => {
    const html = await renderPage();
    expect(html).not.toMatch(/opacity:\s*0/);
    expect(html).not.toMatch(/class="[^"]*\bopacity-0\b/);
  });

  it('keeps the reach figures valid: one div between the dl and each dt/dd', async () => {
    const html = await renderPage();
    const reach = html.slice(html.indexOf('id="reach"'), html.indexOf('id="fund"'));
    const dl = reach.slice(reach.indexOf('<dl'), reach.indexOf('</dl>'));
    for (const item of dl.split('<div').slice(1)) {
      expect(item).toMatch(/^[^>]*><dt/);
    }
  });

  it.each(['getCachedSponsors', 'getSeasonsWithGames'] as const)(
    'lets a failed %s read escape at runtime, so the last good page stays cached',
    async (query) => {
      queries[query].mockRejectedValue(new Error('db down'));
      await expect(renderPage()).rejects.toThrow('db down');
    },
  );

  it('keeps the published figures and drops school years when a build has no database', async () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    queries.getCachedSponsors.mockRejectedValue(new Error('db down'));
    queries.getSeasonsWithGames.mockRejectedValue(new Error('db down'));

    const html = await renderPage();
    expect(html).toContain('Partner announcements coming soon.');
    expect(html).not.toContain('Join others in supporting EZ Esports');
    expect(html).toContain('<span class="sr-only">40+</span>');
    expect(html).toContain('<span class="sr-only">1,000+</span>');
    expect(html).not.toContain('School years');
    // Game titles come from the site's own list, not the database.
    expect(html).toContain('Game titles offered');
    expect(html).toMatch(/What you&#x27;ll be <span[^>]*>funding/);
  });
});
