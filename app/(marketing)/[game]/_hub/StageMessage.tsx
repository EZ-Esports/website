import Link from 'next/link';
import type { ReactNode } from 'react';
import { GAMES } from '@/app/lib/constants';
import type { GameSlug } from '@/app/types';
import { cx } from '@/app/lib/cx';
import { divisionLabel } from '@/app/lib/db/match-page';
import { archivePath } from '@/app/lib/season-routes';
import { SCHEDULE_PENDING_NOTICE } from '@/app/lib/season-outcomes';
import type { SeasonHubData } from '@/app/lib/season-hub';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './hub.module.css';

/** The stage when there is no match to put on it: why, and where to go instead. */
export default function StageMessage({ game, data, scheduleHref }: { game: GameSlug; data: SeasonHubData; scheduleHref: string }) {
  const { seasonName, outcomesPublic, matches, division } = data;
  let title: string;
  let text: string;
  let action: ReactNode = null;
  const link = (href: string, label: string) => (
    <Link href={href} className={cx(b.cta, b.ctaPink, b.focus, 'mt-6')}>{label}</Link>
  );

  if (!seasonName) {
    title = 'No active season';
    text = `Earlier ${GAMES[game].displayName} seasons are in the archives.`;
    action = link(archivePath(game), 'Archives');
  } else if (!outcomesPublic) {
    title = 'Not published yet';
    text = SCHEDULE_PENDING_NOTICE;
  } else {
    title = 'No upcoming match';
    text = matches.length > 0
      ? `No upcoming ${divisionLabel(division)} match is scheduled, and no scores are recorded yet.`
      : `No ${divisionLabel(division)} matches are on the schedule yet.`;
    action = link(scheduleHref, 'Full schedule');
  }
  return (
    <section className={cx(styles.stage, styles.stageShort)} aria-label="Season status">
      <div className={styles.stageSlab}>
        <h2 className={cx(b.display, 'max-w-[20rem] text-[2.1rem] leading-[0.95] sm:text-5xl lg:my-auto')}>{title}</h2>
      </div>
      <div className={styles.stageBody}>
        <p role={outcomesPublic || !seasonName ? undefined : 'note'} className="max-w-md text-pretty text-xl font-bold leading-snug">{text}</p>
        {action && <div>{action}</div>}
      </div>
    </section>
  );
}
