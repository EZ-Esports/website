# spec-069: Matches Start at 8:00 PM ET

- **Spec ID:** spec-069
- **Title:** Match start time moves from 7:00 PM to 8:00 PM ET
- **Status:** Implemented, unmerged; no migration
- **Date:** 2026-12-16
- **Scope:** `app/lib/reschedule-rules.ts`, `app/lib/season-schedule.ts`, `app/lib/onboarding/reschedule-actions.ts`, `app/(portal)/portal/components/RescheduleControls.tsx`, `app/components/admin/GenerateSeasonDialog.tsx`. Amends [spec-039](spec-039-one-reschedule-per-season.md) and [spec-046](spec-046-generate-season.md).

## Change

- One constant, `MATCH_START_TIME_ET = '20:00'` (with `MATCH_START_TIME_LABEL` for wording), is used by season generation and by reschedules.
- Generated seasons kick off at 8:00 PM ET, including across daylight-saving changes.
- Every proposed time in a request or counter-offer must start at 8:00 PM ET. The portal still asks for dates only and appends the time.
- Accepting also checks the start time: `respondToRescheduleImpl` refuses an option at any other hour, with `outdatedTimeMessage` naming what that side can do.

## Open requests holding 7:00 PM options

| Who is being asked | Can do | Portal |
|---|---|---|
| Opponent (`pending_opponent`) | Suggest other times, or decline | Options disabled, no Accept button |
| Requester (`pending_requester`) | Cancel, or decline | Options disabled, no Accept button, Cancel request added to the respond dialog |

- Cancelling does not use up the requester's one reschedule; declining does (spec-039).
- The school waiting on an answer sees the same times marked "No longer available" under View request; the requester can cancel and send new dates.
- A counter-offer at 8:00 PM on a day first offered at 7:00 PM counts as a new time.

## Existing data

No migration or backfill. Matches already scheduled at 7:00 PM (generated or rescheduled) keep that time until staff edit them or a reschedule moves them.

## Edge

A proposal may not equal the match's current instant. For a match still at 7:00 PM, 8:00 PM on the same day is a different instant and is accepted, moving it by one hour.
