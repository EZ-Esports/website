# Incidents

Failure → what actually happened → the fix. Standing operator rules that came out of these are in [`CLAUDE.md`](../CLAUDE.md). This file is the history that makes those rules non-negotiable. Do not treat a code comment, a spec status line, or a local search as proof that production is safe.

---

## 1. Production gold-seed — 30 Jul 2026

**Failure scenario.** Run `db:seed:gold` against the only database (production Supabase) using the early-July loader (`9a5778b`): delete nine tables, re-insert from gold CSVs. A comment claimed wiping `members` was safe because `leadership.member_id` was “always null.” Two production runs. No `pg_dump` beforehand; **no backup existed for the second run.**

**Actual result** (documented `688fb51`, `9219ef5`, `2aece37`, `abe83ad`):

- **UUID churn.** New ids on every row. Vercel Data Cache kept serving old ids. Standings/schedule queries succeeded and matched nothing (“No standings recorded for this season and division yet.”). Pages rendered empty; the database was fine. Redeploy did not help.
- **Cascade.** Wiping `members` deleted **70 leadership rows** (`onDelete: 'cascade'`). The **99 that survived** were unlinked. The comment was wrong; nobody checked the live table. Original `staff_completeroster.csv` (169 records, 2021–2025) was gitignored and is gone from the repo.
- **Column loss.** Re-insert from `gold_schools.csv` (slug / name / display_order) wiped **27 school logos** and other admin-edited fields the CSV does not own.

**Fix (31 Jul).** `requireFreshBackup()` (`db/backup.ts`). `assertSeedTargetAllowed()` refuses remote hosts unless `SEED_ALLOW_REMOTE=<exact-hostname>` — accident brake, **not permission**. Natural keys (`0026`). Gold upserts; CSV writes only columns it owns (`9219ef5`); `games.image_url` filled only when null. Leadership merge-not-wipe; `0027` SET NULL. People-tab ETL (`2aece37` #59). Hazards written into `CLAUDE.md` (`abe83ad`). Scoped backups later cover `db:migrate` (`b638369`); off-site still issue #89.

**Do not repeat.** Confirm with the user before any production seed/migrate, even if the env var would allow it. Do not quote comments as safety properties. After UUID churn: `revalidateTag` or an admin no-op save — not a redeploy. Ask before declaring source data unrecoverable.

---

## 2. Vercel Data Cache survives redeploys

**Failure scenario.** Treat `unstable_cache` like build output. Change row ids (wipe seed, id-regenerating migration). Redeploy and expect pages to refill.

**Actual result.** Cache is infrastructure. Stale tagged entries keep winning. Empty UI, healthy DB. July 30 was the proof; nothing in Aug–Sep added a purge tool.

**Fix.** Documented in `CLAUDE.md` (tags listed there; `people` is used in code and omitted from that list). Mutators already `revalidateTag`. Cheap unblock: save any row on the relevant admin page with unchanged values.

**Do not repeat.** Do not “just redeploy.” Do not introduce a wipe seed “because upsert is slower.”

---

## 3. PII gitignore gap

**Failure scenario.** Public repo. Student names, emails, Discord handles, hometowns, grad years live in CSVs and `pg_dump`s. A root-only `/*.csv` pattern is assumed to cover everything named `*.csv`.

**Actual result.** `3831639` (15 Jun) added `/*.csv` because archive import used root CSVs. `d5a603f` **removed** the rule the same day after local files were deleted. Nested paths were never covered. Later, two files under `sharepoint/` with contact info for **169 students** sat untracked but committable. Root-anchored gitignore does not match `sharepoint/*.csv`.

**Fix.** `688fb51` / PR #59 `2aece37`: `/sharepoint/*.csv`, bronze/silver/gold dirs, `/db/backups/`. `/*.csv` is back at HEAD. `CLAUDE.md`: `git status` before any broad `git add -A`. Never copy gitignored PII into commits or this folder. Never declare a missing CSV unrecoverable without asking the user.

---

## 4. Mutating applied migrations

**Failure scenario.** `956bcb7` (20 Jul) edited `0017_homepage_content_defaults.sql` (gallery `set_id`) **eighteen days after** `9a5778b` (2 Jul) shipped `0017`. Changing an already-applied file does not rerun on production.

**Actual result.** Local journal and live DB would diverge; gallery consolidation would not apply to databases that had already run `0017`.

**Fix.** Same day `0f08472` reverted `0017` and added `0021_consolidate_gallery_sets.sql` (then `0022` dropped `set_id`).

Same-day edits to not-yet-settled files are weaker: `0019`/`0020` rewritten hours after creation (`686f083`, `29465a7`); `0031` rewritten twice the afternoon it landed (`84a77ee`, `ac0c641`). Those look like pre-apply review, not the `0017` class. Pattern to avoid: edit a committed `.sql` after it may have run; add a new migration instead.

**Do not repeat.** If a shipped migration is wrong, write `00xx_…sql`. Never rewrite `0000`–`0034` in place.

---

## 5. Unauthenticated admin server actions — 10 Jun 2026

**Failure scenario.** Path middleware requires a session for `/admin/*`. Assume `'use server'` actions are covered.

**Actual result.** All 42 admin actions lacked `requireUser()`. Server-action dispatch bypasses the matcher. SVG uploads were a stored-XSS vector on a public bucket (also unsupported by `next/image`). Sponsor `javascript:` hrefs.

**Fix.** `dd934ef` same day: auth inside every action; SVG blocked; `safeUrl()` on sponsor links. Subsequent RBAC (`ad77369`, `1d5a916`) layered permission flags on top of that authn. HEAD gate is `requireStaff()` / `requirePermission()`. Later Markdown hardening (`926b978` #134) strips unsafe URL schemes (`javascript:`, `data:`, `vbscript:`, `file:`) via `isSafeMarkdownUrl()`.

**Do not repeat.** New server actions auth at the action. Middleware is UX, not a security boundary.

---

## 6. Storage deletes silently no-op — 15 Jun 2026

**Failure scenario.** Delete gallery/sponsor objects with the anon Supabase client. RLS + private bucket → success-shaped nothing.

**Fix.** `3cce264`: service-role client for storage mutations, still gated by server-side auth.

---

## 7. Stale design docs quoted as schema

**Failure scenario.** Cite `docs/dev/DATABASE.md` (Feb) as the live model while June Drizzle has different tables.

**Fix.** Doc deleted `2efca7b`. Live contract is `app/lib/db/schema.ts` + `db/migrations/`. `specs/leadership-architecture.md` and `specs/db-backup-automation.md` still say “Ready for Implementation” in the header after the work shipped (`f14c7f4`, `b638369`) — read git, not the status chip.

---

## 8. `/rules` add–remove–readd

**Failure scenario.** Product/legal page churn without a stable URL.

**Result.** `5fb8608` added `/rules` (17 Aug); `a2b6cf1` removed it the same day and retargeted apply consent. For ~four weeks the checkbox had no live rules link. Parallel-branch drafts (`615b340`, `feat/issue-105`) before HEAD. `/terms` (`5a18f66` #104) is **not** on this branch.

**Fix.** `6732658` (#132, 12 Sep) published League Rulebook & Code of Conduct. Consent copy must still match the live `/rules` URL.

---

## 9. Form UX dropped then restored (then partially dropped again)

**Failure scenario.** `3845ad7` (13 Aug, #71) replaced the school form with a 4-layer Google Form contact structure and **dropped** surrounding UX: “After You Apply” timeline, “Need Assistance?” card, header chips, intro, benefits.

**Result.** Parity on officer fields; worse onboarding chrome.

**Fix.** Same day `32e034b` restored that chrome while keeping the 4-layer structure.

**Follow-on.** `1e0e8d1` (#80, 19 Aug) added remaining Google Form questions (barriers, advisor, inclusive participation) and **removed** the Notice banner plus staff Discord contact mentions — a second, intentional drop of support chrome in favor of in-form instructions.

---

---

## 11. Stale authority TOCTOU in staff mutations (Issue #156 / PR #181)

**Failure scenario.** Staff role assignment, role edits, and invite revocations authorized against a pre-lock snapshot. A manager could initiate an action, lose authority or have the target promoted concurrently, and the pre-lock snapshot check would still succeed.

**Actual result.** Stale hierarchy mutations could silently overwrite newer administrative decisions.

**Fix.** PR #181 (`37515cd`): Acquired `pg_advisory_xact_lock(STAFF_REVOCATION_LOCK_KEY)` at transaction start, re-read caller and target memberships fresh from the database inside `tx`, and aborted with `STAFF_HIERARCHY_CHANGED` if authority changed.

---

## 12. Client-controlled storage key deletion (Issue #152 / PR #182)

**Failure scenario.** Admin mutation actions trusted client-supplied `storageKey` strings to delete files from Supabase Storage buckets.

**Actual result.** Potential arbitrary file deletion or path traversal (`../../`) across other entities or sections.

**Fix.** PR #182 (`bbae922`): Stopped trusting client keys entirely. Implemented deterministic scoped storage paths (`${section}/${entityId}/${timestamp}.${ext}`), enforced section permissions (`Permissions.MANAGE_*`), sanitized entity IDs against path traversal, derived deletions strictly server-side, and added `db/storage-clean.ts` for orphaned files.

---

## 13. Dual source-of-truth in reorderable UI (Issue #154 / PR #183)

**Failure scenario.** `GalleryManagerClient.tsx` maintained a duplicate copy of `GalleryImage[]` in `useState` and synced it via a fragile 30-line `useEffect`.

**Actual result.** Stale card metadata (`caption`, `isActive`, `storageKey`) during drag-and-drop reordering, with race conditions between server revalidations and client draft state.

**Fix.** PR #183 (`1f694de`): Eradicated duplicate state and removed the `useEffect` entirely. Local state stores ONLY `draftOrder: string[] | null`. Card display is derived on the fly from authoritative server props `initialImages`. In server actions, acquired `pg_advisory_xact_lock` and validated the exact set of active IDs before updating sequence orders.

---

## 14. Server UTC drift on match kickoff times (Issue #148 / PR #184)

**Failure scenario.** HTML `<input type="datetime-local">` outputs strings like `2026-09-20T19:00`. Passing this to `new Date()` on UTC servers interpreted 7:00 PM as 19:00Z (which is 3:00 PM EDT in New York).

**Actual result.** Matches appeared on public calendars and schedules four hours earlier than scheduled kickoff.

**Fix.** PR #184 (`41270c5`): Built `parseEastern(dateStr)` in `app/lib/dates.ts` using two-pass America/New_York wall-time relaxation. Standardized explicit "ET" UI labeling, anchored calendar month grids to America/New_York, and normalized forfeit/draw status representations.

---

## 15. Careers "Edit" opened with empty or stale fields (branch `fix/careers-edit-prefill`)

**Symptom.** In `/admin/careers`, clicking Edit showed blank fields (or values from a previously opened posting, plus a lingering error banner), so a minor change meant retyping the whole opening.

**Root cause.** `CareersManagerClient` always rendered `CareerPostingModal` and toggled `isOpen`; the modal seeded its `useState` fields from `posting` only on first mount (when `posting` was `null`) and then returned `null` while closed. The instance and its state outlived every open/close, so later `posting` props were ignored. Compounding it, the manager held `useState(initialPostings)`, which froze the list at the first server render, so `router.refresh()` after a save never updated the values a later Edit would pre-fill.

**Fix.** The modal is now a thin wrapper that renders an inner `CareerPostingForm` only while open, keyed by `posting?.id ?? 'new'`; initial values come from the exported `postingToFormValues()`. The manager reads `initialPostings` from props directly. Escape now closes the dialog. The list query already returns the full row, and `updateCareerPostingAction` already passes an unchanged slug through without a duplicate lookup (the DB unique constraint does not conflict with the row's own value), so neither needed changes. Known gap: editing a slug to one that is taken (including by a soft-deleted row) surfaces as the generic `sanitizeDbError` message, not a friendly "slug exists" error.

---

## 17. Role editor saves dropped the hidden tab's fields (pre-existing on main, fixed in PR #218 review)

**Symptom.** Saving a role from the Display tab cleared every permission; saving from the Permissions tab renamed the role "null" and set its colour to "null"; the Owner and @everyone roles could not be saved at all.

**Root cause.** The Display and Permissions panels mount one at a time as uncontrolled inputs, and `handleEditRoleSubmit` / `handleCreateRoleSubmit` read `FormData`, which only contains mounted, enabled inputs. A missing field became `0` (bitmask) or `null`, and `FormData.append(key, null)` sends the string "null". Disabled inputs (locked system-role name) are never submitted either. This existed on main before the staff portal overhaul; the overhaul kept the conditional panels.

**Fix.** `name`, `color` and the permission bitmask live in `roleDraft` state, seeded when a role is selected or "New role" is clicked. Inputs are controlled, and `buildRoleRequest` builds the body from state, so a tab switch cannot drop data. The Owner role sends its stored permissions, a system role sends its stored name, and bits the actor cannot change are masked out as before (open-threads still records that behaviour). Covered by `app/components/admin/__tests__/role-form.test.ts`.

---

## 18. Owner role ranked below Dev/Ops; a Dev could grant Owner (found 12 Oct 2026)

**Symptom.** On the staff page a `Dev` could assign only the `Owner` role, and could not assign `Ops`. Production `roles` rows: Ops 10001, Dev 10000, Owner 9999 (seeded as the absolute top), @everyone 0. Higher position means higher rank.

**Root cause.** `createRole` computed the new role's position as `max(position) + 1` over ALL roles when the actor was an Owner, so every role an Owner created landed above the Owner role. With Owner outranked, the position-only `canManageRole` let a non-owner Dev pass for the Owner role, and `canGrantPermissions` passed because ADMINISTRATOR is in Dev's mask: a privilege-escalation path. Ops sat above Dev, so Dev could not assign it.

**Data fix (manual, NOT part of the diff).** The user corrected production themselves via SQL (Ops=1, Dev=2) after read-only verification. No migration or script in this repo does it.

**Code fix.** the commit that introduces `nextRolePosition` (branch `feat/dev-role-assign-and-careers-hero-nav`). (1) `nextRolePosition` (`app/lib/roles.ts`) places new roles strictly below the lowest owner role and returns `null` (surfaced as an `ActionError`) when there is no room, including when positions are already inverted, so the table cannot silently re-invert; the shift step only runs when needed and can never push a role to or past an owner role. (2) `canManageRole` now takes a required `targetRoleIsOwner`; a non-owner can never manage or grant an owner role regardless of position, at every call site in `team/actions.ts`. (3) The invite/role pickers use `filterAssignableRoles`, built from the same predicates as the server. (4) `reorderRoles` refuses a reorder whose 1..n positions would reach the lowest owner position. `deleteRole` only shifts non-owner roles down, so it cannot raise a role. `canGrantPermissions` and `canActOnMember` are unchanged and there is no ADMINISTRATOR shortcut.

**Caveat.** Until stored positions are repaired, an Owner cannot create roles (loud `ActionError`), by design.

---

## 19. Vercel image-transformation quota exhausted — Oct 2026 (PR #202 cause, PR #220 fix)

**Symptom.** Images across the site (gallery, schools, games) stopped loading and showed alt text instead.

**Root cause.** PR #202 removed `unoptimized` so every Supabase image went through `/_next/image`. Each photo produced roughly 10-12 transformations (one per device width bucket and quality), which reached 5,040 against the 5,000 monthly Hobby limit. New transformations then returned HTTP 402; already-cached variants kept working, so it looked intermittent.

**Fix.** PR #220 restores `unoptimized` on Supabase images. A follow-up gives gallery photos a server-generated WebP thumbnail (spec-014) so grids stay light without transformations; the lightbox loads the full file `unoptimized` too, so no gallery image uses `/_next/image`. The quota resets monthly; nothing else in the repo had to change.

**Do not repeat.** Do not route user-uploaded images through `/_next/image` without costing it (images x widths x qualities). Prefer pre-sized derivatives generated at upload.

---

## 20. Gallery thumbnail backfill crashed on launch (`server-only`) — Oct 2026 (PR #220 follow-up)

**Symptom.** `npm run db:backfill:gallery-thumbnails` died immediately with the `server-only` import error before reaching any of its own checks.

**Root cause.** The script imports `app/lib/db/schema.ts`, which has `import 'server-only'` (added by #203). Under plain `tsx` the package's default export throws; only the `react-server` condition resolves it to the empty module. The unit tests import `db/gallery-thumbnails.ts` (pure planning code) and vitest aliases `server-only` to `empty.js`, so nothing ever executed the real entry point under real module resolution.

**Fix.** The npm script now passes `--conditions=react-server`. `db/__tests__/backfill-entry.test.ts` spawns the entry point under tsx with an empty environment and requires it to fail at its own guard, never on the import. The same crash very likely affects the other tsx scripts that import `app/lib/db` or its schema (`db:seed:gold`/`db:ingest:gold`, `db:seed:leadership`/`db:ingest:leadership`, `db:backfill:leadership`, `db:seed-owner`, `db:storage:clean`); they were left unchanged in this PR.

**Do not repeat.** A script's tests must include one that launches the real entry point, not just its pure helpers.

---

## 21. Code deployed before its migration (pattern; spec-040, Oct 2026)

Migration 0052 (consents) was merged and deployed before it was applied, and onboarding submissions failed on the missing table for the gap. Spec-040 adds `onboarding_content_flags` (0055) on the same risk, so no hard dependency on it: guarded reads and writes (`isMissingContentFlagsError`, savepoint inside the onboarding transaction, separate roster query) make onboarding and the staff pages work with or without the migration, with a warning in the logs. **Do not repeat.** A feature that adds a table or column must not make an existing, previously working path depend on it; tests must cover the missing-relation path.

---

## 22. Review of the lost Google Form attempt: nine failure modes (spec-051, Oct 2026)

An earlier attempt at the Google Form step (never pushed, unrecoverable) was reviewed and nine defects listed on issue #322. They are now design rules in [spec-051](spec-051-google-form-onboarding.md): retry 408/429/5xx in the Apps Script and charge the rate limiter only after failed auth (Google's script comes from a shared address pool, and a 429 silently dropped a completion); the generic `MANAGE_CONTENT` editor must never write rows that belong to a `MANAGE_LEAGUE` page (`ONBOARDING_FORM_KEYS` refused in save and restore); a retired permission bit must be masked in `canGrantPermissions`, otherwise stored roles become un-assignable with no visible reason; an expired token must be explained to the student, not just rejected; only links that honour prefill (`/viewform`, `/d/e/`) are accepted; the bearer credential and the HMAC root must be different derived keys; every completion row needs a cleanup path (member cascade, roster removal, invite delete, purge); the form's setup steps must say what the verification question's description is; a `manual` source is reserved, not built. Also: deploying code before its migration (pattern 21) applies in reverse here, since `0057` drops a table the old code writes, so code goes first.

---

## 23. `vercel link --yes` created a new project (Oct 2026)

Running `vercel link --yes` in a checkout with no `.vercel/` folder did not find the existing `ezesports` project; it created an empty project named `website` in the personal scope and linked to it. The wrong link was visible only because that project had no environment variables. It had no deployments and was deleted with `vercel project rm website`; the checkout was relinked with `vercel link --project ezesports --yes`. Rule: before setting any variable, check the linked project's name in `.vercel/project.json` and that `vercel env ls production` shows `DATABASE_URL`; link with an explicit `--project ezesports`. The same session also showed the webhook bearer is the derived key, not the raw secret (see spec-051).

## 24. Reworded verification question silently stopped onboarding (spec-051, spec-062, Nov 2026)

**Symptom.** Students reached Step 6 and stayed on "waiting for your submission". Google showed "You've already responded" on resubmit. `/api/google-form/complete` was never called, and the completion count did not rise.

**Root cause (strongly indicated, not confirmed from the Apps Script Executions log).** The form question had been retitled to "Verification code (please leave unchanged)". The Apps Script matched the title with exact equality, found no code, logged a `console.warn` and returned normally, so Google saw a successful run: no failure email, no retry, no error in Executions.

**Fix.** `findVerificationCode_` now matches a title that STARTS with "Verification code" (trimmed, case-insensitive); the no-code branch logs `console.error` (still returns, so Google does not retry); the staff page says the title must start with "Verification code" and instructions belong in the description. Staff must paste the new script into the form's Apps Script, since the old text lives in Google, not in this repo. Affected students need a fresh form submission only if their response had no code reported. Resubmitting is blocked by Google when "Limit to 1 response" is on; clearing that student's response or turning the limit off should free them, but this has **not been verified against Google Forms**. If it does not work, the fallback is a manual completion row, which is not built (spec-051 pitfall 9). Have them reopen the form from Step 6 for a fresh code.

**What to check next time.** Apps Script > Executions: a run with "This response has no verification code" in the log means the title no longer starts with "Verification code". A missing run means the trigger is missing or unauthorized. Also confirm the form is accepting responses.

**Do not repeat.** A step that can "succeed" without doing its job must be loud (error level) and tolerant of cosmetic edits to Google-side text.

## 25. Late form submission rejected, then blocked by the response limit (spec-051, spec-063, Nov 2026)

**Symptom.** A student submitted the Google Form more than 6 hours after opening the link. Google recorded the response, but the webhook answered `token_expired` (400, not retried) and no completion row was written. Resubmitting is impossible because the form is set to "Limit to 1 response", so the student was stuck on Step 6.

**Root cause.** The verification token had a fixed 6-hour lifetime, independent of the invite it was bound to (often valid for days).

**Fix.** The token now expires at the same moment as its invite (`signFormToken(..., expiresAtSec)`); the 6-hour value is only a fallback for an invite without an expiry. The route still separately rejects non-pending or expired invites (409 `invite_expired`). Tokens issued before the change keep their old expiry.

**Stragglers.** Anyone already caught can be checked off by hand with a database write to `onboarding_form_completions` using `source = 'manual'`. The owner does this personally; there is deliberately no admin override.

**Do not repeat.** A token that can expire while the invite it protects is still usable will strand people whose action is recorded by a third party that cannot be rolled back.

---

## 26. Only an Owner could bring revoked staff back (spec-065, Nov 2026)

**Symptom.** After Remove Access, re-inviting the email failed ("must be restored through a trusted Owner workflow"); only the Owner CLI `--restore-revoked` worked.

**Root cause.** `inviteStaff` hard-refused any email with a `staff_revocations` tombstone for every actor.

**Fix.** `canReinviteRevokedStaff` (Owner or Dev) lets the invite clear the tombstone atomically under the revocation lock and audit it. Regression tests in `team/__tests__/actions.test.ts`.

---

## 27. Supabase cached-egress quota exceeded (spec-070, Dec 2026)

**Symptom.** The Supabase free-plan cached-egress quota was exceeded in December 2026.

**Root cause (partly unverified).** Supabase usage logs have not been inspected, so the split by file is unknown. Measured with read-only production queries on 2026-12-18: 98 live gallery rows, left over from an Instagram import on 2026-11-11 (483 of its rows were soft-deleted the next day by `instagram-event-filter`), have no thumbnail and serve full originals (26.3 MB in total, 275 KB on average); the homepage marquee was fed every live photo (133) and kept lazy-loading as it scrolled; `/gallery` rendered every card at once. Logos, avatars and the handbook are untested suspects.

**Fix.** Homepage capped at 30 photos, `/gallery` paged at 48, and an admin notice counts rows missing thumbnails. The thumbnail backfill was run separately against production on 2026-12-18 (98 written, 0 failed); see spec-070. A GET on originals, thumbnails, logos, avatars and the handbook shows `Cache-Control: public, max-age=31536000`, so cache headers are not the cause; HEAD requests wrongly report `private, no-cache`. Logos and avatars are then shrunk at upload and, for existing files, by a one-time in-place script that was run against production on 2026-12-18 (39 files, 6.97 MB to 1.05 MB; spec-071). The handbook PDF is opened per page with range requests instead of in full, and new uploads get their JPEG photos recompressed in the browser (spec-073).

**Do not repeat.** An unbounded list of images in a self-scrolling or all-at-once view bills egress per visit. Cap or page it, and check the missing-thumbnail count after bulk imports.

---

## 28. Hazards of turning on page caching (spec-078, Dec 2026, caught in review before merge)

- `revalidatePath('/[game]/...', 'page')` without the `(marketing)` route group
  invalidated nothing; per-request rendering hid it.
- A `catch` that renders a fallback or `notFound()` gets that output cached as
  the real page. Use `rethrowUnlessBuild` on cached pages.
- A build that reuses `.next/cache` can pass where CI's clean build fails.

## 29. Handbook retry test failed under load (spec-073 tests, PR #377, Dec 2026)

**Symptom.** `retries a failed range and succeeds without raising a fatal error` occasionally failed in the full run and blocked a pre-push.

**Root cause.** The test slept a fixed 20 ms while the retries ran on a chain of real timers, each scheduled after the previous attempt. An event-loop stall longer than that let the sleep end first (reproduced with a 30 ms busy-wait: 2 attempts seen, 3 expected). The transport was not at fault.

**Fix.** The tests wait for the transport to answer (`vi.waitFor`), not for a duration.

**Do not repeat.** Do not sleep a fixed time to wait for async work in a test; wait on the outcome or use fake timers.

---

## 30. `www.ezesports.org` certificate expired (21 Dec 2026)

**Failure.** Visitors to `www.ezesports.org` got a certificate-expired screen with no way past it (HSTS). `ezesports.org` was unaffected. The certificate lapsed at 06:58 UTC on 21 Dec.

**Actual cause.** The Vercel project `ezesports` listed `ezesports.org` but not `www.ezesports.org`. DNS still pointed `www` at Vercel, and it answered with a redirect to the apex, so it looked configured while the certificate was valid. The account had no `www` certificate to renew. Inferred, not verified: `www` had been set up elsewhere before the domain was added to this account (20 Oct).

**Fix.** Added `www.ezesports.org` to the project as a 308 redirect to `ezesports.org`. Vercel issued a certificate within minutes, valid to 21 Mar 2027 with auto-renew. No DNS change and no code change.

**Do not repeat.** Every hostname whose DNS points at Vercel must be listed under the project's Settings → Domains; a working redirect does not show that it is. To check: `vercel certs ls` should show an unexpired certificate for both hostnames.

---

## 31. Homepage nav bar solid on first load (22 Dec 2026)

**Failure.** On `ezesports.org/` the header loaded solid instead of transparent over the hero, with extra top padding above the image. Scrolling down and back made the header transparent; the padding stayed.

**Actual cause.** The cached homepage was served with the route `index` (seen in the live page data), so `usePathname()` gave `/index` on the server and `hasHeroRoute` returned false. The browser's path is `/`, but React does not repair mismatched attributes on hydration. Likely introduced when the homepage became cached ([spec-078](spec-078-public-page-caching.md)). A local `next build` and `next start` did not show it, including after revalidation.

**Fix.** `hasHeroRoute` treats `/index` as `/` (PR #379).

**Do not repeat.** On a cached page, do not assume the server's `usePathname()` equals the browser's. After changing caching, check the served HTML of `/` on the deployed site once it has revalidated.

---

## 16. Smaller scars

- **`930299c`:** 389 matches imported `scheduled`/null — do not invent W–L from incomplete archives.
- **`6df7d59`:** one production `message` row unparseable; recovered via v1 parser after a live check, not declared lost. `details` is a versioned union because a single fixed shape strands redesigns.
- **`9353bf5`:** CSV export prefixes `=`/`+`/`-`/`@` (CWE-1236).
- **`2aece37`:** bronze refresh failed silently after ledger MAIN → Engineering; find the tab by columns, not name. People tab at PR #59 had three unusable rows (missing role/year) — refill the sheet, then ETL.
- **`c35fc61`:** RAC SeasonSelect slugify broke filtering; reverted.
- **`CLAUDE.md` vs gold:** header still says both seeds wipe. Gold does not, post-`9219ef5`. Hazard file is operator contract; `db/seed-gold.ts` is the mechanism.
- **PR #146:** Applied `assertSeedTargetAllowed()` across `migrate.ts`, `drizzle.config.ts`, `seed-owner.ts`, `backfill-leadership.ts`, and `seed-phase2.ts` to prevent accidental non-loopback database mutations.
- **Stale members after roster removal (spec-042, 28 Oct 2026):** removing a player deleted only the `players` row, so the member, consents, identities and spent invite lingered and collided with later onboarding (unique Discord/Riot ids, email lookups finding old data). Fix: shared orphan cleanup in the same transaction, fail-closed (keep on any doubt), with the staff and portal confirmations stating what is deleted. A misleading string ("They stay in the school's member list") was removed, and the manager portal's one-click removal gained a confirmation.
- **Student ID photos of minors (spec-056, 2 Nov 2026) - standing risk, no incident.** The photos are PII of minors in a public repo's product. Rules that must not regress: the bucket stays private with no policies; no `getPublicUrl`, no signed URL inside any cached data, page, action result or CSV; staff open it only via the audited 120 s route; keys never come from the browser; any new code path that deletes a member or invite must call `sweepOrphanStudentIds()` after commit. `student_id_uploads.member_id` is SET NULL on purpose; do not change it to CASCADE or the object loses its only pointer.
- **14 Nov 2026:** `RIOT_ID_REGEX` used `[a-zA-Z0-9]` for the tagline, so a real Riot ID with a CJK tag (`cappyバラ#那一个`) was rejected on step 3. Riot's developer FAQ allows any Unicode letter in both fields. The tag class is now `[\p{L}\p{Nd}]`.
