import Link from 'next/link';
import { FiX } from 'react-icons/fi';
import { getGameSubRoute } from '@/app/lib/constants';
import { cx } from '@/app/lib/cx';
import { divisionLabel, type HubDivision } from '@/app/lib/db/match-page';
import { seasonPath } from '@/app/lib/season-routes';
import { isPlayed, winnerOf, type HubFixture } from '@/app/lib/season-hub';
import type { GameSlug } from '@/app/types';
import { Dialog, Heading, Modal, Overlay } from '@/app/components/ui/overlay';
import SchoolMark from '@/app/components/broadcast/SchoolMark';
import { archivo } from '@/app/components/broadcast/font';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './schedule.module.css';

interface MatchDialogProps {
  game: GameSlug;
  /** Path key of the shown season, null for the current one. */
  pathSeason: string | null;
  division: HubDivision;
  match: HubFixture | null;
  note: string;
  onClose: () => void;
}

export default function MatchDialog({ game, pathSeason, division, match, note, onClose }: MatchDialogProps) {
  if (!match) return null;
  const winner = isPlayed(match) ? winnerOf(match) : null;
  const team = (side: 'home' | 'away') => (
    <Link
      href={seasonPath(game, 'teams', pathSeason, match[side].slug)}
      className={cx(b.textLink, 'flex min-w-0 flex-1 basis-0 flex-col items-center gap-4 text-center underline-offset-4 hover:underline', winner && winner !== side && 'text-foreground-secondary')}
    >
      <SchoolMark name={match[side].name} logoUrl={match[side].logoUrl} eager className={styles.dialogMark} />
      <span className="w-full text-balance break-words font-extrabold leading-tight sm:text-xl">
        {match[side].name}{' '}
        {match[side].squad && <span className="mt-1 block text-accent">{divisionLabel(match[side].squad)}</span>}
      </span>
    </Link>
  );
  const standings = pathSeason ? seasonPath(game, 'standings', pathSeason) : getGameSubRoute(game, 'standings');

  return (
    <Overlay isOpen onOpenChange={(open) => !open && onClose()} isDismissable className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/80 p-4">
      <Modal className="w-full max-w-2xl">
        <Dialog className={cx(archivo.variable, b.portal, styles.dialog)}>
          <div className={styles.dialogSlab}>
            <div>
              <Heading className={cx(b.display, 'text-2xl leading-none sm:text-4xl')}>{match.weekday}, {match.month} {match.day}</Heading>
              <p className="mt-2 font-bold sm:text-lg">
                {divisionLabel(division)}, {match.time}{note !== match.time && `. ${note}`}
              </p>
            </div>
            <button type="button" aria-label="Close" onClick={onClose} className={cx(b.focus, 'grid h-12 w-12 shrink-0 cursor-pointer place-items-center text-2xl hover:bg-white')}>
              <FiX aria-hidden="true" />
            </button>
          </div>
          <div className="px-4 pb-8 pt-7 sm:px-9 sm:pb-10">
            {isPlayed(match) && (
              <p className={cx(b.display, b.digits, 'mb-6 flex items-center justify-center gap-8 text-7xl sm:text-8xl')}>
                <span className="sr-only">Score: </span>
                <span className={winner === 'away' ? 'text-foreground-muted' : 'text-accent'}>{match.homeScore}</span>
                <span className={cx(b.versus, 'h-16 sm:h-22')}><span className="sr-only"> to </span></span>
                <span className={winner === 'home' ? 'text-foreground-muted' : 'text-accent'}>{match.awayScore}</span>
              </p>
            )}
            <div className="flex items-start gap-2 sm:gap-5">
              {team('home')}
              {!isPlayed(match) && <span className={cx(b.versus, 'h-14 sm:h-24')}><span className="sr-only">against</span></span>}
              {team('away')}
            </div>
            <p className="mt-8 text-center">
              <Link href={`${standings}?division=${division}`} className={cx(b.cta, b.ctaPink, b.focus)}>{divisionLabel(division)} standings</Link>
            </p>
          </div>
        </Dialog>
      </Modal>
    </Overlay>
  );
}
