'use client';

import Link from 'next/link';
import { cx } from '@/app/lib/cx';
import {
  compactSchoolName,
  describeFixture,
  groupByDay,
  isPlayed,
  isUpcoming,
  matchNote,
  winnerOf,
  type HubFixture,
} from '@/app/lib/season-hub';
import SchoolMark from '@/app/components/broadcast/SchoolMark';
import StripScroller from './StripScroller';
import { useNextMatchId } from '@/app/components/broadcast/useClock';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './hub.module.css';

function MatchCard({ match, upcoming, isNext }: { match: HubFixture; upcoming: boolean; isNext: boolean }) {
  const winner = isPlayed(match) ? winnerOf(match) : null;
  const note = matchNote(match, upcoming);
  return (
    <li className={cx(styles.match, isNext && styles.matchNext)} data-next={isNext || undefined}>
      <p className="sr-only">{describeFixture(match, note)}</p>
      <div aria-hidden="true" className="pb-3">
        <p className={cx('px-3.5 pb-2 pt-2.5 text-[13px] font-bold', !isNext && 'text-foreground-secondary')}>{note}</p>
        {(['home', 'away'] as const).map((side) => (
          <div
            key={side}
            className={cx(
              'mt-0.5 flex min-h-11 items-stretch gap-1.5 pr-4 text-sm leading-tight',
              winner && winner !== side ? 'font-medium text-foreground-muted' : 'font-bold'
            )}
          >
            <SchoolMark name={match[side].name} logoUrl={match[side].logoUrl} className={b.markFlush} />
            <span className="min-w-0 flex-1 self-center break-words">
              {compactSchoolName(match[side].name)}
              {match[side].squad && <span className="whitespace-nowrap font-extrabold"> ({match[side].squad})</span>}
            </span>
            {isPlayed(match) && (
              <span className={cx(b.display, b.digits, 'self-center text-xl', winner === side && 'text-accent')}>
                {side === 'home' ? match.homeScore : match.awayScore}
              </span>
            )}
          </div>
        ))}
      </div>
    </li>
  );
}

interface MatchStripProps {
  matches: HubFixture[];
  renderedAt: number;
  label: string;
  scheduleHref: string;
}

export default function MatchStrip({ matches, renderedAt, label, scheduleHref }: MatchStripProps) {
  const nextId = useNextMatchId(matches, renderedAt);
  const next = matches.find((match) => match.id === nextId);
  // Matches are upcoming from the next one's start onwards, so its id is the only clock state needed.
  const isAhead = (match: HubFixture) => next !== undefined && isUpcoming(match, next.startsAt - 1);
  return (
    <StripScroller
      label={label}
      nextId={nextId}
      header={
        <div className="flex flex-1 flex-wrap items-center gap-x-7">
          <h2 className="text-2xl font-extrabold">Season matches</h2>
          <Link
            href={scheduleHref}
            className={cx(b.textLink, 'inline-flex min-h-11 items-center font-bold text-accent underline-offset-4 hover:underline')}
          >
            Full schedule
          </Link>
        </div>
      }
    >
      <ol className="flex w-max gap-5 pb-4">
        {groupByDay(matches).map((day) => {
          const { dayKey, date, weekday, month, day: dayOfMonth } = day[0];
          return (
            <li key={dayKey} className="flex gap-2">
              <div
                className={cx(
                  styles.dayChip,
                  'flex flex-col items-center justify-center py-3 text-center',
                  day.some(isAhead) ? 'bg-foreground text-on-accent' : 'bg-[#2a2a2f] text-foreground'
                )}
              >
                <span className="sr-only">{date}</span>
                <span aria-hidden="true" className="text-sm font-extrabold uppercase">{weekday}</span>
                <span aria-hidden="true" className={cx(b.display, 'mt-2 text-2xl')}>{dayOfMonth}</span>
                <span aria-hidden="true" className="mt-1 text-sm font-semibold">{month}</span>
              </div>
              <ul className="flex gap-2">
                {day.map((match) => (
                  <MatchCard key={match.id} match={match} upcoming={isAhead(match)} isNext={match === next} />
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </StripScroller>
  );
}
