import { cx } from '@/app/lib/cx';
import SchoolMark from '@/app/components/broadcast/SchoolMark';
import { compactSchoolName, describeFixture, isPlayed, winnerOf, type HubFixture } from '@/app/lib/season-hub';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './schedule.module.css';

interface MatchRowProps {
  match: HubFixture;
  note: string;
  onOpen: () => void;
}

/** One match as one button. Two lines per team on a phone, one face-off line where the list is wide enough. */
export default function MatchRow({ match, note, onOpen }: MatchRowProps) {
  const winner = isPlayed(match) ? winnerOf(match) : null;
  // The time is the note until something else is worth saying.
  const time = note === match.time ? null : match.time;
  return (
    <button type="button" aria-haspopup="dialog" onClick={onOpen} className={styles.match}>
      <span className="sr-only">{describeFixture(match, time ? `${note}, ${time}` : note)}</span>
      <span aria-hidden="true" className={styles.note}>
        <span className="font-extrabold">{note}</span>
        {time && <span className="text-foreground-muted">{time}</span>}
      </span>
      {(['home', 'away'] as const).map((side) => (
        <span key={side} aria-hidden="true" className={cx(styles[side], winner && winner !== side && styles.lost)}>
          <SchoolMark name={match[side].name} logoUrl={match[side].logoUrl} className={styles.mark} />
          <span className={styles.name}>
            {compactSchoolName(match[side].name)}
            {match[side].squad && <span className="whitespace-nowrap font-extrabold"> ({match[side].squad})</span>}
          </span>
          <span className={cx(b.display, b.digits, styles.score, winner === side && 'text-accent')}>
            {isPlayed(match) && (side === 'home' ? match.homeScore : match.awayScore)}
          </span>
        </span>
      ))}
      <span aria-hidden="true" className={cx(b.versus, styles.seam)} />
    </button>
  );
}
