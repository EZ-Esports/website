# spec-077: Sponsors Support Page

- **Spec ID:** spec-077
- **Title:** `/sponsors` becomes a full "support us" page, with real sponsor logos
- **Status:** Implemented, unmerged. No migration.
- **PR / Commit:** - (branch `feat/sponsors-support-page`)
- **Date:** 2026-12-21
- **Scope:** `app/(marketing)/sponsors/page.tsx`, new `CountUp.tsx`, `SponsorLogo.tsx`, `impact-stats.ts`, `SponsorMarquee.tsx` (logo rendering only), new `app/lib/sponsor-logos.ts`, new `public/images/sponsors/*`, tests.

## Context

The page was the split landing (from spec-076's model), the marquee, and one tier table. The user asked for a richer page modelled on gsesports.org/support-gse (hero, student spotlight, "fund something specific" cards, impact numbers, closing CTA), keeping the existing landing, and for the marquee to show the real company logos. The four live sponsor rows (Nike, Roc Nation, Gen.G, ByteDance) have `logo_url` null, so the marquee printed their names as text.

## Decisions

- **Landing kept.** Same hero markup, wordmark and marquee. The only addition is a button pair under the lead: "Become a partner" (pink CutCTA, mailto) and "Ways to support" (outline CutCTA, `#support`). The mailto now carries a subject (`Sponsoring EZ Esports`).
- **Section order** (one `h1`, each section an `h2` with `aria-labelledby`): 1 landing + marquee; 2 `#impact` live stats band on `surface-sunken`; 3 `#students` spotlight (local `gallery-9.png`, the About page's founding story, the 200+ first-week sign-ups as a chip (below the photo on phones, overlapping its corner from `sm`), the mission quote, links to `/leadership` and `/about`); 4 `#reach` "Who you reach" (three checkmark lines plus the About page's four outcome figures); 5 `#support` "Fund something specific", three cards; 6 `#tiers` the existing tier table (unchanged rows, now with a `caption`, and a `TierMark` helper whose ✓/— glyph is `aria-hidden` with a visually hidden "Included"/"Not included"); 7 closing band "Keep the league free for the next school" with the email CTA and a `/contact` outline CTA.
- **No prices.** Nothing in the codebase quotes a dollar amount, so the three opportunity cards (Power the broadcast, Host a tournament day, Back the student staff) say what the money does and name the tier perk each pairs with (Broadcast overlay placement, Tournament naming rights, Brand presence at events). The cards are not links, so they have no hover state (uiux rule 6); a static pink top rule marks them.
- **Statistics** come only from figures the site already computes or publishes:
  - Member schools: `getCachedSchools().length` (active, not deleted). Fallback "40+" (About page scoreboard).
  - Student players: new `getCachedStudentPlayerCount()` in `app/lib/db/teams.ts` (exported through `queries.ts`, tag `players`): `count(distinct member_id)` over `players` where `role <> 'coach'`, so a student on several rosters counts once and coaches are excluded; one aggregate instead of selecting the whole table. Fallback "1K+" (About page).
  - Game titles offered: `GAME_SLUGS.length` (6, the same list as the homepage game showcase).
  - School years: distinct season names from `getSeasonsWithGames()` (`summarizeSchoolYears`). Seasons are stored one row per game per school year, named for the year (`2025-26`), so counting rows would overstate it; the detail line names the earliest year. No published fallback, so on failure the stat is dropped and the band shows three.
  - Credential line: founded November 2021, student-run, five boroughs (homepage Our Story, About history).
  - Outcome figures 47% first-gen, 71% Honors/IB/AP, 1/3 of staff into top-25 universities, 85% student-run: copied from the About page's "By the Numbers"; the constant's comment says to keep the two in step.
  - "Free for schools" (Apply form) backs the closing line; "zero operating budget" (About) backs the support lead.
  Each query is wrapped in its own try/catch in `impact-stats.ts`, mirroring the page's `getCachedSponsors` handling. Live values seen 2026-12-21: 30 member schools, 978 student players, 6 game titles offered, 6 school years (since 2021-22).
- **Count-up.** `CountUp` server-renders the final number (correct without JS and in tests), and counts up from zero only if the number starts off screen, the first time it scrolls 60% into view (1.4 s ease-out). Already visible on load: no reset, so no flash. Reduced motion: never animates. The animated digits are `aria-hidden`; a visually hidden copy carries the final value.
- **Logo fallback.** `resolveSponsorLogo` order: uploaded `logoUrl` (rendered as before: `next/image`, `unoptimized`, `sizes="130px"`), then a bundled logo matched by `normalizeSponsorName` (NFKD-normalized with diacritics stripped, lower-cased, letters and digits only, so "Gen.G" is `geng`, "Roc Nation" is `rocnation`), then the name as text. Bundled logos are single-colour artwork drawn as a CSS mask over `bg-current`, so they take the marquee's `text-foreground-secondary` whatever the brand's own colours (no hover change: the tiles are not interactive). Each renders as `role="img"` with `aria-label="<name> logo"`; the marquee pads the list to 32 tiles for its loop and marks every repeat after the first pass `aria-hidden`, so each sponsor is announced once. ByteDance's file is only the bar symbol, so its name is set beside it (`withName`). Per-logo `scale` evens out the row (Gen.G's mark is tall and narrow).
- **Logo files and sources** (`public/images/sponsors/`), all fetched read-only and inspected before use (no scripts, no embedded content in the SVGs):
  - `nike.svg`: simple-icons 16.41.0 `icons/nike.svg` (CC0 dataset; trademark of Nike), viewBox cropped to the swoosh.
  - `bytedance.svg`: simple-icons 16.41.0 `icons/bytedance.svg` (CC0 dataset; trademark of ByteDance), viewBox cropped.
  - `gen-g.svg`: Wikimedia Commons `File:Gen.G_Logo.svg` (public domain, text logo; trademarked). Paths kept, the gold fill and editor metadata removed.
  - `roc-nation.png`: Wikimedia Commons `File:Roc_Nation_Logo.svg` (public domain, text logo; trademarked). That SVG only wraps a 5500x1200 PNG, so the embedded PNG was extracted, trimmed, resized to 720x118 and recoloured to white with its alpha kept (15 KB), for use as a mask.
  No sponsor fell back to text.
- **Palette** stays the site's own (near-black surfaces, off-white text, `--accent` pink). No `--accent-secondary`, glass or blur.

## Invariants & Boundaries

- A sponsor row's uploaded `logoUrl` always wins over a bundled file. A new sponsor without an upload and without a bundled file shows its name as text, as before.
- No figure on the page may be one the site doesn't already compute or publish. If the About page figures change, update `AUDIENCE_FACTS` and the fallbacks in `impact-stats.ts` together.
- The live school count (30) is lower than the About page's static "40+". The About figure is static copy; reconciling the two is left as an open thread.
- No database changes. The page only reads through existing cached queries.

## Verification

- `npm run lint` (0 errors), `npx tsc --noEmit`, `npm run test`, `npm run build`.
- `app/(marketing)/sponsors/__tests__/page.test.tsx`: name normalization, a bundled file exists for each live sponsor, the SVGs carry no script/image/fixed fill, uploaded > bundled > text order, accessible names per form, one `h1`, wordmark and all four logos in the marquee, live counts in the impact band, every section id, email and `/contact` CTAs, no `$` amounts, and the DB-down fallbacks (placeholder band, 40+ / 1K+, seasons dropped).
- `app/lib/__tests__/media-gallery-sizes.test.tsx`: the `sizes="130px"` guard now reads `SponsorLogo.tsx`, which owns the `<Image>`.
- Viewed on the dev server at 1440x900 and 375x812 (production DB, read-only): logos render tinted in the marquee, no horizontal overflow, count-up runs when scrolled to and stays put when already visible, the 200+ chip sits below the photo on phones.
- Review fixes (second commit): distinct school years and distinct student players instead of row counts, relabelled stats, `next/link` for internal links, tier marks announced as text, marquee repeats hidden from assistive tech, `CountUp` on the shared `usePrefersReducedMotion` hook, diacritic-folding name normalization.
