'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FiCalendar } from 'react-icons/fi';
import type { SeasonOption } from '@/app/components/ui/SeasonSelect';
import { pickOption, useUrlFilters } from '@/app/components/ui/useUrlFilters';
import { bringToView, focusInView } from '@/app/components/broadcast/bringToView';
import Masthead from '@/app/components/broadcast/Masthead';
import SeasonPicker from '@/app/components/broadcast/SeasonPicker';
import SlashTabs from '@/app/components/broadcast/SlashTabs';
import { useNextMatchId, useToday } from '@/app/components/broadcast/useClock';
import { cx } from '@/app/lib/cx';
import { divisionLabel, type HubDivision } from '@/app/lib/db/match-page';
import { groupByDay, isPlayed, isUpcoming, matchNote, type HubFixture } from '@/app/lib/season-hub';
import type { GameSlug } from '@/app/types';
import b from '@/app/components/broadcast/broadcast.module.css';
import { SCHEDULE_DIVISIONS } from '../divisions';
import MatchDialog from './MatchDialog';
import MatchRow from './MatchRow';
import MonthCalendar from './MonthCalendar';
import styles from './schedule.module.css';

const PAGE_SIZE = 20;

interface ScheduleProps {
  game: GameSlug;
  /** Every match of the season by division, oldest first. */
  matches: Record<HubDivision, HubFixture[]>;
  /** Shown instead of matches: there is no season, or it is not published. */
  notice?: string;
  seasons: SeasonOption[];
  season: string | null;
  /** Path key of the shown season, null for the current one. */
  pathSeason: string | null;
  isPast: boolean;
  /** When the server read the matches, in epoch milliseconds. */
  renderedAt: number;
}

export default function Schedule(props: ScheduleProps) {
  const { game, matches, notice, seasons, season, isPast } = props;
  const { filters, setFilters, urlSync } = useUrlFilters({ division: 'Varsity', sort: 'desc' });
  const division = pickOption(filters.division, SCHEDULE_DIVISIONS, 'Varsity') as HubDivision;

  return (
    <>
      {urlSync}
      <Masthead game={game} title="Schedule" aside={season && <SeasonPicker seasons={seasons} selected={season} />}>
        <SlashTabs
          ariaLabel="Division"
          active={division}
          tabs={SCHEDULE_DIVISIONS.map((value) => ({ value, label: divisionLabel(value) }))}
          onSelect={(value) => setFilters({ division: value })}
        />
      </Masthead>
      {notice ? (
        <p role="note" className="mt-10 max-w-xl text-xl font-bold leading-snug sm:mt-16 sm:text-2xl">{notice}</p>
      ) : matches[division].length === 0 ? (
        <p className="mt-10 max-w-xl text-xl font-bold leading-snug sm:mt-16 sm:text-2xl">
          {isPast ? 'No matches recorded for this season and division.' : `No ${divisionLabel(division)} matches are on the schedule yet.`}
        </p>
      ) : (
        <SeasonMatches
          key={division}
          {...props}
          division={division}
          matches={matches[division]}
          sort={filters.sort === 'asc' ? 'asc' : 'desc'}
          onSort={(sort) => setFilters({ sort })}
        />
      )}
    </>
  );
}

interface SeasonMatchesProps extends Omit<ScheduleProps, 'matches'> {
  division: HubDivision;
  matches: HubFixture[];
  sort: 'asc' | 'desc';
  onSort: (sort: string) => void;
}

function SeasonMatches({ game, matches, division, pathSeason, isPast, renderedAt, sort, onSort }: SeasonMatchesProps) {
  const nextId = useNextMatchId(matches, renderedAt);
  const today = useToday(renderedAt);
  const [chosenMonth, setMonth] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [open, setOpen] = useState<HubFixture | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const loseFocus = useRef(false);
  const shownDate = useRef(date);

  /** `controlLeaves`: the pressed button disappears with the change, so its focus goes to the new list's heading. */
  const showDate = (day: string | null, controlLeaves: boolean) => {
    loseFocus.current = controlLeaves;
    setDate(day);
    // On a phone the open calendar would push the chosen day off the screen.
    setCalendarOpen(false);
  };
  // Either list can be far shorter than the one it replaces, which leaves the page scrolled past its heading.
  useEffect(() => {
    if (shownDate.current === date) return;
    shownDate.current = date;
    const heading = content.current?.querySelector('h2');
    if (heading) (loseFocus.current ? focusInView : bringToView)(heading);
  }, [date]);

  // Matches are upcoming from the next one's start onwards, so its id is the only clock state needed.
  const next = matches.find((match) => match.id === nextId);
  const isAhead = (match: HubFixture) => next !== undefined && isUpcoming(match, next.startsAt - 1);
  const noteFor = (match: HubFixture) =>
    isPast && match.status !== 'cancelled' && match.status !== 'forfeit' && !isPlayed(match)
      ? 'No result recorded'
      : matchNote(match, isAhead(match));

  const counts = new Map<string, number>();
  for (const match of matches) counts.set(match.dayKey, (counts.get(match.dayKey) ?? 0) + 1);
  // Opens at the present: the month of the next match, or of the last one.
  const month = chosenMonth ?? (next ?? matches[matches.length - 1]).dayKey.slice(0, 7);

  const newestFirst = (items: HubFixture[]) => [...items].reverse();
  const list = (items: HubFixture[]) => (
    <DayList
      days={groupByDay(items)}
      dayClass={(day) => (day.some((m) => m.dayKey === next?.dayKey && isAhead(m)) ? styles.chipNext : day.some(isAhead) ? styles.chipAhead : undefined)}
      row={(match) => <MatchRow match={match} note={noteFor(match)} onOpen={() => setOpen(match)} />}
      endNote={isPast && !date ? 'End of season' : undefined}
    />
  );
  const heading = (text: string, extra?: ReactNode) => (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 sm:mb-5">
      <h2 tabIndex={-1} className={cx(b.display, b.textLink, 'text-[1.65rem] sm:text-4xl')}>{text}</h2>
      {extra}
    </div>
  );

  const onDate = matches.filter((match) => match.dayKey === date);
  const ahead = matches.filter(isAhead);
  const behind = matches.filter((match) => !isAhead(match));

  return (
    <div className={styles.layout}>
      <aside aria-label="Find a date" className={styles.rail}>
        <button
          type="button"
          aria-expanded={calendarOpen}
          onClick={() => setCalendarOpen(!calendarOpen)}
          className={cx(b.textLink, styles.railToggle)}
        >
          <FiCalendar aria-hidden="true" className="text-xl text-accent" />
          {calendarOpen ? 'Hide calendar' : 'Find a date'}
        </button>
        <div className={calendarOpen ? 'mb-5' : 'max-lg:hidden'}>
          <MonthCalendar
            counts={counts}
            month={month}
            onMonth={setMonth}
            today={today}
            selected={date}
            onSelect={(day) => showDate(day, calendarOpen)}
          />
        </div>
        <p className="mt-3 text-sm text-foreground-secondary max-lg:hidden">All match times are Eastern Time (ET).</p>
      </aside>

      <div ref={content} className="min-w-0">
        {date ? (
          <section>
            {heading(
              onDate[0].date,
              <button type="button" onClick={() => showDate(null, true)} className={cx(b.textLink, 'min-h-11 cursor-pointer font-bold text-accent underline-offset-4 hover:underline')}>
                Show every date
              </button>
            )}
            {list(onDate)}
          </section>
        ) : isPast ? (
          <section>
            {heading(
              'Results',
              <SlashTabs
                ariaLabel="Order"
                active={sort}
                tabs={[{ value: 'desc', label: 'Newest first' }, { value: 'asc', label: 'Oldest first' }]}
                onSelect={onSort}
              />
            )}
            <div key={sort}>{list(sort === 'asc' ? matches : newestFirst(matches))}</div>
          </section>
        ) : (
          <>
            {ahead.length > 0 && <section>{heading('Coming up')}{list(ahead)}</section>}
            {behind.length > 0 && (
              <section className={ahead.length > 0 ? 'mt-12 sm:mt-16' : undefined}>{heading('Results')}{list(newestFirst(behind))}</section>
            )}
          </>
        )}
      </div>

      <MatchDialog game={game} pathSeason={pathSeason} division={division} match={open} note={open ? noteFor(open) : ''} onClose={() => setOpen(null)} />
    </div>
  );
}

interface DayListProps {
  days: HubFixture[][];
  dayClass: (day: HubFixture[]) => string | undefined;
  row: (match: HubFixture) => ReactNode;
  endNote?: string;
}

/** Match days, a screenful at a time. The page carries the whole season; only the rendering is paged. */
function DayList({ days, dayClass, row, endNote }: DayListProps) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const sentinel = useRef<HTMLDivElement>(null);
  const shown: HubFixture[][] = [];
  let count = 0;
  for (const day of days) {
    if (count >= limit) break;
    shown.push(day);
    count += day.length;
  }
  const hasMore = shown.length < days.length;

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setLimit((n) => n + PAGE_SIZE),
      { rootMargin: '400px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [limit, hasMore]);

  return (
    <div className={styles.list}>
      <ol className={styles.days}>
        {shown.map((day) => {
          const { dayKey, date, weekday, month, day: dayOfMonth } = day[0];
          return (
            <li key={dayKey} className={styles.dayGroup}>
              <h3 className={cx(styles.chip, dayClass(day))}>
                <span className="sr-only">{date}</span>
                <span aria-hidden="true" className="font-extrabold uppercase">{weekday}</span>
                <span aria-hidden="true" className={cx(b.display, 'text-[1.9rem]')}>{dayOfMonth}</span>
                <span aria-hidden="true" className="font-semibold">{month}</span>
              </h3>
              <ul className={styles.matches}>
                {day.map((match) => <li key={match.id}>{row(match)}</li>)}
              </ul>
            </li>
          );
        })}
      </ol>
      {hasMore ? (
        <div ref={sentinel} className="pt-8">
          <button type="button" onClick={() => setLimit((n) => n + PAGE_SIZE)} className={cx(b.cta, b.ctaPink, b.focus, 'cursor-pointer')}>Load more matches</button>
        </div>
      ) : (
        endNote && <p className="pt-8 text-sm font-semibold text-foreground-muted">{endNote}</p>
      )}
    </div>
  );
}
