import type { ReactNode } from 'react';
import { GAMES } from '@/app/lib/constants';
import { cx } from '@/app/lib/cx';
import type { GameSlug } from '@/app/types';
import styles from './broadcast.module.css';

interface MastheadProps {
  game: GameSlug;
  /** The page's name. Screen readers also hear the game's. */
  title: string;
  /** The pink half of the lockup: usually a `SeasonPicker`. */
  aside?: ReactNode;
  /** Controls beside the lockup, usually `SlashTabs`. */
  children?: ReactNode;
}

/** The compact header every working page shares: its one h1, the season and the division. */
export default function Masthead({ game, title, aside, children }: MastheadProps) {
  return (
    <div className={styles.masthead}>
      <div className={styles.lockupLine}>
        <h1 className={cx(styles.lockupTitle, styles.display, 'text-[1.32rem] sm:text-[2.9rem]')}>
          <span className="sr-only">{GAMES[game].displayName}</span>{' '}{title}
        </h1>
        {aside}
      </div>
      {children}
    </div>
  );
}
