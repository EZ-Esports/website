# spec-079: One cached page per season

## Context

[spec-078](spec-078-public-page-caching.md) left `/[game]/standings`, `/[game]/schedule`,
`/[game]/bracket` and `/archives` rendering per request, because they read `searchParams`.
Vercel Hobby CPU was still the constraint. Teams & Rosters and the school pages were cached but
showed every season on one page. The owner's decision: one page per season, the same way on
every view.

## Design decisions

### URL scheme

The current season (the active one, else the newest) is the bare URL. Every other season has its
own path under `seasons/`. A school slug only ever follows `teams/`, so it cannot collide with a
season or a view.

| Current season | Another season |
| --- | --- |
| `/{game}/standings` | `/{game}/seasons/{season}/standings` |
| `/{game}/schedule` | `/{game}/seasons/{season}/schedule` |
| `/{game}/bracket` | `/{game}/seasons/{tournament slug}/bracket` |
| `/{game}/teams` | `/{game}/seasons/{season}/teams` |
| `/{game}/teams/{school}` | `/{game}/seasons/{season}/teams/{school}` |
| `/archives` (first game) | `/archives/{game}` |

`seasonPath()` in `app/lib/season-routes.ts` builds them all. The current season's `seasons/`
address redirects to the bare one. An unknown season of the standings, schedule or bracket (or a
season with no tournament) redirects temporarily to the current page; on Teams and school pages it
is a 404. The archive links a bracket only for a season that has a tournament. A school's bare page shows the
current season, or its latest one when it is not in the current season.

Old `?season=`, `?tournament=` and `?game=` links, and the standings and schedule of tournament
games, are router redirects (`app/lib/legacy-redirects.ts`, in `next.config.ts`), so none renders
a page. Rules keyed on `?season=` or `?tournament=` are temporary (307), so a browser does not
remember where a renamed season led. The router passes the old query on and the pages ignore it.
Only views with in-page filters (standings, schedule, teams) remove it from the address; on bracket
and archive pages it stays. `SeasonSelect` never carries it to the next page, where the router would
redirect on it (`carriedQuery`).
A query value becomes part of the `Location` header only when it looks like a season name or
tournament slug (letters, digits, space, `_.-`, starting with a letter or digit): `..` looped and
non-ASCII answered 500. Anything else renders the current page.

### Filters

Division, sort, search, role and captains-only run in the browser (`useUrlFilters`). The page is
prerendered with the defaults, the address is applied after hydration and rewritten with
`history.replaceState`, so `?division=JV` can be shared. `useSearchParams` sits in an empty
component with its own Suspense boundary; anywhere higher it would turn the content into client-side
rendering. A past season's schedule carries every match and pages them in the browser, so its sort
and "Load more" need no request (`fetchMatchesPage` is no longer used by the public site).

### Revalidation

Bare routes: `revalidate = 1800`. Season routes: `revalidate = 86400`. Archives: 1800.

Pages are targeted by tag (`app/lib/season-tags.ts`, `app/lib/revalidate-seasons.ts`):

| Tag | Carried by | Expired by |
| --- | --- | --- |
| `season:{id}` | that season's pages, and its game's archive | matches, results, reschedules, standings, rosters, players, membership, publish or hide, season edits |
| `season-list:{game}` | every season page of the game, all archives, `/seasons/sitemap.xml` | season created, deleted, renamed or (de)activated |
| `school:{id}` | that school's pages | school edits, joining or leaving a season |
| `school-missing` | school pages that answered 404 | school added, edited or removed |

A school edit also expires every season that names the school (membership, rosters, standings,
brackets). A member rename expires the seasons they are rostered in. If that lookup fails after a
committed write, the whole `(marketing)` tree is revalidated instead.

`tagPage()` attaches the tags with an empty `unstable_cache` entry, and the page reads the database
directly (`app/lib/db/season-pages.ts`), so a regeneration never serves an older data cache entry.

## Invariants and boundaries

- A season page must not call a cached read (`getSeasonsWithGames`, `getCachedSchools`, ...): its
  broad tag would attach to every season's page and any save would expire all of them.
- A new write to anything these pages show must call a helper from `revalidate-seasons.ts`.
- No `catch` around a season page's reads: a database error must never be cached as a page. The
  build prerenders only `/archives` and `/seasons/sitemap.xml`, which use `rethrowUnlessBuild`.
- Values a server component needs must not be exported from a `'use client'` file: it gets a client
  reference, not the value. This broke the schedule at runtime while lint, types, tests and build
  all passed.
- Tournament tables have no in-app editor. A scripted change shows after 30 minutes on the bare
  bracket and after a day on a past one.

## Trade-offs

- A shared filtered link shows the default view until hydration.
- A school page no longer has an "All Seasons" view, and Teams & Rosters no longer has a season
  filter; each season is its own page.
- A save to a season also refreshes its game's archive, which aggregates seasons.

## Verification

- `legacy-redirects.test.ts` (redirects through Next's own matchers), `season-revalidation.test.ts`
  (targeting and route settings), `useUrlFilters.test.tsx` (prerendered content and address).
- `npm run build` with the CI dummy database: every route above is SSG or static.
- `next start` against the local PGlite database: pages answered MISS then HIT with the right
  `s-maxage`; expiring `games`, `seasons`, `schools`, `teams`, `rosters` or `matches` regenerated
  none of them; `season:{past}` regenerated only that season's pages and the Valorant archives.
- Not verified: behaviour on Vercel's CDN, and a signed-in admin save end to end.
