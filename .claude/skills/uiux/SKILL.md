---
name: uiux
description: UI/UX design principles and case studies for this site. Load BEFORE designing, wireframing, or restructuring any page, layout, section, or component — or when reviewing a page for design quality. Contains generic first-principles rules plus accumulated case studies of redesigns we shipped, why the old version failed, and why the new one works.
---

# UI/UX Design Principles

This skill accumulates design judgment for this project. When you touch layout or UX,
apply the generic rules below, check the case studies for precedent, and **add a new
case study whenever we ship a meaningful redesign** (what was bad → what we did → why
it's better, argued from first principles, not taste).

## Generic rules (first principles)

**1. Start from the user's job, not from available components.**
Every page has one primary job the visitor came to do (apply, read standings, watch a
match). Derive the layout from that job: the primary action should be reachable with
the least scrolling, reading, and decision-making possible. If a section doesn't help
the user complete the job or decide to commit to it, it's a candidate for deletion —
not restyling.

**2. Match the genre's mental model.**
Users arrive with expectations formed by every similar page they've seen (a checkout, a
careers application, a settings page). Deviating from the genre costs comprehension and
trust. Before designing, ask: "what does the best-in-class version of this page type
look like, and what do all of them have in common?" Copy the skeleton, not the skin.

**3. One page, one message hierarchy.**
Exactly one `h1`, one dominant visual block, one primary CTA per screen. Two elements
that both claim "I am the point of this page" split attention and read as two pages
stitched together. Marketing content and task content don't share a page as equals —
one is always subordinate.

**4. Every screenful must justify its height.**
Viewport space is the budget. A decorative element that consumes 20–35% of the first
screen must earn it (it almost never does on task pages). Compress or delete anything
the user scrolls past without reading. Corollary: content the user needs while working
(navigation, help, progress) should be sticky; content they need once should not.

**5. Progressive disclosure over walls.**
Long tasks get broken into labeled, numbered steps with visible progress. Show where
the user is, what's done, and what's left. Completion feedback (checkmarks, progress %)
converts anxiety into momentum.

**6. Boxes are for interaction, prose is for persuasion.**
Cards/boxes signal "these are parallel, interactive, or scannable units." Three boxes
holding three sentences of marketing copy is a false affordance — the reader gets card
chrome with no card behavior. Short persuasive content reads better as an inline list
or a paragraph; save boxes for things that are actually distinct units (form sections,
nav panels, products).

**7. Contrast and color have contracts.**
Text colors must meet contrast on the surface they actually sit on (a brand color
designed for dark surfaces fails on light ones — swap in the accessible variant
for that surface). Interactive states (focus, error, active, complete) each get
one consistent color across the page. Use only utility classes that exist in the
design system (`text-red-650`, for example, silently renders as nothing).

**8. Transitions between surfaces must look intentional.**
Adjacent sections with unrelated backgrounds (dark → light) read as a bug ("clipping")
unless the boundary is a deliberate structural line (the site nav, a footer). Prefer
one continuous surface per page; if two surfaces must meet, make the seam a real
element, not a raw edge.

**9. State the meta before the ask.**
Before asking a user to invest effort, tell them the cost and terms up front: how long
it takes, how many steps, where it applies, what it costs. A small meta row (📍 ⏱ 📋 💲)
under the title answers the questions that otherwise cause abandonment.

**10. Verify visually, on the rendered page.**
Layout changes are not done at "typecheck passes." Screenshot the real rendered page at
desktop width (and ideally mobile) and look at it. Check: heading hierarchy, sticky
behavior, seams between sections, and that nav/header contrast still works on this
page's background.

## Case studies

### Case study 1: /apply — from marketing sandwich to careers-style application (2026-07)

**What the page was:** a 35vh hero banner ("Bring EZ Esports to Your School" over a NYC
skyline photo) → a dark "WHY JOIN EZ ESPORTS" section with three marketing cards → a
light-pink application form section bolted on at the bottom. The form itself was a
centered heading plus four form cards with a static sidebar.

**Why it was bad, from first principles:**

- *Violated rule 1 (user's job):* everyone landing on /apply has already decided to
  apply — the nav button literally says "Apply Now." The page made them scroll past two
  full screens of persuasion aimed at a decision they'd already made. The primary
  action started ~2000px down.
- *Violated rule 2 (genre):* no serious careers/application page (Anthropic, Google,
  Stripe, any Greenhouse-hosted form) opens with a hero banner and a benefits card
  grid. The genre skeleton is: title → meta (location, time) → short description →
  form. Deviating made the page read as a landing page with a form stapled on.
- *Violated rule 3 (one hierarchy):* the hero's `h1`, the "WHY JOIN" section heading,
  and the form's "SCHOOL APPLICATION" heading each claimed to be the point. The hero
  looked like "its own section" because it *was* one — it had no relationship to the
  form below it.
- *Violated rule 6 (boxes):* three cards holding one sentence each — card chrome, no
  card content. The same information fits in three checkmark lines.
- *Violated rule 8 (seams):* dark section → light-pink section produced the "clips into
  the page" hard edge mid-scroll.
- Smaller violations: brand pink `#f4cccc` (a dark-surface color) used as text on the
  light background (rule 7); nonexistent Tailwind classes like `text-red-650` silently
  rendering as no color (rule 7).

**What we did:**

- Deleted the hero and the "Why Join" card section from `app/(marketing)/apply/page.tsx`
  entirely; the page is now just the application section, full-height, one surface.
- Folded the three value props into a three-line checkmark list inside the application
  header — persuasion subordinated to the task, not competing with it (rules 1, 3, 6).
- Rebuilt the header as a job-posting skeleton: overline → `h1` → meta chip row
  (📍 New York City · ⏱ ~5 min · 📋 5 sections · 💲 free) → description → benefits (rules 2, 9).
- Sticky left rail with scroll-spy section nav: numbered sections that highlight in
  view, turn into green checkmarks as their required fields complete, plus a live
  progress % bar (rule 5). Secondary info ("After you apply" timeline, help contact)
  lives below it, hidden on mobile.
- Form split into five numbered "Step N of 5" cards, ending with a dedicated
  "Review & Submit" step holding the terms agreement and submit button (rule 5 — consent
  and commitment at the end, like every real application flow).
- Removed `/apply` from the header's `hasHero` list (`app/components/layout/Header.tsx`)
  so the nav renders sticky with a solid dark background instead of transparent-over-image
  — the white nav text stays readable on the light page (rules 7, 8).
- Replaced light-pink accent text with the deep magenta `#b5005a` on light surfaces and
  fixed the invented Tailwind classes (rule 7).
- Verified with headless-Chrome screenshots of the rendered page at 1440px (rule 10).

**Why the result is good:** the form is on screen within one scroll; the page has one
`h1` and one job; every sidebar element serves the person *currently filling the form*
(where am I, what's left, what happens after, who do I ask); the benefits survive as
three scannable lines instead of a detour; and there are no surface seams because there
is only one surface. It now reads as an application portal, not a brochure.

### Case study 2: /admin — from a flat 13-link sidebar to Control Panel categories (2026-10)

**What it was:** the staff sidebar listed 13 pages in one flat column with no
grouping or order (League Setup, then Matches, then News, then Leadership, then
Gallery and so on). The Overview had three hard-coded "Quick Actions" cards for
matches, news and roster.

**Why it was bad, from first principles:**

- *Violated rule 2 (genre):* admin consoles and settings apps (Windows Control
  Panel, macOS System Settings, every SaaS admin) group pages by job. A flat
  list makes staff read every label to find one page.
- *Violated rule 4 (screen budget):* 13 rows at about 44px, plus the header and
  footer, overflowed a 1366×768 laptop. Because the nav was `overflow-hidden`,
  the last links were clipped and could not be reached.
- *Violated rule 1 (user's job):* the Overview's quick actions only ever offered
  three of twelve sections, regardless of what else the viewer could manage.

**What we did ([spec-012](../../../spec/spec-012-admin-control-panel-nav.md)):**

- Three categories (People & Staffing, League Operations, Website Content) as
  RAC Disclosures. Several can be open. The active category opens itself and
  keeps an accent marker when collapsed. The nav scrolls instead of clipping on
  short viewports, and the footer stays pinned.
- A `Staff Portal › Category › Page` breadcrumb in the top bar, like the Control
  Panel address bar.
- The Overview became a hub: per permitted category, an icon, title, one-line
  description and its sections as plain accent links, three columns wide. A
  first version stacked two-column cards of section tiles plus "common tasks"
  and pushed whole categories below the fold. Most of those tasks just repeated
  a section link under a verb they didn't perform (rule 6), so they were cut;
  task shortcuts only belong on the hub once they are real deep links.
- One shared definition (`app/lib/admin-nav.ts`) drives the sidebar, the hub and
  the breadcrumb, so they cannot disagree.

**Why it's better:** staff find a page by its category, out of three choices
instead of thirteen. The sidebar always tells you where you are. The hub answers
"what can I do here?" for each role, and nothing is unreachable at laptop
heights. We copied the Control Panel's information architecture, not its light
theme.

### Case study 3: /admin pages — one anatomy, calm surfaces, an accent budget (2026-10)

**What it was:** each staff page invented its own header (a bordered card with a
left accent bar, or nothing), its own uppercase micro-labels and inputs, and
nested boxes (card → bordered table → bordered rows). Feedback appeared in
three different places and styles.

**What we did ([spec-013](../../../spec/spec-013-staff-portal-ui-overhaul.md)):**
one page anatomy (eyebrow, `h1`, one-line description, primary action right,
then sections), three surface steps instead of borders, sentence-case labels,
one empty/loading/notice/toast vocabulary, and short purposeful motion.

**Reusable lessons:**

- *Rule 2 and 3 at site scale:* when every page shares the same skeleton, staff
  stop re-learning the layout; the primitives (`AdminPage`, `AdminSection`)
  make the consistent version the easy one to write.
- *Calm is not the same as flat.* The first pass removed every accent and the
  user called it "a bit too simple". Give the brand colour a budget instead of
  removing it: one or two touches per region, spent on state and emphasis
  (active tab, focus, primary action, section marker, hover edge), never on
  large fills or body text.
- *Animate the arrival, not the wait:* page-entry and row stagger must use
  `backwards` fill and be switched off (not just shortened) for reduced motion,
  or delays keep content invisible.

### Case study 4: /admin/matches — from a form-plus-table to a work queue (2026-10)

**What it was:** a permanent sticky "Schedule a match" column beside a table of 25
always-open editor rows (score inputs, status select, Save and Delete on every row),
under six filter controls.

**Why it was bad, from first principles:**

- *Violated rule 1 (user's job):* the common job is "enter the result of what was
  played". Nothing surfaced which matches needed one; staff scanned 25 editable rows.
  Scheduling, the rarer job, owned a third of the screen permanently.
- *Violated rule 4 (screen budget):* the form column and the table's cramped 4-column
  layout (names truncated to 64px) spent width on things used occasionally.
- *Violated rule 5 (progressive disclosure):* every row exposed its editor and a
  delete button, so a stray click on Delete sat beside every Save.
- *Rule 6:* six controls of equal weight; Division and Sort are rarely touched.

**What we did ([spec-030](../../../spec/spec-030-matches-page-redesign.md)):** a header
with one primary "Schedule match" that opens a dialog; Game, Season and search visible,
Division and Sort behind "More filters" with an active dot; status tabs with counts
("Needs results" first and default) computed on the server so they stay right across
pagination; read-only rows grouped under Eastern-time day headings; "Enter result" /
"Edit" expands that one row's editor; Delete lives in an overflow menu and still asks
for confirmation. A visit that arrives with a season (League Setup's link) opens on
All, since the queue is not what that visitor came for (rule 2: honor the entry intent).

**Why it's better:** the first screen is the work queue with its size on the tab, each
row is one line of facts and one obvious action, and destructive or rare actions are
one step away instead of permanently on screen. Counts are never derived from a partly
loaded list, so a badge cannot lie.

### Case study 5: the VALORANT hub, from bento cards to a broadcast (2026-12)

**What it was:** the shared game hub. A title with a coloured rule, a green pill for the season, then
a grid of rounded bordered cards: next match in a tinted box, a table with medal emoji, last result,
recent results. The owner's word for it was "AI-generated".

**Why it was bad, from first principles:**

- *Rule 3 (one hierarchy):* every fact had the same card, the same border and the same tiny uppercase
  label, so nothing said what the page was about.
- *Rule 2 (genre):* esports event pages open on the next match at full size. Ours described it in a
  sentence inside a box.
- *Rule 6 (boxes):* card chrome was standing in for layout.

**What we did ([spec-081](../../../spec/spec-081-valorant-hub-redesign.md)):** took the structure of
valorantesports.com (lockup, stage, strip, rankings, invitation) and none of its assets, and drew
everything from one idea we already owned, the slash in the EZ mark.

**Reusable lessons:**

- *Borrow the skeleton, supply your own motif.* One motif at one angle ties a page together better
  than one repeated component does.
- *Let size carry the hierarchy.* A 168px number needs no label style, badge or tint to be noticed.
- *Give each block its own shape and density.* The stage, strip, board and invitation cannot be
  mistaken for one another, which a uniform grid guarantees they will be.
- *Test logos on the real background.* Our sample crests had white outlines, so nobody saw that real dark
  wordmarks vanish on graphite. Seed the shapes the data really has.
- *One loud page, several working pages.* The schedule, standings, teams and archive share the hub's
  motif through a compact masthead only. Repeating the whole stage on each would have pushed their
  content below the fold.
- *Rank the tool below the content.* A month grid that is mostly empty is a way to find a date, not
  the schedule. It became a small finder beside the list.
- *Design the empty states as the same page.* Latest result, unpublished and no season all keep the
  stage, so the page never collapses into a notice.

<!-- Add new case studies above this line as we ship more redesigns. -->
