# spec-068: Landing Nav Bar Rework

- **Spec ID:** spec-068
- **Title:** Marketing header: drop Get Involved, "Apply to Play" CTA, Support EZE tab
- **Status:** Merged (PR #357). No migration
- **Date:** 2026-12-15
- **Scope:** `app/components/layout/Header.tsx`, `app/components/layout/Navigation.tsx` (desktop and mobile drawer), the `/careers` page title.

## Changes

- The bar is now Competition, About, Support EZE, then the CTA.
- The **Get Involved** menu is removed. Its "Apply to Play" item is covered by the CTA.
- The CTA reads **Apply to Play** (was "Submit Interest") and still links to `ROUTES.apply`.
- **Careers** is the last item of the **About** menu, which now also highlights on careers subpages. The `/careers` browser title is "Careers | EZ Esports" (was "Careers & Get Involved").
- **Sponsorship Tiers** is now **Support EZE**, a top-level direct link to `ROUTES.sponsors`. It is current on `/sponsors` and closes the mobile drawer when pressed. The tab was later relabelled "Support Us" (commit a2876e8).

## Styling

- Tabs are white, in normal case (the CTA too), at 15px; the CTA text is 13px. The current section is no longer accent-coloured.
- A 1px line draws in from the left on hover or keyboard focus and retracts to the right, and stays drawn on the current section and open menu. Modelled on the nav at isaac-loc.dev.

## Dropdowns

- osu!, Minecraft and TETR.IO are hidden from the Competition menu, and League News from the About menu. Their pages and other links are unchanged, so no tab highlights on `/news`, `/osu`, `/minecraft` or `/tetris`. Valorant reads "VALORANT" in the menu.
- Menus match the tabs: dark panel, white heavy text (no hover line on menu items), the CTA's clipped corners, a pink top rule and a sliding arrow. Past Seasons sits below a divider.

## Layout Constraint

At `md` (768px, with a classic scrollbar) the previous spacing overflowed by 17px with these labels. Between `md` and `lg` the header and nav gaps and the top-level item padding are tighter; `lg` and up and the mobile drawer keep the old spacing. A longer label or a fourth tab needs this width checked again.

## Out of Scope

Still using the old wording: the footer links ("Apply", "Sponsors"), the `/sponsors` "Sponsorship Tiers" eyebrow, the `/apply/staff` "Get Involved" eyebrow, and the `/apply` page's "Submit Interest" heading.

## Follow-up: Pink Tabs and CTA Outline (16 Dec, not yet merged)

- Tab label, chevron and underline turn the `accent` pink on hover and keyboard focus, and stay pink while the tab is selected (menu open, or current section or page), on desktop and in the mobile drawer. This replaces "the current section is no longer accent-coloured" above. Dropdown items turn the same pink on hover and keyboard focus, and the current page's item stays pink.
- Clicking "Apply to Play" drew a white rectangular outline: `ui/Button`'s `focus:ring-2 focus:ring-offset-2` applies to mouse focus too, and `focus:outline-none` does not cancel a box-shadow ring. `CutCTA` now zeroes the ring when focus is not `:focus-visible`, so every CutCTA loses it on click and keeps it for keyboard users. Pressing a key after a click shows it again, as standard browser focus behaviour. `ui/Button` is unchanged.
