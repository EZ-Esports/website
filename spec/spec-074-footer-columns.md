# spec-074: Footer Columns and LinkedIn

- **Spec ID:** spec-074
- **Title:** Group the footer links into labelled columns and add LinkedIn
- **Status:** Implemented, not yet merged; no migration.
- **Date:** 2026-12-19
- **Scope:** `app/components/layout/Footer.tsx`, `app/lib/constants.ts`, `app/components/ui/SocialLinks.tsx`, `app/types/index.ts`. Follows the nav tabs from [spec-068](spec-068-nav-bar-rework.md).

## Context

The footer listed all 14 links in one wrapped row with no grouping, and had no LinkedIn link.

## Decisions

- `FOOTER_COLUMNS` and `FOOTER_LEGAL_LINKS` in `app/lib/constants.ts` are the source; `FOOTER_LINKS` is derived from both.
- Columns, left to right: Who We Are (About, Leadership, News, Gallery, Sponsors), Get Involved (Apply to Play, Careers), Competition (Archives, League Rules, Student Handbook), Portals (Manager Portal, Staff Login), with Portals on the far right.
- Privacy Policy and Terms of Service sit in the bottom bar beside the copyright line.
- "Who We Are" avoids a column titled About holding a link titled About. Sponsors is folded into it rather than taking a Support EZE column.
- Layout: the wordmark and social icons on the left, `<nav aria-label="Footer">` on the right from `lg`, stacked below that; the columns are a 2x2 grid on phones. The wordmark replaces the "Powered by" line.
- Links are 44px tall on phones and 32px from `md`, to keep the footer compact.
- LinkedIn joins `SOCIAL_LINKS`.

## Invariants & Boundaries

- Every footer link belongs to exactly one column; add new ones to `FOOTER_COLUMNS` or `FOOTER_LEGAL_LINKS`, not `FOOTER_LINKS`.
- Non-goal: no new routes, and the header nav is unchanged.

## Verification

- `npm test` (includes `app/components/layout/__tests__/Footer.test.tsx`), `npm run lint`, `npx tsc --noEmit`.
- View any marketing page and `/portal/login` at mobile and desktop widths.
