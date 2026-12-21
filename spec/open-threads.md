# Open threads (as of `11ed110`)

Things a later agent must **not** assume are finished. Only items grounded in git at this HEAD. If you close one, update this file.

Resolved items are deleted, not struck through: their history lives in [timeline.md](timeline.md) and [incidents.md](incidents.md). Re-verify an item against the code before relying on it; this file has gone stale before (it once claimed there was no `/terms` page).

---

## Contact details (spec-075)

- **Two published contact addresses.** The site, including `/contact`, uses `info@ezesports.org`; the Student Handbook text (`app/lib/handbook-pages.ts`) lists `ezesportsleague@gmail.com`. Ask the user which is current.

---

## Environment and backups

- **Production is the only environment.** `.env` `DATABASE_URL` is live Supabase. No staging DB, no staging Vercel project. Seed/migrate guards (`assertSeedTargetAllowed`, `requireFreshBackup`) mitigate operator error; they do not create a safe playground. Test against a local Postgres with an explicit URL (`CLAUDE.md`). Gold upserts but still **prunes** archive-keyed matches/standings — operator discipline required.
- **Off-site / encrypted / scheduled backups are not built, and are not planned.** PR #90 (`b638369`) shipped *local* scoped dumps before seed and migrate, plus `db/RESTORE.md` and prune. Completeness check is a byte floor plus pg_dump’s “dump complete” marker. The original off-site plan (cron, `age`, private bucket, restore drills) was parent issue #89 and children #81–#88; all were closed **not planned** on 2026-09-13. A day with no seed/migrate and a bad admin or `psql` edit has **zero** backup coverage. [`specs/db-backup-automation.md`](../specs/db-backup-automation.md) §5 is the list that was dropped; its header “Ready for Implementation” refers to the local work that already landed. `RESTORE.md` asks for a scratch restore drill; not verified as executed.
- **`npm audit` advisories without Dependabot alerts (23 Oct): resolved.** `next` -> 16.4.3 and `vitest`/`@vitest/coverage-v8` -> 4.1.12 (pulling `@vitest/mocker` 4.1.12); `npm audit` reports 0 vulnerabilities (incl. a late dev-only `zod` 4.2.1 -> 4.6.7 advisory, GHSA-mrhx-c7xc-m3w5, fixed via `npm audit fix`). Nothing remains open from this item.
- **No cache-purge tool.** After UUID churn, the documented unblock is `updateTag` or an admin save-with-same-values. No dashboard or script exists.

---

## Data that is still thin or one-shot

- **osu! and Minecraft have no seasons.** Slugs shipped `cdb552b` / PR #45. Homepage showcase excludes them until live seasons exist. Banners are still `/images/hero-background.jpg`. Hubs show `MigrationNotice` (`452073e`) and generic empty bento (`d047f99`) — that empty state is a product decision, not a missing recruitment page. Do not build standings/schedule as if archives exist. (TETR.IO, slug `tetris`, now has four seasons: PR #206, #210.) The pipeline README still notes the incomplete 2024–25 Valorant/TFT chase.
- **Historical match scores were never complete.** June import (`930299c`) was schedule-only. Gold pipeline skips derived standings when results are incomplete. Do not treat `roster_standings` as ground truth for every season. See also issue #228 and [spec-022](spec-022-hide-season-outcomes.md) (public views now hide outcomes until staff publish a season).
- **Leadership recovery after the July 30 cascade is not “the pipeline fixed it.”** Seventy destroyed rows needed an archived `staff_completeroster.csv` (gone from the repo; `CLAUDE.md` says ask the user before declaring it lost). The People tab at PR #59 had only 3 rows, unusable (missing role/year). ETL is wired (`2aece37`); sheet refill was still required. Since PR #198, `npm run db:ingest:leadership` / `db:seed:leadership` merges into `people` + `leadership_terms` (what public `/leadership` reads) with a compatibility write to legacy `leadership`; its script header still describes the old behaviour. `npm run db:backfill:leadership` (`db/backfill-leadership.ts`) is the older one-shot hop; ongoing edits go through admin CMS. August’s `people` + `leadership_terms` backfill (`f14c7f4`, 201→112 profiles / 178 terms) is a *schema* recovery on whatever remained, not proof the wiped rows all came back. Merge still must not overwrite admin-edited bios.
- **Gallery DB cleanup after set consolidation is unverified.** `getCachedHomepageGallery` still defensively dedupes (`dc69fd4`). `set_id` is gone (`0022`); leftover duplicate rows were not a verified cleanup. A public `/gallery` page exists on main.

---

## Staff application resume rollout (spec-007)

The resume feature itself is merged (PR #190, `9ba693b`); the private `staff-resumes` bucket and migration `0036` are live (2026-09-26). Never edit `0036` in place; schema changes need a new migration. What remains:

- **Unauthenticated resume uploads can be spammed.** Anyone can POST `/api/apply/staff` with a valid PDF, and each accepted request stores a file (up to 4 MB) plus a row. The only brake is `rateLimit()` (5 per IP per 10 min), an in-memory Map that is per serverless instance and resets on cold start, so a distributed or patient sender can fill Storage and the Applications tab. Options: Cloudflare Turnstile (or similar) verified server-side before upload; a durable shared rate limiter (e.g. Upstash, which `rate-limit.ts` already points at); and/or a cleanup job that removes objects in `staff-resumes` with no matching `resume_storage_key` plus a Storage usage alert. Not started.
- **Privacy erasure does not delete the PDF.** `erase_staff_application_privacy` removes the row (`'delete'`) or nulls `resume_storage_key` (`'redact'`), but the object in `staff-resumes` has to be removed separately, and the key must be read first. The manual runbook is in [spec-007](spec-007-staff-application-resume.md) item 9.
- **Automate deletion on decline. Needed to keep the published retention promise without manual work.** `/privacy` says an application and its resume are deleted once we decide not to move forward with it. Declining in `/admin/applications` only writes a status log, so every decline needs the manual runbook. Build:
  - a server action, gated by `MANAGE_APPLICATIONS`, that on decline (or an explicit "delete") reads `resume_storage_key`, removes the PDF from `staff-resumes`, and only then runs `erase_staff_application_privacy(id, actor, 'delete')`; and
  - a periodic sweep that deletes objects in `staff-resumes` with no matching `resume_storage_key`, to catch failures between the two steps.

  Decide whether decline deletes immediately or after a short grace period, and update the policy wording if it becomes a grace period.
- **Applications declined before this deployed.** The `/privacy` retention wording also covers applications already declined or soft-deleted in production. Nothing removes those today. List staff applications with status "rejected" or `deleted_at` set and process each one with the runbook in [spec-007](spec-007-staff-application-resume.md) item 9 (read `resume_storage_key`, delete the PDF, then erase the row). Also note that downloaded resumes, exported CSVs, and `db/backups` dumps can outlive a deletion; `/privacy` Section 9 says some information may need to be retained, and backup retention is not yet specified.
- **Deferred by the user (not started):** screen-reader refinements to the resume picker, and a copy tidy (Step 3 description and placeholder, placement of the unpaid acknowledgement, the hardcoded "5th year in 2026–27").

---

## Product / legal gaps

- **Custom domain `ezesports.org`:** `CANONICAL_APP_URL` in `app/lib/constants.ts` is now `https://ezesports.org`, and the sitemap/`metadataBase` follow it. Checked 21 Dec 2026: Vercel serves the apex and redirects `www` to it ([incidents](incidents.md) #30). The old `ez-esports.vercel.app` host returns 404 rather than redirecting, so old links to it are dead. Tracked with the SEO work in [issue #244](https://github.com/EZ-Esports/website/issues/244).
- **Parental media release / NY Ed Law § 2-D and rules/Parents' Bill of Rights are unmerged.** `origin/feat/issue-105-league-rules` and `origin/feat/issue-106-parents-bill-of-rights` are not ancestors of `main` (`9603475`, `8215457` live on those branches). `/terms` and `/rules` exist on main; check the branches before assuming their content is what ships.
- **Advisor roster RBAC — not in the repo.** Form collects advisor fields; there is no advisor-scoped permission model. Access is twelve `MANAGE_*` flags plus `ADMINISTRATOR`.
- **Apply wording mismatch.** Header CTA and page `<title>` (`apply/page.tsx`): “Apply to Play” ([spec-068](spec-068-nav-bar-rework.md)). Apply heading: “Submit Interest” (`3afc647` #94, `f9eeabc` #95). `/about` hero and bottom CTAs still “Apply Now”; footer link label is “Apply.”
- **Student-founded vs student-run.** Homepage heading/pillar `3959d7e`. Footer, `/privacy`, `/terms` still say “student-run.” Body copy on the same homepage section says “student-led.” `/about` scoreboard, operations card, and “Ten Student-Run Divisions” heading still say student-run.
- **Destructive admin color token.** PR #13 kept raw `red-*` for destructive actions (e.g. `ImageUpload`, `InviteRow`, `ProvisionInviteTab`); noted for a later token pass, not done.

---

## Tooling dual-maintenance

- **Skills live in two trees:** `.claude/skills/` (`36ab5fc`) and `.gemini/skills/` (`d217ef8` #54, Antigravity). Same names: `implement`, `review-loop`, `ui`, `uiux`, `create-artifact`, `cleanup`. Editing one copy does not update the other. `.agents/` is gone at HEAD (early `website-ui-standards` lived there).
- **`docs/QUICKSTART.md` is behind the product.** It still presents `constants.ts` as the data source, a public roster route, and a `[game]/page.tsx` hub. Use [product.md](product.md) + `schema.ts` for current shape; use QUICKSTART for `npm run dev` and `db:seed-owner`.
- **February schema leftovers.** No `match_details` JSONB, no `team_staff`/`org_staff` split, no unified `people` for players. `people` is leadership-only.
- **No `.github/dependabot.yml`**; alerts are manual PRs.
- **Next.js agent-rules block** in `CLAUDE.md` is regenerated by `next dev` — treating it as hand-edited source fights the generator.
- **Remove `experimental.reactDebugChannel: false`.** Added `f5e26ed` on Next ^16.2.6 for a Firefox dev refresh loop; comment says remove after stable 16.3+. Still present in `next.config` while `package.json` is `next` ^16.3.8 — verify whether it is still needed before deleting.

---

## Team role editor: permission bits the actor lacks

Still true after the PR #218 follow-ups ([spec-013](spec-013-staff-portal-ui-overhaul.md), incidents section 17): permission bits the actor lacks are disabled and are left out of the saved bitmask, so saving a role that holds one removes it (unless the escalation guard rejects first). Preserving them would need a server-side merge, because `updateRole` rejects any submitted bit the actor lacks.

## Staff portal follow-ups from spec-013 (need behaviour changes)

- Inline-create pages (Schools, Sponsors, Gallery) could move "Add …" into a header button that opens a dialog, which needs close-on-success wiring in `AddEntityForm`.
- `LeagueSetupClient`, `TeamManagerClient`, `StaffRow` and `InviteRow` still use `window.confirm` for destructive actions; they could reuse the `ConfirmDeleteButton` dialog.

## Dependency drift

- `eslint-config-next` is pinned at `16.1.0` in `package.json` while `next` is `^16.5.2`. Lint passes, but the two should be aligned in a separate dependency pass (left untouched in the Dependabot #71 security bump to keep the diff minimal).

## Gallery thumbnail rollout (spec-014)

- Migration `0046_gallery_image_thumbnails` is **applied** in production; `npm run db:backfill:gallery-thumbnails` has only been dry-run (it then saw 3 own-folder rows; the extended backfill also covers 29 legacy root-key and 3 local-static live rows). Run it dry first, then `--apply`, then save any gallery row in `/admin/gallery` to refresh the Data Cache. Until then existing rows show full-size files (unoptimized). Not re-verified against production since.
- **Thumbnail backfill for the 98 live gallery rows: resolved 2026-12-18 ([spec-070](spec-070-gallery-egress-limits.md)).** Run with `--apply` after a scoped backup; 98 thumbnails written, none missing. Still to do by hand: save a gallery row in `/admin/gallery` so the Data Cache serves the thumbnails if that has not been done. After any future bulk import, check the `/admin/gallery` missing-thumbnail warning.
- **Egress follow-ups not started:** sponsor logos, leadership avatars and the handbook are unverified suspects; Supabase usage logs have not been inspected to confirm the split.
- **The lightbox still loads full originals** (three are about 2 MB each). Grids and the marquee now bound how many load, but opening a photo downloads its original.
- Sponsor logos and leadership avatars stay unoptimized without thumbnails; revisit only if they grow. New uploads are shrunk to display size ([spec-071](spec-071-display-image-shrink.md)).
- **One-time shrink of existing logos/avatars: done 2026-12-18 ([spec-071](spec-071-display-image-shrink.md)).** 39 files shrunk, 0 failed; originals are in the gitignored `db/backups/display-images-2026-12-18` (keep until the owner is satisfied, then delete). Re-run `npm run db:shrink:display-images` (dry run first) only if large files get into Storage another way. Sponsors currently have no logos.
- The other tsx db scripts that import `app/lib/db` (seed-gold, seed-leadership, backfill-leadership, seed-owner, storage-clean) likely hit the same `server-only` launch crash (incidents section 20); decide whether to add `--conditions=react-server` to them (only the gallery thumbnail backfill has it today).

## Manager portal tour (spec-015)

- Migration `0048_school_manager_tour_completed` (adds nullable `school_managers.tour_completed_at`) is **applied to production** (14 Oct 2026, right after merging #227). Remaining: run the manual checks in spec-015 against real data (first visit, completion stamped on all of a person's rows, second manager at the same school still sees it, staff admin sees no tour). Staff admins with no `school_managers` row never auto-start the tour but can still replay it from the Tutorial button (confirmed by reading `PortalTour.tsx`; deliberate).
- `drizzle-kit generate` aborts because `db/migrations/meta/0041_snapshot.json` and `0042_snapshot.json` point at the same parent snapshot; migrations 0043-0048 were hand-written. Repair the snapshot chain so future migrations can be generated.

---

## Open GitHub issues

Tracked on GitHub; listed here so a later agent knows they exist. Check `gh issue list` for the current state.

- [#224](https://github.com/EZ-Esports/website/issues/224): move manager invites out of `player_invites`. Shipped in #252 ([spec-018](spec-018-manager-invites-table.md)); migration `0049` was applied to production on 18 Oct 2026 after a full backup. Resolved.
- [#228](https://github.com/EZ-Esports/website/issues/228): hide incomplete season outcomes on public views. Implemented in [spec-022](spec-022-hide-season-outcomes.md) (PR #261); migration `0051` is applied to production. Staff must press "Publish season" (renamed in [spec-049](spec-049-publish-season-hides-matches.md), which also hides the season's matches) for each active season once its data is complete. Retiring a season (explicitly or by activating a new one) publishes it in the same write. Open: tournament brackets and tournament rows in Latest Results are not gated.
- [#229](https://github.com/EZ-Esports/website/issues/229): redesign the school manager portal UI to reduce friction (spec-016 shipped a first polish pass).
- [#230](https://github.com/EZ-Esports/website/issues/230): managers can view previous seasons outside their provisioned season. Resolved for the portal by [spec-019](spec-019-manager-portal-season-scope.md), refined by [spec-026](spec-026-manager-season-by-name.md) (season resolved by name) and [spec-028](spec-028-manager-past-season-view-only.md) (inactive seasons view-only), PR #267. Invite scoping is still open, see "Manager portal season scope" below.
- [#233](https://github.com/EZ-Esports/website/issues/233): school manager logins should not get a `staff_members` row when they reach `/admin` or `/login`. Fixed in [spec-023](spec-023-manager-no-staff-row.md) (PR #264): no row is created for managers; the staff login rejects them and `/admin` routes them to `/portal`. Open: manager staff rows created before the fix remain and are not cleaned up automatically.
- [#240](https://github.com/EZ-Esports/website/issues/240): link school names in Season standing and the Standings tab to team pages.
- [#241](https://github.com/EZ-Esports/website/issues/241): show high school alongside university on leadership cards.
- [#242](https://github.com/EZ-Esports/website/issues/242): in-site match reporting instead of Discord text channel reporting.
- [#243](https://github.com/EZ-Esports/website/issues/243): school roster locking on the manager side.
- [#244](https://github.com/EZ-Esports/website/issues/244): SEO (canonical domain, metadata, sitemap, structured data, measurement).
- [#247](https://github.com/EZ-Esports/website/issues/247): Riot Sign-On (OAuth) and consent for student onboarding. On hold until Riot approves the production key.
- [#248](https://github.com/EZ-Esports/website/issues/248): ingest Riot match data from consenting students, plus a WebSocket/realtime layer. On hold, depends on #247 and the production key. The interim path is [#290](https://github.com/EZ-Esports/website/issues/290) ([spec-038](spec-038-match-results-from-game-data.md)): HenrikDev (unofficial) behind `MatchDataPort`; #247 and #248 are unchanged and remain open.
- [#249](https://github.com/EZ-Esports/website/issues/249): Discord OAuth and server join are built for players ([spec-033](spec-033-discord-oauth-onboarding.md), PR #281) and for school managers ([spec-035](spec-035-manager-discord-oauth.md), required for everyone, all self-reported Discord code removed). Still open: role assignment (`syncMemberRoles` is a stub), live guild re-check at roster time, the owner-run purge of pre-OAuth test data (rows with unverified Discord ids), and Discord app/bot setup plus env vars on staging and production.
- [#250](https://github.com/EZ-Esports/website/issues/250): trim manager and student onboarding form questions (needs Edison's input).

## Onboarding draft and season defaults (spec-017)

- (fixed in [spec-035](spec-035-manager-discord-oauth.md)) `saveOnboardingDraft` used to replace the invite's whole `submission_draft`, dropping the admin-seeded `managedGames` and `isPrimaryContact`. For manager invites the server now keeps the existing values of those two keys over anything the browser sends, and fills `academicYear` from the seed only when the wizard sent none.
- (Resolved in spec-019: the hard-coded `'2025-2026'` default is gone; manager seasons are `YYYY-YY` and default to `DEFAULT_MANAGER_SEASON`.) Bump or derive it from today's date in a separate change.
- The graduation-year and season option lists are static and need a yearly edit in the join `types.ts`.

## Manager portal season scope (spec-019)

- **Invite scoping: resolved by [spec-047](spec-047-invite-season-scope-and-enrollment-eligibility.md) (#253).** `player_invites.season_id` exists; managers see and review only invites of their season. Still to do: apply migration `0056` to production (backup and owner go-ahead first, before the code deploys). Legacy invites the backfill could not place stay NULL and are hidden from managers.
- **#233 interplay.** Managers can still hold role-less `staff_members` rows (legacy, or granted deliberately). The portal's staff-admin check is the ADMINISTRATOR permission only, so those rows do not widen access; keep it that way. New manager logins no longer create such rows (spec-023).
- Renaming a season in League Setup silently re-maps or orphans managers whose `academic_year` matches the old or new name (spec-026 open item): there is no cross-check or warning.
- [#266](https://github.com/EZ-Esports/website/issues/266): approving a player invite with an explicit `rosterId` checks the roster's school but not that the roster's game matches the invite's game. It stays inside the manager's school, and the roster's own season and lock are enforced. Tracked separately for the player-invites PR.
- Existing seasons with free-text names (for example `Spring 2025`) stay editable but never match a manager; rename them to `YYYY-YY` in League Setup for managers to see that season.

## Season roster lock (spec-020)

- Migration `0050_season_rosters_locked` was applied to production on 18 Oct 2026 (before #256 merged). Resolved.
- The lock is per season with no actor or reason recorded, and no scheduled auto-lock.
- Invite approval is refused whenever the game's season is locked, even if it would have enrolled nobody; revisit if staff want approvals to continue during a lock.

## Student Handbook page (spec-021)

- Unverified in production: a real Supabase upload being read by pdf.js (public-bucket CORS) and the `?download=` filename behavior. On any pdf.js failure the page shows the bundled pages plus an Open PDF link.
- The stored handbook is capped at 4 MB (Vercel body limit). Picks up to 50 MB are shrunk in the browser by recompressing large raster images; a PDF still over 4 MB after two passes (for example mostly vector or CMYK/indexed images, which are skipped) is refused with its size. A signed direct-to-storage upload would lift the cap. Compression was exercised in the dev server on the real file but no upload was made. No "remove PDF" button, only replace.
- **Handbook egress ([spec-073](spec-073-handbook-egress.md)):** after merge, staff must re-upload the handbook once so its JPEG photos are recompressed (the live 1.54 MB file is unchanged until then); per-page loading already helps. Later option: extract text and links at upload time and store them, so search and Read as text would not need the full file. Unverified: the real Network behaviour of range reads on Supabase and the browser encoder's actual saving.
- The bundled page images and text (`public/handbook/`, `app/lib/handbook-pages.ts`) are the 2026-27 edition and go stale each season. pdf.js standard-font/CMap data is not bundled.

## Schools roster view (spec-024)

- **Staff roster editing lives in Schools & Rosters ([spec-027](spec-027-schools-roster-editing.md)).** The old gap (no staff UI to create or edit members, teams or rosters) is closed. Still absent by choice: deleting a member, unregistering a team, and editing a member's email or school from the staff UI (the actions were dropped with `RosterExplorer`).
- **Roster-only roles cannot reach the view.** The page requires `MANAGE_ROSTERS`, but it is reached from Schools, which needs `MANAGE_SCHOOLS`. A role with only `MANAGE_ROSTERS` can open the URL directly but has no nav path.

---

## Onboarding consent (spec-029)

- **Migration `0052` was applied to production on 2026-10-23**, after PR #269 merged and with a fresh pre-migration backup (`members`, `schools`). Verified read-only afterwards: `onboarding_consents` exists with 15 columns and 0 rows. Onboarding submissions were failing on the missing table in the window between the merge and the migration. No real submission has been run end to end against the deployed site yet.
- **Legal to confirm:** adults currently see only the Terms of Service acknowledgment (the supplied form is a guardian authorization). Confirm that is sufficient, and whether managers or adults need anything else.
- **No staff view or export of consent records**, no guardian confirmation email, and no re-consent for members onboarded before `0052`.
- [#274](https://github.com/EZ-Esports/website/issues/274): (closed 25 Oct) manager portal match visibility ([spec-031](spec-031-manager-matches-view.md), PR #275) and reschedule requests ([spec-032](spec-032-match-reschedule-requests.md), PR #276; migration 0053 applied to production 25 Oct, live check passed). Follow-ups: [#277](https://github.com/EZ-Esports/website/issues/277) (friendly duplicate-request message lost) and [#278](https://github.com/EZ-Esports/website/issues/278) (foreign-key name truncated); `seasons` has no end date, so "complete before the end of the regular season" is not checked; nothing records "both teams already agreed to the original date"; the staff approval step may be dropped later (see spec-032). Decisions (24 Oct): no draft state (managers see a match as soon as staff create it); opponent manager confirms in the portal; a requester may cancel until the opponent has agreed; portal-only notifications (Discord bot pings later); all managers of the season may act, one manager per school; rules follow rules page 4.3 (72h, two proposed times at least an hour apart). Rules page 4.2 still says a 15-minute grace period while the official slide says 10 minutes: unresolved.

---

## Roster move (spec-034)

- **One-tier rule is app-level only.** An advisory lock plus a check inside the transaction, no database constraint. Seed scripts and hand-run SQL bypass it, and rows that violated the rule before this change remain. A cleanup query (members with `players` rows on two rosters of one team) has not been run against production.
- **Thrown manager errors are masked in production (confirmed).** Next.js omits the message of an error thrown from a server action, so the move, enroll and invite-approval rejections are now returned results. The neighbouring manager actions (`removePlayerFromRoster`, `updateRosterPlayerRole`, `emergencySwapSub`, `deleteSchoolRoster`, `createSchoolRoster`) and the authorization / lock / view-only guards still throw, and the client shows `err.message` with `alert`; if a message there matters, convert it the same way.
- **Not seen in a browser.** The Move control and its notice were verified by unit and render tests only.
- **Seam has no consumer, and does not see everything.** `notifyRosterMembershipChanged` is a no-op until the Discord role feature lands. Game and season deletes (database cascade), the seed/ingest scripts and manager `deleteSchoolRoster` never call it, so the consumer needs a periodic reconcile.
- **Roster size limits are app-level and not retroactive.** Now 10 players and 5 subs ([spec-048](spec-048-roster-size-10-and-five-subs.md); was 7 and 2). No database constraint (seeds and hand-run SQL bypass them), and rosters already above 10 players or 5 subs are left alone. A query listing them has not been run against production. Staff are held to the caps with no override; if the owner wants one it should be an explicit, audited action. Games with a different roster shape (for example tournament-model games) share the same constants; confirm with the owner.
- **Captain rule is ambiguous.** "One captain per team" is enforced per roster today (database index); the owner has not confirmed whether it should also span Varsity and JV. Captain behaviour was deliberately not changed with the caps.

---

## Onboarding test data purge (spec-036)

- **Run on 2026-10-27 (database only).** The owner ran `npm run db:purge:onboarding-test-data -- --execute` after reviewing the dry run; 36 rows deleted, 0 Auth users (see the run record in [spec-036](spec-036-onboarding-test-data-purge.md)). CI never runs it. Follow `docs/dev/PURGE-ONBOARDING-TEST-DATA.md` if it is ever needed again, and set `NODE_OPTIONS=--tls-max-v1.2` on a network where Node 24's TLS 1.3 handshake to supabase.co hangs.
- **Refresh the Data Cache afterwards** (tags `members`, `players`, `rosters`, `teams`, `schools`, `matches`, `people`, `leadership`): a script cannot call `updateTag`.
- The run is recorded here and in the timeline. Consider removing the script (`db/purge-onboarding-test-data.ts`, its tests and the PGlite devDependency) now that it has served its purpose; it stays only if a future purge is likely.

---

## In-app confirm dialogs (spec-037)

- **Not seen in a browser.** The dialogs were verified in jsdom only. Check the portal's dark dialog, 44px targets at phone width and the exit animation in a real browser before merge.
- **`alert()` and `prompt()` remain.** `SchoolPortalClient` still uses `alert()` for remove-player and role-change failures (and other portal and admin forms may); they share the same auto-dismiss problem as `confirm()`. The lint rule bans only `confirm`. Convert them to the roster notice or an `AdminNotice` and widen the rule.
- **Component test setup is new.** jsdom, Testing Library and jest-dom are dev dependencies, enabled per file with `// @vitest-environment jsdom`; the older render tests still use `renderToStaticMarkup` in node.
- **Dialog error vs toast on League Setup.** A failed game or season delete now shows its error in the dialog rather than a toast; revisit if staff expect the toast.

## Match results from game data (spec-038, #290)

- **Migration 0054 applied to production (28 Oct 2026).** `npm run db:migrate` with `SEED_ALLOW_REMOTE` set and `PG_DUMP` pointing at a PostgreSQL 18 `pg_dump.exe` (the repo's default candidates did not find it); the five new tables exist with RLS on. Still open: set `VALORANTAPI` in Vercel as well as the local `.env`, and compare the zod schema with one real Henrik match response (never verified, including how surrenders appear).
- **The Henrik response shape is unverified against a live payload.** The schema follows the published v4 docs; a real match should be fetched once and compared. MVP is derived (top score on winners / losers), not an API field; confirm against tracker.gg.
- **Roster rule is strict:** every player on each side must be on one school's roster (starters or subs; no fixed team size since spec-052), otherwise the game is refused naming the non-roster Riot IDs. Rosters are assumed locked after finalization; submission does not itself check the season lock. A game rejected by the per-game checks is not cached, so resubmitting it requests it again. There is no scheduled-start check any more (removed in spec-052).
- **Matching is by Riot `Name#Tag`**, not PUUID; renamed accounts or a roster without Riot IDs will be refused ("The Red team has a player who is not on the roster: ..."). Consider storing PUUIDs.
- **No browser check yet** of the submit and scoreboard dialogs (desktop and phone width).
- **No staff-facing UI** for this on `/admin/matches`; no public match page. Henrik retains matches for a limited time, so late submissions fail with not found and fall back to manual entry.
- **`match_result_attempts` grows by one row per fresh submission or Check again.** Rows older than one hour are deleted opportunistically inside `reserveSubmissionAttempt`, so the table stays small; staff admins are throttled the same as managers (no exemption). A pending submission whose retry is refused as invalid is cancelled, not left waiting.

## Onboarding offensive-content screen (spec-040)

- **Migration `0055_onboarding_content_flags` was applied to production on 2026-10-28** (PR #304 merged first; dry run inside a rolled-back transaction on the production database, which also proved the SQL idempotent; then `npm run db:migrate` with a fresh scoped backup of `members` and `schools`). Verified afterwards: migration count 50, 9 columns, both indexes and RLS present, 0 flag rows, `members` unchanged at 838.
- **Not verified:** the wizard warning, roster badge and managers dialog have only been seen on local mock pages (not against real onboarding data); savepoint behaviour is covered through the query-builder stand-in and PGlite, not the Supabase pooler; no phone-width check.
- **Detector limits:** word lists are reasonable coverage, not an audit by native speakers; expect false positives to report (add to `INNOCENT_WORDS` or move the term to `word`) and misses. No profanity check on staff-typed invite names, portal free text, or emails.
- **No roster filter / cross-school queue** for flagged info; only the per-row badge, the roster header count and the managers dialog badge. The review action records the reviewer's email but there is no un-review.
- **`drizzle-kit generate` is still blocked** by the duplicate snapshot parent (above), so 0055 is hand-written like 0043-0054.

## Discord second tab (spec-041)

- **Unverified in real conditions:** real Discord OAuth, real browsers' pop-up blockers (Safari/iOS in particular), in-app webviews and embedded browsers (may not support `window.open` or `BroadcastChannel`; they rely on the same-tab fallback, the focus/5 s cookie re-check and the closed-tab poll), and real two-tab messaging. Tests are jsdom and mocks only; the UI was not checked in a browser.
- `window.close()` from the finished tab only works for tabs the wizard opened; otherwise the person closes it from the on-screen instruction.
- A callback with an expired or missing flow cookie shows a plain error page in the second tab and sends no message; the wizard tab recovers through Cancel, closing the tab, or the ten-minute cap.

## Roster removal cleanup (spec-042, merged in PR #305)

- **Rehearsed on PGlite only.** The helper's SQL is exercised in memory (`roster-removal-pglite.test.ts`), including the FK-restrict race and a dropped optional table. `FOR UPDATE` and nested savepoints through the Supabase transaction pooler (port 6543) are not verified; nothing ran against any real database.
- **Implicit removals not covered.** Deleting a game or season cascades teams, rosters and players without the app reading them, so their members are not cleaned and `notifyRosterMembershipChanged` is not called; deleting a school is a soft delete and leaves members. Orphans left by those paths (and any created before spec-042) can be swept by the spec-036 purge script; a generic sweep job was not built. The spec-034 move keeps the `players` row, so it needs no cleanup. Staff roster delete does run the cleanup (it is already refused when the roster has matches).
- **History detection is heuristic.** Nothing references `players.id`, so "has match history" is inferred from the removed roster's scored/live/completed matches, stored games, and name / in-game name / Riot id matches in standings, MVP text and Valorant scoreboards. A member or PUUID link on `valorant_game_players` would make it exact (see spec-038's PUUID note). Loose name matches keep more records than strictly needed; they never delete one that should stay.
- **Kept members keep their spent invite.** There is no UI for staff to purge a kept student on request.
- **`onboarding_content_flags` is covered** (added after #304 merged): counted in the helper's `deleteMember`, named in the confirmation copy, and in the mocked and PGlite tests. The spec-036 purge script still relies on the member FK cascade for it (see the comment on `DELETE_ORDER`).
- `manager_invites` and `school_managers` have no email column, so the case-insensitive email match applies only to `staff_members` and `people`; managers are matched by member link, and manager invites also by intended name at the member's school.

## Managers who also play (spec-043, #296, merged in PR #308)

- Not verified in a browser or with real Discord/Supabase; component and pipeline tests only.
- Members are matched by email only. A person who uses a different email on a second invite but the same Discord account is still refused with `discord_already_linked`; matching by Discord was deliberately not added.
- `upsertMemberRecord` overwrites `members.school_id`, so a person who uses an invite from a second school is moved to it (existing behaviour, now reachable for managers who play).
- The manager is not auto-rostered: they approve their own application in the portal queue (subject to the roster lock and season scope).
## Google Form onboarding (spec-051, #322)

- **Owner steps left after the 31 Oct rollout.** Code is deployed, `0057` is applied and `GOOGLE_FORM_WEBHOOK_SECRET` is set in Vercel. Still to do: confirm the form link and entry id on `/admin/onboarding-form`, press Generate script and paste it into the real form's Apps Script, add the `WEBHOOK_KEY` script property (the key shown on that page, derived from the secret) and the `onFormSubmit` trigger.
- **Never tested against a real Google Form or Apps Script** (only locally, with the webhook called by hand). First real run should add the trigger, submit a test response from a pending invite's prefilled link and watch the completion count.
- **No manual staff override** for a missing completion. `source = 'manual'` is reserved in the table and unused. Add a staff action if a student's Google trigger ever fails.
- The webhook's failed-auth rate limiter is the existing in-memory one (`rate-limit.ts`): per serverless instance, reset on cold start, not shared. Best-effort only; valid callers are never counted. Replace with Upstash together with the other limiters.
- Swapping the Google Form needs the script and `WEBHOOK_KEY` pasted into the new form and its trigger authorized (each form has its own Apps Script); the old form's trigger should be deleted. Documented on the staff page.
- **Second invite vs "Limit to 1 response".** If the form owner enables Google's "Limit to 1 response" (sign-in required), then because completions are per invite, a person with a second invite (another game or season) cannot submit the same form again and cannot get a second completion. Needs a new form per round, response editing, or the manual override (not built).
- **Prefill with sign-in required is untested.** If the form owner requires sign-in, whether a pre-filled link still carries the verification code has not been tried against a real form; the checklist's test step is where it would show.
- The wizard hides the form step when the page-load lookup fails; the server's `onboarding_form_required` rejection reveals it.
- The wizard step was exercised in a browser locally; the staff page was not looked at.
- The role editor drops retired bit 12 from a role only when that role is saved; stored masks are not rewritten by the migration.
- Retiring the bit left `Permissions` with a gap at 12; new permissions start at 13.

## Generate season follow-ups (spec-046)

- The lock, bulk inserts and UI have not been exercised against a real database or in a browser.
- Week 1 date and the fixed 8 PM ET slot are the only schedule inputs; holidays and per-week skips are not modelled.
- `createMatch`/`deleteMatch` do not lock the season row, so a hand-scheduled match racing Generate's commit can slip in between its check and insert (spec-046). Left as is; revisit if it ever happens.

## Reschedule without staff approval (spec-054)

- Any `match_reschedule_requests` rows already in `pending_staff` in production are stranded: nothing can approve or decline them any more, and they still block a new request on their match (open-request unique index). They need a manual look (query `status = 'pending_staff'`, then move the match by hand and set the row to `approved`/`declined_staff`, or cancel it). Not checked here, since this work never touched the production database.
- The spec-032 Known limit (a user managing both schools of a match can request and accept alone) no longer has staff approval as a backstop.
- Not exercised against a real database or in a browser.

## Staff acting in the portal (spec-055)

- No explicit "acted as staff" flag is stored; a staff action is identifiable only by its user id (the reschedule and result rows hold the staff user, the school columns the viewed school). Add a column if reports ever need to filter on it.
- The confirm dialog stacking on top of the reschedule and result modals has been tested in jsdom only; check it in a real browser as a staff admin.

## School email and student ID (spec-056)

- **DEPLOY ORDER: apply migration `0058` BEFORE deploying; the code does not degrade without it.** Before production: apply migration `0058` first, confirm the `student-ids` bucket exists and is private (the migration creates it only if the migration role can write the `storage` schema; otherwise create it by hand: Public off, 5 MB, image/jpeg, image/png, image/webp), then deploy. Never applied or tested against production by the implementer.
- The school email is typed, not verified; staff comparison with the ID is the only check. If NYCPS ever allows Google sign-in, replace it with OAuth.
- No staff approve/reject step for the ID yet, and no retention rule beyond "deleted with the member or invite" (decide how long to keep ID photos of accepted students).
- Student ID view audit rows are in `staff_audit_logs` (`student_id_viewed`); there is no UI to read them.
- Roster pages select `members.school_email` and the ID flag reads `student_id_uploads`, so both fail loudly until `0058` is applied. No graceful degradation is intended.
- The orphan sweep has no scheduler (a cron route calling `sweepOrphanStudentIds` is a follow-up); photos orphaned by an expired invite wait for the next upload, removal or purge.
- Plus-addressing is not canonicalised for the school email (`a+1@` and `a@` are different to the unique index).
- A chunked upload skips the early `Content-Length` 413 (the 4 MB check after reading still applies).
- Not exercised against real Supabase Storage or in a browser.
- Dev-only local student ID storage (`STUDENT_ID_STORAGE=local`, `STUDENT_ID_LOCAL_DIR`) exists for local testing only; it is guarded against production and a non-loopback database (spec-056). Files in that directory are never cleaned by anything except the same sweep paths, so delete the directory by hand when done.

## School-owned rosters and season membership (spec-060)

- **Applied to production 6 Nov 2026** (0060 before the deploy, 0061 after; record in spec-060 "Rollout record"). The deploy-order and rehearsal items are resolved. Later migrations must have a journal `when` above 1790882000031.
- **Open: Supabase RLS behavioral verification.** The 0061 policy and `roster_standings` view rewrite for the anon/authenticated roles was reviewed only; check as anon and as an authenticated user that public reads and manager reads return what they did before.
- **Open: admin and manager portal smoke test.** Not exercised after the rollout (needs sign-in).
- **Cleanup:** the backups taken for the rollout live in `db/backups/` and hold student PII (gitignored); delete them once no longer needed.
- 0060 step 5(b) added membership rows for schools with an archived standings snapshot (one row: teams 167 -> 168) and step 6 gave every membership its missing rosters (archived seasons included, empty rosters; the user accepts that these schools now appear in the public directory). The admin dashboard "teams without a roster" warning counts active seasons only.
- `db/verify-roster-backfill.ts` reads `teams` and is not meant for use after 0061 (`teams` is gone).
- Opponents' derived standings (the `roster_standings` view) keep counting played matches against a removed school by design.
- The local dev server (`npm run dev:local`) runs the app on one database connection; a transaction that waits on a second connection would hang there (PGlite limit, not production).


## Manager create-roster (spec-061)

- Resolved: `createSchoolRoster` now refuses non-staff callers (`Only EZ Esports staff can create rosters`), so the manager Create Roster control is enforced on the server as well as hidden in the UI. Not yet merged or deployed.

## Password reset links (spec-064)

- **Resolved: migration `0062_password_reset_links.sql` was applied to production on 14 Nov 2026** (new-table-only; dry run in a rolled-back transaction, then `npm run db:migrate` with its automatic full-schema backup; verified 56 migrations, RLS on, 4 indexes, table empty). PR #344 merged first, so the reset dialog briefly had no table behind it between merge and migration.
- **Open: not exercised against a live Supabase project.** Unverified there: `auth.admin.updateUserById` with a password, and that the pooled database role may `delete from auth.sessions` (if not, the reset still works but old sessions are not ended; the failure is logged as "could not revoke existing sessions"). Access tokens already issued live until their normal expiry.
- Not checked: a Supabase-level ban (`banned_until`) on the target. The in-process rate limiter resets on cold start; a persistent store would be the upgrade (same note as the login limiter).
- The admin dialog was type-checked and unit-tested but not viewed in a browser (needs sign-in and the migrated table).
- **Deliberate gap: no staff-account password reset.** Managers have no other recovery path; a staff password can be reset by an Owner in the Supabase dashboard. Re-enabling is a small change (add `'staff'` to `enabledKinds` in `app/lib/password-reset/server.ts`, a `kind` parameter on the actions and a menu item on `StaffRow`), with no migration.

## JV subs in Varsity results (spec-067)

- **Rules page not reconciled (owner decision).** `/rules` 1.3 limits Varsity to its "primary starting roster and registered substitutes", bars playing both tiers in one match week and locks a JV player to Varsity after three call-ups; 1.5 requires mid-season substitutions to be approved 48 hours ahead. The upload check enforces none of the last three and does not count call-ups.
- **No minimum of Varsity players (decided 5 Dec 2026: keep as is).** A side made entirely of JV players is accepted for a Varsity match, so pasting the JV game IDs into the Varsity match between the same two schools completes it; the later JV submission is then refused as already counted, and staff have to fix it. The owner chose not to require a match-roster player per side.

## Sponsors support page (spec-077)

- **About page live counts (low priority).** `/sponsors` and About both show the published "40+ Schools" and "1K+"/"1,000+" students (owner's choice, 21 Dec 2026). Read-only on 21 Dec 2026 the DB held 30 schools that had joined a season and 978 distinct non-coach students. About still fetches unused `_schoolCount`/`_playerCount`; revisit if the published figures should become live.
- **Bundled logos are a fallback only.** If staff upload a logo in `/admin/sponsors`, it replaces the bundled one; a new sponsor needs either an upload or a new entry in `app/lib/sponsor-logos.ts` with a single-colour file.

## Public page caching (spec-078)

- Resolved by [spec-079](spec-079-season-pages.md): standings, schedule, bracket and archives are cached.

## One page per season (spec-079)

- **Watch Vercel after deploy.** Cache headers and tag targeting were checked with `next start` on a local database, not on Vercel; no signed-in admin save was run end to end.
- **Tournament data has no in-app editor**, so a scripted change to a past bracket shows after up to a day (or purge the cache).
- **`fetchMatchesPage`** (`app/lib/match-actions.ts`) has no public caller any more; it and its tests can be removed.
- **Local sample seed uses game slug `tetris`**, but tournament queries expect `tetr-io`, so `/tetris/bracket` is empty on a freshly seeded local database.
