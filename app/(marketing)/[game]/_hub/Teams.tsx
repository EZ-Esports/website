import Link from 'next/link';
import type { GameSlug } from '@/app/types';
import { cx } from '@/app/lib/cx';
import { seasonPath } from '@/app/lib/season-routes';
import type { HubSchool } from '@/app/lib/season-hub';
import SchoolMark from '@/app/components/broadcast/SchoolMark';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './hub.module.css';

/** The schools' marks as one run of slashes. `label` names the squad where a school fields two. */
export default function Teams({ game, teams }: { game: GameSlug; teams: Array<HubSchool & { label: string }> }) {
  return (
    <ul className={styles.wall}>
      {teams.map((team) => (
        <li key={team.label}>
          <Link
            href={seasonPath(game, 'teams', null, team.slug)}
            className={cx(b.textLink, styles.wallLink, 'block text-balance text-center text-[13px] font-semibold leading-tight text-foreground-secondary hover:text-foreground sm:text-sm')}
          >
            <SchoolMark name={team.name} logoUrl={team.logoUrl} className={b.markTile} />
            <span className="mt-2.5 block break-words px-1">{team.label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
