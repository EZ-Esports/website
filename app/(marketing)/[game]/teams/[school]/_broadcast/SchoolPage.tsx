import Link from 'next/link';
import { FiArrowLeft, FiArrowUpRight } from 'react-icons/fi';
import BroadcastPage from '@/app/components/broadcast/BroadcastPage';
import SchoolMark from '@/app/components/broadcast/SchoolMark';
import SlashTabs from '@/app/components/broadcast/SlashTabs';
import { GAMES } from '@/app/lib/constants';
import { cx } from '@/app/lib/cx';
import { seasonPath } from '@/app/lib/season-routes';
import { isCaptain, sortRostersByDivision, splitPlayerName, type PlayerItem, type RosterItem, type SeasonTeamSnapshot } from '@/app/lib/teams-filter';
import type { GameSlug } from '@/app/types';
import type { SchoolDetailData, SchoolSeasonLink } from '../SchoolSnapshotsClient';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './school.module.css';

/** What the read sends for a player who has not written a bio. */
const DEFAULT_BIO = 'Active Player';

function Player({ player }: { player: PlayerItem }) {
  const { ign, tag, realName } = splitPlayerName(player.name);
  const captain = isCaptain(player);
  // "Player" is every other line on the sheet; only the exceptions are worth a word.
  const role = captain ? 'Captain' : player.role === 'Player' || player.role === 'Sub' ? null : player.role;
  return (
    <li className={cx(styles.player, captain && styles.captain)}>
      <p className="min-w-0 flex-1">
        <span className={cx(styles.ign, 'block break-words')}>
          {ign ?? realName}
          {tag && <span className="inline-block text-[0.6em] font-semibold text-foreground-muted">{tag}</span>}
        </span>{' '}
        {ign && <span className="mt-0.5 block font-medium text-foreground-secondary">{realName}</span>}
        {player.bio && player.bio !== DEFAULT_BIO && <span className="mt-1 block text-sm leading-snug text-foreground-secondary">{player.bio}</span>}
      </p>
      {role && <span className={captain ? styles.captainTag : 'text-sm font-bold text-foreground-secondary'}>{role}</span>}
    </li>
  );
}

function Roster({ roster, record }: { roster: RosterItem; record: string }) {
  const substitutes = roster.players.filter((p) => p.role === 'Sub' && !isCaptain(p));
  const starters = roster.players.filter((p) => !substitutes.includes(p)).sort((a, c) => Number(isCaptain(c)) - Number(isCaptain(a)));
  const played = /^\d+-\d+$/.test(record);
  return (
    <section>
      <div className="flex min-h-14 flex-wrap items-end justify-between gap-x-6 gap-y-1 pb-3">
        <h2 className={cx(b.display, 'text-[1.45rem] sm:text-4xl')}>{roster.name === 'JV' ? 'Junior Varsity' : roster.name}</h2>
        {played ? (
          <p className="flex items-baseline gap-3">
            <span className="font-bold text-foreground-secondary">Record</span>
            <span className={cx(b.display, b.digits, 'text-3xl text-accent sm:text-5xl')}>{record}</span>
          </p>
        ) : (
          <p className="font-bold text-foreground-secondary">Record unpublished</p>
        )}
      </div>
      {roster.players.length === 0 ? (
        <p className="border-t border-line py-5 text-foreground-secondary">No players are registered on this roster.</p>
      ) : (
        <>
          <ul>{starters.map((player, i) => <Player key={i} player={player} />)}</ul>
          {substitutes.length > 0 && (
            <>
              <h3 className="mt-7 pb-2 font-extrabold text-foreground-secondary">{substitutes.length === 1 ? 'Substitute' : 'Substitutes'}</h3>
              <ul className={styles.substitutes}>{substitutes.map((player, i) => <Player key={i} player={player} />)}</ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

interface SchoolPageProps {
  game: GameSlug;
  school: SchoolDetailData;
  /** The one season this page shows; absent when the school has none. */
  snapshot: SeasonTeamSnapshot | undefined;
  seasonLinks: SchoolSeasonLink[];
  pathSeason: string | null;
  /** The shown season's outcomes are hidden; its records read "0-0" instead of the redacted "Unpublished". */
  outcomesHidden: boolean;
}

export default function SchoolPage({ game, school, snapshot, seasonLinks, pathSeason, outcomesHidden }: SchoolPageProps) {
  return (
    <BroadcastPage>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 sm:mb-6">
        <Link href={seasonPath(game, 'teams', pathSeason)} className={cx(b.tab, 'ml-3')}>
          <FiArrowLeft aria-hidden="true" className="text-lg" />All teams
        </Link>
        {seasonLinks.length > 0 && (
          <SlashTabs
            ariaLabel="Season"
            active={seasonLinks.find((link) => link.isSelected)?.name ?? ''}
            tabs={seasonLinks.map((link) => ({ label: link.name, value: link.name, href: link.href }))}
          />
        )}
      </div>

      <header className={cx(styles.banner, !school.logoUrl && styles.bannerInitial)}>
        <div className={styles.crest}>
          <SchoolMark name={school.schoolName} logoUrl={school.logoUrl ?? null} eager className={styles.crestMark} />
        </div>
        <div className={styles.bannerBody}>
          <h1 className={cx(b.display, 'text-balance break-words text-[1.75rem] sm:text-4xl lg:text-5xl')}>{school.schoolName}</h1>
          <p className="mt-4 flex flex-wrap items-center gap-x-7 font-bold sm:mt-5 sm:text-lg">
            <span>{GAMES[game].displayName}{snapshot && ` ${snapshot.seasonName}`}</span>
            {school.websiteUrl && (
              <a href={school.websiteUrl} target="_blank" rel="noopener noreferrer" className={cx(b.textLink, 'inline-flex min-h-11 items-center gap-1.5 text-accent underline-offset-4 hover:underline')}>
                School website<FiArrowUpRight aria-hidden="true" /><span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </p>
        </div>
      </header>

      {!snapshot ? (
        <p className="mt-10 text-xl font-bold">This school has not entered a season yet.</p>
      ) : snapshot.rosters.length === 0 ? (
        <p className="mt-10 text-xl font-bold">No rosters have been registered for this season yet.</p>
      ) : (
        <div className="mt-9 grid grid-cols-1 gap-x-16 gap-y-12 sm:mt-14 lg:grid-cols-2">
          {sortRostersByDivision(snapshot.rosters).map((roster) => (
            <Roster key={roster.id} roster={roster} record={outcomesHidden ? '0-0' : roster.record} />
          ))}
        </div>
      )}
    </BroadcastPage>
  );
}
