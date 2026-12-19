# spec-075: Contact Page

- **Spec ID:** spec-075
- **Title:** Public `/contact` page with a topic picker
- **Status:** Implemented, unmerged. No migration.
- **PR / Commit:** -
- **Date:** 2026-12-19
- **Scope:** `app/(marketing)/contact/`, `app/components/layout/Navigation.tsx`, `app/lib/constants.ts`, `app/sitemap.ts`. Extends the nav from [spec-068](spec-068-nav-bar-rework.md) and the footer from [spec-074](spec-074-footer-columns.md).

## Context

The site had no contact page; the email address and social links were scattered across other pages.

## Decisions

- A "What are you reaching out about?" radio group (join the league, staff, sponsorship, press, something else) routes each topic to the existing page that handles it (`/apply`, `/careers`, `/sponsors`) or to a pre-filled `mailto:` link. Topics live in `contact/topics.ts`.
- Direct channels below it: info@ezesports.org (with a copy button for visitors without a mail app), Discord, Instagram and LinkedIn, the last three read from `SOCIAL_LINKS`.
- Student questions point to a Discord ticket (`#open-a-ticket`), as the Student Handbook does.
- No photo hero, so `/contact` is not in `HERO_ROUTES` and keeps the solid header.
- "Contact" is a top-level nav tab after Support EZE, and a footer link under Get Involved.

## Invariants & Boundaries

- No form backend, email service or database table: everything is a link.
- Only publish channels the organization already uses, and promise no response time.

## Open question

The handbook PDF lists `ezesportsleague@gmail.com`, while the website uses `info@ezesports.org`. The page follows the website; confirm which is current.

## Verification

- `npm test` (includes `app/(marketing)/contact/__tests__/page.test.tsx`), `npm run lint`, `npm run build`.
- View `/contact` and the header at 375px, 768px and 1280px.
