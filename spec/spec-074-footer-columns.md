# spec-074: Footer Columns and LinkedIn

- **Spec ID:** spec-074
- **Title:** Group the footer links into labelled columns and add LinkedIn
- **Status:** Merged 2026-12-19 (PR #368). No migration.
- **PR / Commit:** PR #368, commit `a705dbe`
- **Date:** 2026-12-19
- **Scope:** `app/components/layout/Footer.tsx`, `app/lib/constants.ts`, `app/components/ui/SocialLinks.tsx`, `app/types/index.ts`. Follows the nav tabs from [spec-068](spec-068-nav-bar-rework.md).

## Context

The footer listed all 14 links in one wrapped row with no grouping, and had no LinkedIn link.

## Decisions

- `FOOTER_COLUMNS` in `app/lib/constants.ts` is the source; `FOOTER_LINKS` is derived from it.
- Columns, left to right: Who We Are (About, Leadership, News, Gallery, Sponsors), Get Involved (Apply to Play, Careers), Competition (Archives, League Rules, Student Handbook), Legal (Privacy Policy, Terms of Service), Portals (Manager Portal, Staff Login), with Portals on the far right.
- The copyright line and disclaimer are centred below the columns.
- "Who We Are" avoids a column titled About holding a link titled About. Sponsors is folded into it rather than taking a Support EZE column.
- Layout: the wordmark and social icons on the left, `<nav aria-label="Footer">` on the right from `lg`, stacked below that; the columns are a two-column grid on phones and three from `sm`. The wordmark replaces the "Powered by" line.
- Links are 44px tall on phones and 32px from `md`, to keep the footer compact.
- LinkedIn joins `SOCIAL_LINKS`.

## Invariants & Boundaries

- Every footer link belongs to exactly one column; add new ones to `FOOTER_COLUMNS`, not `FOOTER_LINKS`.
- Non-goal: no new routes, and the header nav is unchanged.

## Verification

- `npm test` (includes `app/components/layout/__tests__/Footer.test.tsx`), `npm run lint`, `npx tsc --noEmit`.
- View any marketing page and `/portal/login` at mobile and desktop widths.
