# Working in this repo

## Spec is the 1st point of reference (`spec/`)

The `spec/` directory is the authoritative living memory of this project for all agents:
- **1st point of reference:** Before designing, planning, or implementing any feature, bug fix, or refactor, always consult `spec/` (`spec/timeline.md`, `spec/product.md`, `spec/architecture.md`, `spec/incidents.md`, `spec/open-threads.md`). It documents how the system arrived at its current state, active surface areas, architectural invariants, and why past decisions were made.
- **Targeted fallback:** Use git history (`git log`, `git show`, `git blame`) strictly as an auxiliary fallback when researching a specific, documented gap in `spec/`.
- **Keep it living:** Whenever you finish work, resolve an issue, or merge a PR, update `spec/` (from September 2026 onwards, document architectural changes and features in an incremental `spec/spec-00x-<slug>.md` and register it in `spec/README.md`, record the milestone/PR in `spec/timeline.md`, update `spec/product.md` or `spec/architecture.md`, document failure modes in `spec/incidents.md`, or update `spec/open-threads.md`).
- **One PR per change:** Spec updates ship in the same PR as the work they describe. Write them as they should read once merged (no "open" or "awaiting merge" status), and after opening the PR, push its number to the same branch. Never open a follow-up PR just to mark a spec merged or record a PR number.

## `.env` points at live production

`DATABASE_URL` here is the production Supabase Postgres, not a local or staging
copy. There is no separate environment. Treat any script that reads `.env` as
capable of touching production data — because it is.

Database mutating scripts (`db:migrate`, `db:push`, `db:seed:gold`,
`db:seed:leadership`, `db:seed-owner`, leadership backfill) are gated by
`assertSeedTargetAllowed()` (`db/seed-target.ts`), which refuses to run
against anything but a loopback host unless
`SEED_ALLOW_REMOTE=<exact-hostname>` is set. Both gold archive ingestion
(`npm run db:ingest:gold` / `db:seed:gold`) and leadership backfill
(`npm run db:backfill:leadership` / `db:ingest:leadership`) support
`--dry-run` to inspect the target database and print an entity-by-entity
diff table without taking a backup or executing any mutations. `npm run db:seed`
has been retired because its legacy delete-and-reinsert pattern churned UUIDs and
caused stale-cache empty pages; canonical archive loads must use
`npm run db:ingest:gold` (which upserts without UUID churn).
**Do not treat that gate as permission.** It stops an accident; it does not
substitute for asking the user before running a seed or a migration against
production. Confirm first, every time, even though the code would technically allow it.

If you're testing seed/migration changes, do it against a local Postgres with
an explicit `DATABASE_URL` — never by relying on `.env`.

## The Vercel Data Cache survives redeploys

`unstable_cache` entries (tags: `games`, `schools`, `members`, `teams`,
`seasons`, `matches`, `rosters`, `players`, `tournaments`, `news`, `leadership`, `people`, `sponsors`,
`page-content`, `gallery-images`) are **infrastructure**, not
build output. Redeploying does **not** clear them.

This matters specifically after anything that changes row UUIDs (a
delete-and-reinsert seed, a migration that regenerates ids): cached queries
keep handing out ids that no longer exist, queries succeed and match nothing,
and pages render empty while the database itself is fine. The fix is an
explicit `updateTag(...)` call or a manual cache purge from the Vercel
dashboard — not a redeploy.

A cheap way to force one without new tooling: edit any row through the
relevant admin page and save with its existing values. Every admin action
calls `updateTag` on save.

## PII lives in `sharepoint/` and in pre-seed backups

`sharepoint/bronze_data/`, `silver_data/`, `gold_data/`, any `*.csv` under
`sharepoint/`, and `db/backups/` (full `pg_dump`s) all carry student PII —
names, emails, Discord handles, hometowns, graduation years. This is a public
repo. All of these must stay gitignored.

Before any broad `git add -A` or similar, check `git status` for anything
under `sharepoint/` or `db/backups/` that looks like it shouldn't be there.
`.gitignore` now ignores all nested CSVs (`sharepoint/**/*.csv`), but vigilance
is still required when handling spreadsheet exports.

## Before declaring source data unrecoverable, ask

If a file is missing from the repo, the pipeline, and this machine, that is
not the same as the file not existing. Ask the user directly whether a copy
might exist somewhere you can't search — another machine, an email, a Drive
folder — before stating that data is permanently lost. In this repo's history,
data declared unrecoverable after a local search turned out to be sitting on
the user's machine under a name the search should have caught, and the user
supplied it after being asked plainly.

## Don't trust comments as proof, especially before something destructive

A code comment asserting a safety property (e.g. "this column is null for
every row, so deleting the parent table is safe") is a claim, not a
verification. Before relying on that kind of comment to justify a destructive
action against production, check the live database directly. A stale comment
here was the proximate cause of a data-loss incident: it was quoted back to
the user as a guarantee and never checked against the real table.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
