import { notFound, redirect } from 'next/navigation';
import { GAMES, GAME_SLUGS, usesBroadcast } from '@/app/lib/constants';
import type { GameSlug } from '@/app/types';
import Section from '@/app/components/ui/Section';
import { SectionHeader } from '@/app/components/ui/SectionHeader';
import SeasonSelect from '@/app/components/ui/SeasonSelect';
import BroadcastPage from '@/app/components/broadcast/BroadcastPage';
import { getPublicSeasonMatches, getSeasonFixtures } from '@/app/lib/db/queries';
import { toMatchesPageDto, toScheduleCalendarItem } from '@/app/lib/db/match-page';
import { SCHEDULE_PENDING_NOTICE } from '@/app/lib/season-outcomes';
import type { HubFixture } from '@/app/lib/season-hub';
import { decodeSegment, seasonPath } from '@/app/lib/season-routes';
import { loadSeason } from '../season-context';
import { seasonMetadata } from '../season-metadata';
import ScheduleBrowser, { type ScheduleContent } from './ScheduleBrowser';
import { SCHEDULE_DIVISIONS } from './divisions';
import Schedule from './_broadcast/Schedule';

export function scheduleMetadata(game: string, seasonParam?: string) {
  return seasonMetadata(game, 'schedule', seasonParam, (name, season) => ({
    title: `${name} ${season ? `${season} ` : ''}Schedule | EZ Esports`,
    description: `View all scheduled matches for the EZ Esports ${name} ${season ? `${season} ` : ''}season.`,
  }));
}

const notice = (text: string, strong = false) => (
  <div
    className={`text-center p-12 text-sm bg-surface-raised/40 border border-line rounded-2xl ${strong ? 'text-foreground-secondary font-medium' : 'text-foreground-muted'}`}
    role="note"
  >
    {text}
  </div>
);

export async function renderSchedule(game: string, seasonParam?: string) {
  if (!GAME_SLUGS.includes(game as GameSlug)) {
    notFound();
  }

  const gameConfig = GAMES[game as GameSlug];
  if (gameConfig.competitionModel === 'tournament') {
    redirect(seasonPath(game, 'bracket', seasonParam && decodeSegment(seasonParam)));
  }

  // No try/catch here: a failed query must escape, so that it is never cached
  // as an empty page. The route's error boundary handles it instead.
  const { season, options, pathSeason } = await loadSeason(game, 'schedule', seasonParam);
  const isArchived = Boolean(season && !season.isActive);

  if (usesBroadcast(game)) {
    const notice = !season
      ? `No seasons found for ${gameConfig.displayName} yet.`
      : season.outcomesPublic ? undefined : SCHEDULE_PENDING_NOTICE;
    const fixtures = season && !notice ? await getSeasonFixtures(season.id) : { Varsity: [], JV: [] };
    // As on the calendar below, the current season leaves cancelled matches out.
    const listed = (items: HubFixture[]) => (isArchived ? items : items.filter((m) => m.status !== 'cancelled'));
    return (
      <BroadcastPage>
        <Schedule
          key={season?.id}
          game={game as GameSlug}
          matches={{ Varsity: listed(fixtures.Varsity), JV: listed(fixtures.JV) }}
          notice={notice}
          seasons={options}
          season={season?.name ?? null}
          pathSeason={pathSeason}
          isPast={isArchived}
          renderedAt={Date.now()}
        />
      </BroadcastPage>
    );
  }

  let content: ScheduleContent;
  if (!season) {
    content = { kind: 'notice', notice: notice(`No seasons found for ${gameConfig.displayName} yet.`) };
  } else if (!season.outcomesPublic) {
    // An unpublished season has no public matches at all; the queries below also enforce it.
    content = { kind: 'notice', notice: notice(SCHEDULE_PENDING_NOTICE, true) };
  } else {
    // Both divisions are sent; the tabs choose between them in the browser.
    const [varsity, jv] = await Promise.all(SCHEDULE_DIVISIONS.map((d) => getPublicSeasonMatches(season.id, d)));
    if (isArchived) {
      const toItems = (items: typeof varsity) => toMatchesPageDto({ items, nextCursor: null }).items;
      content = { kind: 'list', seasonId: season.id, matches: { Varsity: toItems(varsity), JV: toItems(jv) } };
    } else {
      // Active season -> full-season calendar.
      const toCalendar = (items: typeof varsity) =>
        items.filter((m) => m.status !== 'cancelled').map(toScheduleCalendarItem);
      content = { kind: 'calendar', matches: { Varsity: toCalendar(varsity), JV: toCalendar(jv) } };
    }
  }

  return (
    <main>
      <Section>
        <SectionHeader
          as="h1"
          title={`${gameConfig.displayName} Schedule`}
          lead={
            isArchived
              ? `Archived results from the ${season?.name} season`
              : 'View all scheduled matches for the current season'
          }
        />
        <p className="text-xs text-foreground-muted -mt-8 mb-8 text-center font-medium">
          All match times are Eastern Time (ET).
        </p>
        <ScheduleBrowser
          key={season?.id}
          gameSlug={game}
          content={content}
          seasonSelect={
            options.length > 1 && season && <SeasonSelect seasons={options} selected={season.name} />
          }
        />
      </Section>
    </main>
  );
}
