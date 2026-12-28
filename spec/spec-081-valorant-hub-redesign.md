# spec-081: VALORANT competition pages redesign

**PR:** #TBD. **Date:** 28 Dec 2026. **Migration:** none.

## Context

`/valorant/varsity` and `/valorant/junior-varsity` used the bento hub every game shares: rounded
bordered cards, a tinted "Next match" box with a coloured left edge, pill badges and medal emoji. The
owner found it generic and asked for something closer to
[valorantesports.com](https://valorantesports.com/en-US) that is still recognisably EZ Esports.

The owner liked the new hub, so the rest of Valorant's competition section followed in the same change:
the tab bar, schedule, standings, teams, school pages and archive. They had the same generic look:
centred title with a gradient underline, filler subtitle, rounded pills, stat tiles, a wall of
identical cards.

Every other game renders as before, except that the site header highlights "Competition" on their archives too.
The footer and the bracket pages are untouched.

## The switch

`broadcast: true` on a game in `GAMES` (`usesBroadcast(game)`) turns the design on for all of its
pages. Each view (`GameHubView`, `ScheduleView`, `StandingsView`, `TeamsView`, `SchoolView`,
`ArchivesView`) and `GameSubHeader` branches on it once, after its data is resolved, so redirects, 404s,
metadata, cache tags and `revalidate` are shared by both designs. Nothing below the branch names Valorant.
A game with tournaments or individual standings needs its own pass first: the bracket page has no
broadcast version, and the standings table has no points column.

Shared parts are in `app/components/broadcast/`: tokens and shapes (`broadcast.module.css`), the page
shell, the masthead, slanted tabs, pickers, school marks and the clock. Each page keeps its own parts
beside its route in `_broadcast/` (the hub's in `_hub/`).

A production build may load two CSS modules in either order, and the order differed from `next dev`. Shared
parts that a page adjusts with a class of its own are therefore written in `:where()`, so the page's class
always wins. Check changes to them on a production build, not only in dev.

## The hub

- **Structure from VCT, identity from EZ.** Lockup, one stage, a match strip, then the table and an
  invitation. No Riot or VCT artwork, logos or agent renders.
- **One angle.** Every diagonal is the slash of the EZ mark, 28.7 degrees off vertical (0.5475 across
  per 1 down): backdrop, lockup, division switch, stage seam, versus and score slash, rank wedge,
  corner cuts, form chips. Long edges use `skewX`, so the angle holds however tall a block grows. The
  45 degree `CutCTA` is not used here for that reason.
- **Colour.** Pink `#f4cccc` leads (season cell, countdown slab, next match), VALORANT red `#ff4655`
  supports (seams, leader, the second slash of a mark). Text on red is near black: white on it fails AA.
- **The light stays off the nav.** The backdrop fades in from the header's own graphite and its slashes are
  muted, so the title and countdown are the brightest things on the page. The fade (`--veil`) is shorter on
  the working pages, whose slice of backdrop is thin.
- **Type.** Archivo at its widest and heaviest through `next/font`, self-hosted. It is not preloaded,
  because the same route module serves the other games.
- **Stage.** Next match with a countdown; else the last match to start, for up to a week while its score
  is awaited; else the latest result; else one plain sentence on a shorter panel. The slab leads with
  the largest unit left (days, then hours, and so on).
- **Strip.** The whole season of one division, grouped by Eastern day, native scroll-snap plus
  arrows. The day chip sticks while its matches pass. It opens where results meet upcoming matches, and
  follows the next match until the visitor scrolls. With nothing to scroll there are no arrows and no
  tab stop.
- **Logos sit on a white slanted plate.** Real school logos are mostly dark wordmarks and white seals,
  and the first vanish on graphite. The logo's box is sized to fit between the slanted edges, so
  nothing is cropped, and a hairline shadow keeps white artwork visible. In a match card the plate runs
  into the card's edge. A school without a logo gets its initial on the double slash: one letter, since
  initialisms of school names can spell unfortunate words.
- **Before the first result there is no ranking.** At 0-0 "first" only means first alphabetically, so the
  division's teams are listed unranked. While they are, the page does not list the schools again below;
  it links to Teams & Rosters instead. The leader's look belongs to rank 1, not to the first row.
- **Squads are named when they matter:** everywhere in a combined season, and only in cross-division
  matches of a divided one.
- **The end of the page mirrors the stage:** one split band, invitation on pink, archives on ink.
- **News is left out.** Posts carry a free-text category and nothing that ties them to a game.

## The working pages

The hub is the loud page. The others share a compact masthead (page name as the one `h1` on ink, the
season on pink as a picker, divisions as slanted tabs) on a short slice of the slash backdrop that
ends there, so their content starts high and on plain graphite. Then each has its own shape:

- **Tab bar.** Slanted active marker, game name on the slash. It has no background of its own and lines up with the logo, so it reads as part of the site header. It is 60px tall with a negative margin so that the
  fixed chrome stays 138px. On a phone it scrolls the current tab into view. A broadcast game's archive is
  one of its tabs, so the bar also shows on `/archives` and `/archives/valorant`. The site header now marks
  "Competition" as current on every game's archive; before, only on `/archives`.
- **Schedule.** A list by Eastern day: "Coming up", soonest first, then "Results", newest first. The month
  grid shrank to a finder beside it (behind "Find a date" on phones) in which only match days can be
  chosen. A match opens a dialog with the score and links to both schools and the table. A past season is
  one list of results with its sort order and load more. The list lays itself out by its own width
  (container queries), because the finder beside it comes and goes. A new date brings the list's heading under
  the fixed header if it was out of view, and takes focus when the pressed control disappears (as "Clear filters" does
  with the search field on Teams).
- **Standings.** One real table with every column the old one had, logos, and a wedge for rank 1. Ranks are
  printed exactly as supplied: tied teams keep whatever ranks they were given. All five columns fit from 320px up;
  an overlong word in a name breaks before a column is pushed out.
- **Teams.** Logo rows in which the whole row is the link. Search, division, role and captains filters are
  kept. When a filter picks players rather than schools, the row names the players it found.
- **School.** The stage with the school's logo on its slab, then a roster sheet per division with its
  record. In-game names lead, real names support; the captain comes first and substitutes last. The read's
  "Active Player" stand-in for an empty bio is not shown.
- **Archive.** A roll of champions, the latest one largest. The matches-per-season bars, the totals and the
  per-game season counts are gone: each season's match count is on its row. An unpublished season has none.

## Data

`getSeasonHubData(game, division)` (`app/lib/db/season-hub.ts`) is the page's one read. It reuses
`buildHubMatchQuery` (which now also selects both schools' slug, logo and squad), `getGameSeasonSummary` and
`withForm`, the form-guide step extracted from `getGameHubData`, whose result is unchanged. The pure
decisions (stage, notes, day groups, countdown units) are in `app/lib/season-hub.ts`. The summary also
returns `teamsByDivision`, every team in the order the top five is cut from, for the unranked list.

The other pages keep their reads, with three additions: `getSeasonFixtures(seasonId)` returns both
divisions of a season as `HubFixture`s; the standings page looks up logos through `buildSeasonSchoolsQuery`; and
`getArchiveSeasons` also returns the champion school's slug and logo (stripped before the other games' client
deck). Changing a school's logo already refreshes every season page that names it
(`revalidateSchool`). The teams filter is now pure code in `app/lib/teams-filter.ts`, shared by both designs.
Player fields are the ones the pages already sent.

The stage and strip are client components fed the same `HubFixture` list. All its dates are formatted on
the server, so hydration does not depend on the browser's own formatting.

## Invariants and boundaries

- An unpublished season's matches are never queried, and its teams arrive without rank or record in
  alphabetical order. The page shows the teams and `SCHEDULE_PENDING_NOTICE`. `getSeasonFixtures`
  enforces the same for the schedule, the standings print only zeros, school records read 0-0, and the archive shows no
  match count.
- **The page can be much older than 30 minutes.** `revalidate = 1800` only says when it becomes stale;
  the response also carries a year of `stale-while-revalidate`, so the first visitor after a quiet spell
  gets the old page. Which match is next is therefore decided by the browser's clock, one shared store
  (`useClock.ts`) that drives both the stage and the strip. The server's choice is only what hydration
  repeats before the first tick. Scores and standings can still be as old as the page.
- The server renders the start date, never a countdown. The digits are hidden from screen readers behind
  a fixed sentence.
- There is no live data. When a start passes, the stage and the strip move on to the following match in
  the same second and the started one reads "No result yet". Only when no later match exists does the
  stage keep it, as "Scheduled start" with a note that the time has passed. This holds even when the
  stored status is `live`.
- Reads are direct, with no broad cache tags and no `catch`; `revalidateGameHubs()` refreshes the page.
- Combined seasons keep "Season standings", the squad suffix and the explanation
  (`SeasonFormatText`, shared with `SeasonFormatNotice`).

## Trade-offs

- The other games keep the bento hub until each gets its own pass.
- As on every marketing page, `loading.tsx` puts the content behind a Suspense boundary that an inline
  script reveals: the HTML is complete, but a browser with scripts off shows the loading state.

## Verification

`GameHubView.test.tsx` and `standings/__tests__/page.test.tsx` (generic assertions, now on League of
Legends), `SeasonHub.test.tsx` (including a stale page hydrated days late), `broadcast-pages.test.tsx` (schedule,
standings, teams and school, including unpublished seasons), `ArchiveRoll.test.tsx`, `GameSubHeader.render.test.tsx`, `StripScroller.test.tsx`,
`app/lib/__tests__/season-hub.test.ts`, `app/lib/db/__tests__/season-hub.test.ts`. The local sample
seed gained invented crests in the shapes real ones come in (wide dark wordmark, white seal, opaque square,
black corners, solid rectangle, white artwork), long school names, a third match week, JV results,
13 member schools with full rosters, and four past seasons, so every state can
be seen with [`docs/dev/LOCAL_DB.md`](../docs/dev/LOCAL_DB.md).
