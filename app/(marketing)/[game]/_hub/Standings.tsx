import Link from 'next/link';
import { getGameSubRoute } from '@/app/lib/constants';
import type { GameSlug } from '@/app/types';
import { cx } from '@/app/lib/cx';
import { COMBINED_DIVISION, divisionLabel } from '@/app/lib/db/match-page';
import { describeFormGuide, type FormOutcome } from '@/app/lib/game-hub-form';
import { seasonPath } from '@/app/lib/season-routes';
import type { HubTeam, SeasonHubData } from '@/app/lib/season-hub';
import { SeasonFormatText } from '@/app/components/ui/SeasonFormatNotice';
import SchoolMark from '@/app/components/broadcast/SchoolMark';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './hub.module.css';

const teamKey = (team: HubTeam) => `${team.division}-${team.teamLabel}`;

function Form({ form }: { form: FormOutcome[] }) {
  return (
    <span className="max-sm:hidden">
      <span aria-hidden="true" className={styles.form}>
        {form.map((outcome, index) => (
          <span key={index} className={outcome === 'W' ? styles.won : undefined}>{outcome}</span>
        ))}
      </span>
      <span className="sr-only">{describeFormGuide(form)}</span>
    </span>
  );
}

/** The top of the table. Only for a season with results: see `ranked` on SeasonHubData. */
export default function Standings({ game, data }: { game: GameSlug; data: SeasonHubData }) {
  const { teams, standingsFormat, standingsReconstructed, division } = data;
  const combined = standingsFormat === 'combined';
  const href = `${getGameSubRoute(game, 'standings')}?division=${combined ? COMBINED_DIVISION : division}`;

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        <h2 className={cx(b.display, 'text-[1.65rem] sm:text-5xl')}>
          {combined ? 'Season standings' : `${divisionLabel(division)} standings`}
        </h2>
        <Link href={href} className={cx(b.textLink, 'inline-flex min-h-11 items-center font-bold text-accent underline-offset-4 hover:underline')}>
          Full table
        </Link>
      </div>
      {combined && <p className="mt-3 max-w-2xl text-sm leading-relaxed text-foreground-secondary"><SeasonFormatText /></p>}

      <ol className="mt-3 overflow-hidden sm:mt-6">
        {teams.map((team) => {
          const leader = team.rank === 1;
          return (
            <li
              key={teamKey(team)}
              className={cx(
                b.row,
                leader ? cx(styles.rowLeader, 'min-h-28 sm:min-h-36') : 'min-h-17 border-t border-line sm:min-h-20',
                'flex items-center gap-2 sm:gap-4 lg:gap-6'
              )}
            >
              <span
                className={cx(
                  b.display,
                  b.digits,
                  'w-15 shrink-0 pl-3 sm:w-28 sm:pl-5 lg:w-44 lg:pl-6',
                  leader ? 'text-5xl text-[#140506] sm:text-8xl lg:text-[7rem]' : 'text-3xl text-foreground-secondary sm:text-5xl'
                )}
              >
                <span className="sr-only">Rank </span>{team.rank}
              </span>
              <span className="flex shrink-0 justify-center sm:w-44 lg:w-52">
                <SchoolMark name={team.team} logoUrl={team.logoUrl} className={leader ? b.markLeader : b.markRow} />
              </span>
              <Link
                href={seasonPath(game, 'teams', null, team.schoolSlug)}
                className={cx(
                  b.textLink,
                  'flex min-h-11 min-w-0 flex-1 items-center break-words font-extrabold leading-tight underline-offset-4 hover:underline',
                  leader ? 'text-lg sm:text-2xl lg:text-4xl' : 'text-base sm:text-lg lg:text-2xl'
                )}
              >
                {team.teamLabel}
              </Link>
              {team.form.length > 0 && <Form form={team.form} />}
              <span className={cx(b.display, b.digits, 'shrink-0 pr-1 text-right sm:w-20 lg:w-36 lg:pr-4', leader ? 'text-2xl sm:text-3xl lg:text-5xl' : 'text-xl sm:text-2xl lg:text-3xl')}>
                <span className="sr-only">Record {team.wins} wins, {team.losses} losses</span>
                <span aria-hidden="true">{team.wins}<span className="mx-1">-</span>{team.losses}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {standingsReconstructed && <p className="mt-3 text-sm text-foreground-muted">Reconstructed from match results</p>}
    </section>
  );
}
