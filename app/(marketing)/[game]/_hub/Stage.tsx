'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { GameSlug } from '@/app/types';
import { cx } from '@/app/lib/cx';
import { divisionLabel } from '@/app/lib/db/match-page';
import { seasonPath } from '@/app/lib/season-routes';
import { countdownUnits, pickStage, winnerOf, type FixtureSide, type HubFixture } from '@/app/lib/season-hub';
import SchoolMark from '@/app/components/broadcast/SchoolMark';
import { useNow } from '@/app/components/broadcast/useClock';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './hub.module.css';

function Team({ game, side, dimmed }: { game: GameSlug; side: FixtureSide; dimmed?: boolean }) {
  return (
    <Link
      href={seasonPath(game, 'teams', null, side.slug)}
      className={cx(
        b.textLink,
        'flex min-w-0 flex-1 basis-0 flex-col items-center gap-4 text-center underline-offset-4 hover:underline lg:gap-5',
        dimmed && 'text-foreground-secondary'
      )}
    >
      <SchoolMark name={side.name} logoUrl={side.logoUrl} eager className={b.markStage} />
      <span className="w-full text-balance break-words text-lg font-extrabold leading-tight sm:text-2xl">
        {side.name}{' '}
        {side.squad && <span className="mt-1 block text-base text-accent sm:text-lg">{divisionLabel(side.squad)}</span>}
      </span>
    </Link>
  );
}

function BigDate({ match, note }: { match: HubFixture; note: string }) {
  return (
    <div className="mt-3 flex items-end gap-3 whitespace-nowrap lg:mt-auto lg:block">
      <time dateTime={new Date(match.startsAt).toISOString()} className="flex flex-row-reverse items-end gap-3 lg:block">
        <span className="block font-extrabold leading-tight sm:text-lg lg:text-2xl">{match.weekday}, {match.month}</span>
        <span className={cx(b.display, b.digits, styles.lead, 'block lg:mt-4')}>{match.day}</span>
      </time>
      <p className="ml-auto font-extrabold leading-tight sm:text-lg lg:mt-6 lg:text-2xl">{note}</p>
    </div>
  );
}

function Countdown({ match, secondsLeft }: { match: HubFixture; secondsLeft: number }) {
  const [lead, ...rest] = countdownUnits(secondsLeft);
  return (
    <>
      {/* The digits change every second, so a screen reader gets one fixed sentence instead. */}
      <p className="sr-only">Starts {match.date}, {match.time}</p>
      <div aria-hidden="true" className={cx(b.digits, 'mt-3 flex items-end justify-between gap-3 lg:mt-auto lg:block')}>
        <p className="flex items-baseline gap-2 lg:gap-3">
          <span className={cx(b.display, styles.lead, lead.value > 99 && styles.leadLong)}>{lead.value}</span>
          <span className="text-lg font-extrabold lg:text-3xl">{lead.label}</span>
        </p>
        <p className="flex gap-2.5 sm:gap-6 lg:mt-9">
          {rest.map((unit) => (
            <span key={unit.label}>
              <span className={cx(b.display, 'block text-[1.35rem] sm:text-5xl')}>{String(unit.value).padStart(2, '0')}</span>
              <span className="mt-1 block text-sm font-bold lg:mt-1.5 lg:text-base">{unit.label}</span>
            </span>
          ))}
        </p>
      </div>
    </>
  );
}

interface StageProps {
  game: GameSlug;
  /** One division's season, oldest first. */
  matches: HubFixture[];
  /** When the server read them, in epoch milliseconds: the time used until the browser's clock starts. */
  renderedAt: number;
  /** Shown when there is no match to feature. */
  children: ReactNode;
}

/**
 * The page's one big block. It moves on to the following match by itself as each start time passes.
 * There is no live data, so nothing here may claim that a match is being played.
 */
export default function Stage({ game, matches, renderedAt, children }: StageProps) {
  const now = useNow();
  const stage = pickStage(matches, now ?? renderedAt);
  if (stage.kind === 'empty') return children;

  if (stage.kind === 'result') {
    const { match } = stage;
    const winner = winnerOf(match);
    const spoken = (side: FixtureSide) => (side.squad ? `${side.name} ${divisionLabel(side.squad)}` : side.name);
    return (
      <section className={styles.stage} aria-label="Latest result">
        <div className={styles.stageSlab}>
          <h2 className="text-xl font-extrabold">Latest result</h2>
          <BigDate match={match} note={match.status === 'forfeit' ? 'Forfeit' : 'Final'} />
        </div>
        <div className={styles.stageBody}>
          <p className="sr-only">
            {spoken(match.home)} {match.homeScore}, {spoken(match.away)} {match.awayScore}
          </p>
          <p aria-hidden="true" className={cx(b.display, b.digits, 'flex items-center justify-center gap-8 text-[5rem] leading-none sm:gap-12 sm:text-[8rem]')}>
            <span className={winner === 'away' ? 'text-foreground-muted' : 'text-accent'}>{match.homeScore}</span>
            <span className={cx(b.versus, 'h-20 sm:h-32')} />
            <span className={winner === 'home' ? 'text-foreground-muted' : 'text-accent'}>{match.awayScore}</span>
          </p>
          <div className="mt-6 flex gap-4 sm:gap-10">
            <Team game={game} side={match.home} dimmed={winner === 'away'} />
            <Team game={game} side={match.away} dimmed={winner === 'home'} />
          </div>
        </div>
      </section>
    );
  }

  const { kind, match, alsoStarting } = stage;
  return (
    <section className={styles.stage} aria-label="Featured match">
      <div className={styles.stageSlab}>
        <h2 className="text-xl font-extrabold">{kind === 'next' ? 'Next match' : 'Scheduled start'}</h2>
        {kind === 'next' && now !== null ? (
          <Countdown match={match} secondsLeft={Math.ceil((match.startsAt - now) / 1000)} />
        ) : (
          <BigDate match={match} note={match.time} />
        )}
      </div>
      <div className={styles.stageBody}>
        {kind === 'next' && (
          <p className="mb-7 text-center text-lg font-bold sm:text-xl lg:mb-9">
            {match.date}, <span className="whitespace-nowrap">{match.time}</span>
          </p>
        )}
        <div className="flex items-start gap-2 sm:gap-6">
          <Team game={game} side={match.home} />
          <span className={cx(b.versus, 'h-16 sm:h-30')}><span className="sr-only">against</span></span>
          <Team game={game} side={match.away} />
        </div>
        {kind === 'started' && (
          <p className="mx-auto mt-8 max-w-md text-balance text-center text-lg font-bold leading-snug">
            This start time has passed. The score joins the season matches once it is recorded.
          </p>
        )}
        {alsoStarting > 0 && (
          <p className={cx('text-balance text-center font-semibold text-foreground-secondary', kind === 'started' ? 'mt-3' : 'mt-7')}>
            {alsoStarting === 1 ? 'One more match' : `${alsoStarting} more matches`} scheduled for the same time
          </p>
        )}
      </div>
    </section>
  );
}
