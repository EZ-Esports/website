'use client';

import type { ReactNode } from 'react';
import FilterTabs from '@/app/components/ui/FilterTabs';
import Button from '@/app/components/ui/Button';
import { pickOption, useUrlFilters } from '@/app/components/ui/useUrlFilters';
import type { MatchPageItemDto, ScheduleCalendarItem } from '@/app/lib/db/match-page';
import CalendarSchedule from './CalendarSchedule';
import ArchiveMatchList from './ArchiveMatchList';
import { SCHEDULE_DIVISIONS, type ScheduleDivision } from './divisions';


export type ScheduleContent =
  /** The current season: the whole season in a calendar. */
  | { kind: 'calendar'; matches: Record<ScheduleDivision, ScheduleCalendarItem[]> }
  /** A past season: every match, oldest first. */
  | { kind: 'list'; seasonId: string; matches: Record<ScheduleDivision, MatchPageItemDto[]> }
  /** Nothing to filter (no season, or the schedule is not public). */
  | { kind: 'notice'; notice: ReactNode };

interface ScheduleBrowserProps {
  gameSlug: string;
  content: ScheduleContent;
  seasonSelect?: ReactNode;
}

export default function ScheduleBrowser({ gameSlug, content, seasonSelect }: ScheduleBrowserProps) {
  const { filters, setFilters, urlSync } = useUrlFilters({ division: 'Varsity', sort: 'desc' });
  const division = pickOption(filters.division, SCHEDULE_DIVISIONS, 'Varsity') as ScheduleDivision;
  const sort = filters.sort === 'asc' ? 'asc' : 'desc';
  // The past-season list, present on a past season's page even while there is nothing to show.
  const isArchive = content.kind === 'list';

  return (
    <>
      {urlSync}
      <div className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-4">
        <FilterTabs
          tabs={SCHEDULE_DIVISIONS.map((d) => ({ label: d === 'JV' ? 'Junior Varsity' : d, value: d }))}
          active={division}
          ariaLabel="Division"
          onSelect={(value) => setFilters({ division: value })}
        />
        {seasonSelect}
        {isArchive && (
          <Button onClick={() => setFilters({ sort: sort === 'desc' ? 'asc' : 'desc' })} variant="outline">
            {sort === 'desc' ? 'Newest first ↓' : 'Oldest first ↑'}
          </Button>
        )}
      </div>

      {content.kind === 'notice' ? (
        content.notice
      ) : content.kind === 'list' ? (
        <ArchiveMatchList
          key={`${content.seasonId}-${division}-${sort}`}
          matches={sort === 'asc' ? content.matches[division] : [...content.matches[division]].reverse()}
        />
      ) : (
        <CalendarSchedule
          key={`${gameSlug}-${division}`}
          matches={content.matches[division]}
          gameSlug={gameSlug}
          division={division}
        />
      )}
    </>
  );
}
