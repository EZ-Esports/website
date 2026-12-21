# spec-078: Cache public pages to cut Vercel CPU

## Problem

Vercel warned that Hobby's 4 hours a month of Fluid Active CPU was nearly used up.
The root layout awaited `headers()` for the CSP nonce, which made every page on
the site render on every request, crawlers included.

## Decision

Two policies from one builder, `buildCsp(nonce?)` in `app/lib/csp.ts`:

| Pages | Policy | Rendering |
| --- | --- | --- |
| `/admin/*`, `/portal/*`, `/login`, `/accept-invite`, `/reset-password`, `/apply`, `/apply/staff`, `/careers/<slug>`, `/careers/apply/general`, `/join/<school>/<game>` | Nonce, set by `proxy.ts` | Per request |
| Everything else | Fixed, set by `next.config.ts` | Cacheable |

Cached public pages revalidate on admin saves, with 30 minutes
(`revalidate = 1800`) as a backstop on every one of them, `/careers` and
`/handbook` included. Team pages read the database directly, so a roster change
can take up to 30 minutes to show (accepted by the owner). Form and admin pages
are not cached. No `unstable_cache` call sets a lower `revalidate`, which would
pull a page's interval down.

The matcher names only routes that exist (apart from unknown `/admin` and
`/portal` paths). An unknown path such as `/apply/nope` or `/join` serves the
prerendered 404, and a nonce policy would block its scripts. A test fails if a
sign-in or form page is missing from the matcher.

## What admin saves refresh

- News publish, unpublish, archive, delete and edit refresh the article's URL,
  which may hold the old post or an earlier 404.
- The Varsity and JV hubs read the database directly, so no tag reaches them.
  Every action that changes matches, results, standings, seasons, schools, teams
  or rosters calls `revalidateGameHubs()` (`app/lib/revalidate-public.ts`).
  With a `type`, `revalidatePath` needs the `(marketing)` group in the path; the
  earlier calls without it did nothing.
- School edits also refresh the team pages (`revalidateTeamPages()`).
- Staff and portal sign-in and portal sign-out revalidate only their own
  section. They used to call `revalidatePath('/', 'layout')`, which expired
  every cached public page on each sign-in.
- Time passing is not a save. A hub's "next match" can stay up to 30 minutes
  after the match starts.

## Database errors

A fallback rendered at runtime would be cached as the real page. The `catch`
around each read on a cached page calls `rethrowUnlessBuild`
(`app/lib/build-phase.ts`):

- At runtime the error escapes. A failed regeneration keeps the last good page
  and retries within 30 seconds. With no earlier page, or just after an admin
  save expired it, the visitor gets the error page and nothing is cached.
- During `next build` (`NEXT_PHASE`) the fallback renders, because CI's database
  does not exist. A real deploy whose database is down therefore ships fallbacks
  until the first regeneration, up to 30 minutes.
- `/news/<id>` answers a malformed id with a 404 before querying, since Postgres
  would reject it as an error.
- `next dev` without a database now shows the error page on these routes.

## Getting the strict policy onto form pages

A CSP belongs to the loaded document, so a client-side route change from a public
page cannot apply the nonce policy. Every such move is made a full page load.

- `app/lib/document-navigation.ts` holds the list of nonce pages, a copy of the
  `proxy.ts` matcher (which Next requires to be a literal). A test fails if they
  differ. A document loaded from a nonce page is already strict, so navigation
  inside it stays client-side.
- `DocumentNavigationGuard`, mounted in `Providers`, turns a plain click on a
  link into a document load (next/link, React Aria and CMS Markdown links).
  Modified clicks, `target="_blank"`, downloads and other origins are untouched.
- The same component reloads a nonce page that was reached client-side anyway
  (`router.push`, `redirect()`, a server action, history). The React Aria
  `RouterProvider` also loads the document directly. A new call site needs
  nothing extra.
- Public-page links to nonce pages do not prefetch (`prefetchFor`): the payload
  would never be used and each prefetch runs the proxy. A new `next/link` to one
  still navigates correctly without it.

## Build without a database

`/leadership` redirects to the latest year and has no fallback on purpose. When
its query fails during a build it calls `connection()` and is left to render on
request. A build that reuses `.next/cache` can hide this kind of failure.

## Trade-offs

- Public pages now allow inline scripts and no longer block an injected one.
  React escaping is the main defence there; the app has no `dangerouslySetInnerHTML`. Lint
  rejects it, and HTML string writes through the DOM, under `app/`
  (`eslint.config.mjs`).

## Still rendered per request

`/[game]/standings`, `/[game]/schedule`, `/[game]/bracket` and `/archives` read
`searchParams`. Caching them means moving those filters into the path or the client.
(Done in [spec-079](spec-079-season-pages.md), which also replaces the team-page revalidation above.)
