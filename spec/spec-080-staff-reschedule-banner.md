# spec-080: Staff See the School's Reschedule Count

- **Spec ID:** spec-080
- **Title:** The reschedule allowance banner is shown to staff viewing a school's portal
- **Status:** Merged. No migration.
- **Date:** 2026-12-27
- **Scope:** `getSchoolManagedSeasons`, `getSchoolActiveSeasons`, the allowance banner. Amends [spec-055](spec-055-staff-act-in-manager-portal.md) (which hid the banner from staff) and [spec-072](spec-072-reschedule-per-league.md) ("hidden for staff").

## Why

A staff admin viewing a school's portal had no way to see how many reschedules the school had left. The limit itself is unchanged: staff remain exempt, in both the request action and the request cell.

## What staff see

- One banner per active season the school is a member of (`season_schools` joined to `seasons.is_active`), with the leagues the school fields there and the same counting rule as for managers.
- Each banner is named by game, since staff see every game and season names repeat across games: `Valorant 2026-27: School's reschedules remaining Varsity: 0 of 1 · Junior Varsity: 1 of 1`, followed by "Each league (Varsity, JV) gets one reschedule per season. Staff are exempt from this limit."
- The game filter applies to the banners as it does for managers. Manager wording and season scope are unchanged.

## Season choice

The staff match list spans all seasons, but the banners cover only active ones: those are the only seasons in which a manager can request a reschedule (an inactive season is view-only, [spec-028](spec-028-manager-past-season-view-only.md)), so other counts would not limit anyone. A staff request on a match in an inactive season therefore changes no visible count.

A school with no active-season membership, or none with a roster, shows no banner. A failed lookup also shows none (fail closed, as for managers).
