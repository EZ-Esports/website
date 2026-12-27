# spec-072: Reschedule Allowance Per League

- **Spec ID:** spec-072
- **Title:** One reschedule request per school per season per league
- **Status:** Merged 2026-12-19 (PR #365). No migration.
- **PR / Commit:** PR #365, commit `b64a64a`
- **Date:** 2026-12-18
- **Scope:** the rule constant, the request action's count, the portal lookups, the allowance banner and the request cell. Supersedes the limit in [spec-039](spec-039-one-reschedule-per-season.md); everything else in [spec-032](spec-032-match-reschedule-requests.md) and [spec-054](spec-054-reschedule-no-staff-approval.md) is unchanged.

## Rule

- `MAX_RESCHEDULE_REQUESTS_PER_LEAGUE = 1` in `app/lib/reschedule-rules.ts` replaces `MAX_RESCHEDULE_REQUESTS_PER_SEASON`.
- A school's allowance is tracked per (season, league). Varsity and JV each get one, so using one never blocks the other. `All` (per-player games with no divisions) is its own league with its own single allowance, not folded into Varsity.
- The league of a request is `canonicalDivision` of the **requesting school's own roster** in the match (home roster if the school is home, else away). A Varsity-vs-JV fixture therefore draws on the requester's own league, not the opponent's.
- Unchanged: cancelled requests do not count; opponent counter-offers and answers never use allowance; staff are exempt.

## Implementation

- `allowanceKey(seasonId, league)` is the shared bucket key. `rescheduleAllowanceMessage(league)` names the league ("one Varsity reschedule", "one Junior Varsity reschedule").
- `requestRescheduleImpl` keeps the school-row `FOR UPDATE` lock, then counts the school's non-cancelled requests in the match's season whose own-roster league equals the match's. `loadMatch` now returns both roster divisions.
- `getRescheduleAllowancesUsed(schoolId, seasonIds)` (in `app/lib/db/reschedules.ts`) returns the used `season|league` keys, counted in JS to avoid grouping on a parameterised expression. `getSchoolLeaguesBySeason` lists the leagues a school fields per season from its rosters.
- `SchoolMatchRow.ownDivision` carries the school's own roster league; each match's `rescheduleAllowanceUsed` is looked up by season + own league. `ManagedSeasonItem.leagues` (league, label, used) replaces the single used flag, so a season with no matches still shows its banner. Fail-soft (matches) and fail-closed (banner) behaviour are unchanged.
- UI: the banner reads `<season>: Reschedules remaining Varsity: 1 of 1 · Junior Varsity: 0 of 1`; the green/amber state is amber only when every league is used; hidden for staff (shown to them since [spec-080](spec-080-staff-reschedule-banner.md)). The cell says "No reschedules remaining in this league this season." The tour step text is updated.

## Existing data

No migration. Requests already made count against the league of the requester's own roster in their match, so a school that used its single reschedule on a Varsity match now has Varsity used and JV available.
