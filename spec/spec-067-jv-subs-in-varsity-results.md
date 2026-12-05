# spec-067: JV Subs in Varsity Match Results

- **Spec ID:** spec-067
- **Title:** The match result upload accepts a school's JV players in its Varsity matches
- **Status:** Implemented on branch `feat/jv-subs-in-varsity-results`, not yet merged. No migration
- **Date:** 2026-12-04
- **Scope:** `app/lib/db/match-results.ts`, doc comments in `app/lib/match-results/series.ts`, one portal tour sentence, the division dropdown in `CreateRosterModal.tsx`.
- **Relationship to other work:** widens the roster rule of [spec-038](spec-038-match-results-from-game-data.md) (as amended by [spec-052](spec-052-three-match-link-fields.md)).

## Context & Motivation

The upload accepted a game only when every player on a side was on that school's match roster. JV players may sub into a Varsity match, so such a result was refused.

## Design Decisions

- **Decided per side, from that side's match roster.** If its division is Varsity by `canonicalDivision` (`app/lib/db/match-page.ts`), the allowed Riot IDs also include those of every roster of the same school, game and season whose division is JV (`JV` or `B`). A `JV` / `B` or `All` match roster counts only itself.
- **One direction only.** Varsity players do not become eligible for JV matches. A second Varsity roster and `All` rosters are not pooled.
- **Same identity rules as spec-038.** In-game name and verified Riot identity both count; coaches are excluded, JV coaches included.
- **Only the allowed set changed.** `series.ts` applies it as before, so mixed-school sides, outsiders, ambiguous sides and two sides of one school are still refused. Fresh submit and "Check again" share the path, and the set is read from the rosters at the time of the check.
- **Rosters are untouched:** no data, schema, enrollment or size-limit change. A subbed JV player is not added to the Varsity roster.

## Open Division Option Removed

The staff-only Create Roster dropdown offered `Open Division` (added in PR #217). The site has no such division: `canonicalDivision` reads it as Varsity, so it would also have pooled JV players. The option is removed; the dropdown offers `A` and `B`. `createSchoolRoster` still accepts any division string, and existing rows are not changed (production was not checked for any).

## Downstream

Saved results do not store roster membership per player. The scoreboard groups players by in-game side. Roster removal looks for match history across sibling rosters of the same school, game and season and by name in stored games, so a JV player who subbed up keeps their student record.

## Not Enforced

The `/rules` page (1.3, 1.5) has conditions on call-ups (no both tiers in a match week, Varsity lock after three, 48-hour substitution approval) that the upload does not check; see [open-threads](open-threads.md).

## Verification

`app/lib/db/__tests__/match-roster-eligibility-pglite.test.ts` runs the real queries against PGlite built from `db/migrations`. Not checked against production data or in a browser.
