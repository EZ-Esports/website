# spec-075: Contact Page

- **Spec ID:** spec-075
- **Title:** Public `/contact` page with a topic picker
- **Status:** Merged 2026-12-19 (PR #370). No migration.
- **PR / Commit:** -
- **Date:** 2026-12-19
- **Scope:** `app/(marketing)/contact/`, `app/components/layout/Navigation.tsx`, `app/lib/constants.ts`, `app/sitemap.ts`. Extends the nav from [spec-068](spec-068-nav-bar-rework.md) and the footer from [spec-074](spec-074-footer-columns.md).

## Context

The site had no contact page; the email address and social links were scattered across other pages.

## Decisions

- A "What are you reaching out about?" radio group (join the league, staff, sponsorship, press, something else) routes each topic to the existing page that handles it (`/apply`, `/careers`, `/sponsors`) or to a pre-filled `mailto:` link. Topics live in `contact/topics.ts`.
- Direct channels below it: info@ezesports.org (with a copy button for visitors without a mail app), Discord, Instagram and LinkedIn, the last three read from `SOCIAL_LINKS`.
- Student questions point to a Discord ticket (`#open-a-ticket`), as the Student Handbook does.
- No photo hero, so `/contact` is not in `HERO_ROUTES` and keeps the solid header. (Superseded by [spec-076](spec-076-contact-landing.md): the page now opens with a landing and is a hero route.)
- "Contact" is a top-level nav tab after Support EZE, and a footer link under Get Involved.

### Visual design (superseded by [spec-076](spec-076-contact-landing.md) for the hero, intro and channels layout)

- Built to match the sibling marketing pages (`/sponsors`, `/careers`): `Eyebrow` + uppercase black `h1` with the accent word in pink, `rounded-lg`/`rounded-2xl` cards on `border-line`, and flat brand pink (`--accent`) only for emphasis and state. No indigo `--accent-secondary`, gradients, glows or textures. The only page-specific CSS is the `contact-*` motion block in `globals.css` (two keyframes).
- The intro line stays on one line from `md` up (`md:whitespace-nowrap`); on phones it may wrap, but "reach us directly" is `whitespace-nowrap` so the link never breaks apart. It jumps to the `#direct` heading.
- **Picker:** a React Aria `RadioGroup`. Selected tiles use the site's active style (`border-accent`, `bg-accent/10`, pink label). A pink edge bar slides in on hover (with a 4px nudge right) and stays on the selected tile. Each tile shows its number from `sm` up. Arrow keys work as usual; number keys `1`-`5` jump to a topic **only while focus is inside the picker** (WCAG 2.1.4) and move focus with the selection. A screen-reader-only hint describes the keys; there is no visible hint.
- **Result panel:** a solid pink top rule over a faint track (it replaced a pink-to-indigo gradient). On each topic change the rule redraws left to right (`contact-draw`), then the title/description and the actions rise in, staggered (`contact-rise`). The title and description sit in a stable `aria-live` region and only its keyed child swaps, so each change is announced once; focus never moves.
- **Direct channels:** channel cards use the Careers perk-card treatment (icon in an `accent/15` chip). On hover a flat pink fill slides up behind the content, text and icon flip to `--on-accent` for contrast, the icon tilts and the arrow nudges. The email address draws a pink underline in from the left on hover and keyboard focus. External links use SVG arrow icons, since the `↗` character renders as a colour emoji on Windows.
- **Motion:** the header, picker and channels section rise in, lightly staggered, on first load. Everything is transform/opacity only (no layout shift). Under `prefers-reduced-motion: reduce` the keyframe animations are switched off outright (not just shortened, so delays never hide content) and the global rule collapses transitions.

## Invariants & Boundaries

- No form backend, email service or database table: everything is a link.
- Only publish channels the organization already uses, and promise no response time.

## Open question

The handbook PDF lists `ezesportsleague@gmail.com`, while the website uses `info@ezesports.org`. The page follows the website; confirm which is current.

## Verification

- `npm test` (includes `app/(marketing)/contact/__tests__/page.test.tsx`: routing, arrow and number-key selection, number keys ignored outside the picker, the live region, mailto encoding, copy button), `npm run lint`, `npm run build`.
- View `/contact` and the header at 375px, 768px, 1024px and 1280px next to `/sponsors`; confirm the intro line is one line from 768px up; switch topics by click, arrows and number keys.
