import Image from 'next/image';
import Link from 'next/link';
import { GAMES, ROUTES, getGameDivisionRoute, getGameSubRoute } from '@/app/lib/constants';
import type { GameSlug } from '@/app/types';
import { cx } from '@/app/lib/cx';
import { getSeasonHubData } from '@/app/lib/db/queries';
import { COMBINED_DIVISION, HUB_DIVISIONS, divisionLabel, type HubDivision } from '@/app/lib/db/match-page';
import { prefetchFor } from '@/app/lib/document-navigation';
import { archivePath } from '@/app/lib/season-routes';
import { toFixture, type SeasonHubData } from '@/app/lib/season-hub';
import { SeasonFormatText } from '@/app/components/ui/SeasonFormatNotice';
import Backdrop from '@/app/components/broadcast/Backdrop';
import SlashTabs from '@/app/components/broadcast/SlashTabs';
import MatchStrip from './MatchStrip';
import Stage from './Stage';
import StageMessage from './StageMessage';
import Standings from './Standings';
import Teams from './Teams';
import { archivo } from '@/app/components/broadcast/font';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './hub.module.css';

export async function renderSeasonHub(game: GameSlug, division: HubDivision) {
  return <SeasonHub game={game} data={await getSeasonHubData(game, division)} />;
}

interface HubProps {
  game: GameSlug;
  data: SeasonHubData;
}

function Lockup({ game, data }: HubProps) {
  return (
    <div className={styles.lockup}>
      <h1 className={cx(styles.lockupWords, b.display, 'uppercase')}>
        <span className={cx(styles.lockupGame, data.seasonName ? 'text-[1.6rem] sm:text-5xl' : cx(styles.lockupGameAlone, 'text-3xl sm:text-7xl'))}>{GAMES[game].displayName}</span>{' '}
        {data.seasonName && (
          <span className={cx(styles.lockupSeason, 'text-[2.2rem] sm:text-7xl')}>
            {data.seasonName}
          </span>
        )}
        <span className="sr-only"> {divisionLabel(data.division)}</span>
      </h1>
      <span className={styles.lockupMark}>
        <Image src="/images/logos/submark.png" alt="EZ Esports" width={96} height={96} unoptimized className="h-auto w-12 sm:w-24" />
      </span>
    </div>
  );
}

export default function SeasonHub({ game, data }: HubProps) {
  const { division, matches, teams, schools, ranked, standingsFormat, outcomesPublic } = data;
  const scheduleHref = `${getGameSubRoute(game, 'schedule')}?division=${division}`;
  const teamsHref = getGameSubRoute(game, 'teams');
  const renderedAt = data.now.getTime();
  const fixtures = matches.map((match) => toFixture(match, standingsFormat));
  const combined = standingsFormat === 'combined';

  // Without results the division's teams take the place of the table, so the schools are not listed twice.
  const listsTeams = !ranked && teams.length > 0;
  const wall = listsTeams
    ? teams.map((team) => ({ name: team.team, slug: team.schoolSlug, logoUrl: team.logoUrl, label: team.teamLabel }))
    : schools.map((school) => ({ ...school, label: school.name }));
  const wallLink = cx(b.textLink, 'inline-flex min-h-11 items-center underline-offset-4 hover:underline');

  return (
    <div className={cx(archivo.variable, b.page, styles.hub, fixtures.length === 0 && styles.hubShort)}>
      <Backdrop />
      {/* The fixed header and sub-header are 138px tall; the layout's pt-[88px] covers the first 88. */}
      <div className="container mx-auto max-w-7xl px-4 pb-14 pt-[70px] sm:pb-20 sm:pt-24">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 sm:gap-y-6">
          <Lockup game={game} data={data} />
          <SlashTabs
            ariaLabel="Division"
            active={division}
            tabs={HUB_DIVISIONS.map((value) => ({ value, label: divisionLabel(value), href: getGameDivisionRoute(game, value) }))}
          />
        </div>

        <div className="mt-4 sm:mt-10">
          <Stage game={game} matches={fixtures} renderedAt={renderedAt}>
            <StageMessage game={game} data={data} scheduleHref={scheduleHref} />
          </Stage>
        </div>

        {fixtures.length > 0 && (
          <section className="mt-7 sm:mt-8">
            <MatchStrip
              matches={fixtures}
              renderedAt={renderedAt}
              label={`${divisionLabel(division)} matches in date order`}
              scheduleHref={scheduleHref}
            />
          </section>
        )}

        {ranked && (
          <div className="mt-12 sm:mt-20">
            <Standings game={game} data={data} />
          </div>
        )}

        <section className="mt-12 sm:mt-20">
          {listsTeams ? (
            <div className="flex flex-wrap items-center justify-between gap-x-6">
              <h2 className={cx(b.display, 'text-[1.65rem] sm:text-5xl')}>
                {combined ? 'Season teams' : `${divisionLabel(division)} teams`}
              </h2>
              <span className="flex flex-wrap gap-x-7">
                {outcomesPublic && (
                  <Link href={`${getGameSubRoute(game, 'standings')}?division=${combined ? COMBINED_DIVISION : division}`} className={cx(wallLink, 'font-bold text-accent')}>
                    Full table
                  </Link>
                )}
                <Link href={teamsHref} className={cx(wallLink, 'font-bold text-accent')}>Teams &amp; Rosters</Link>
              </span>
            </div>
          ) : (
            <h2 className={cx(b.display, 'text-[1.65rem] sm:text-5xl')}>
              <Link href={teamsHref} className={cx(wallLink, 'hover:text-accent')}>Teams &amp; Rosters</Link>
            </h2>
          )}
          {listsTeams && combined && (
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-foreground-secondary"><SeasonFormatText /></p>
          )}
          {wall.length > 0 ? (
            <Teams game={game} teams={wall} />
          ) : (
            <Link href={teamsHref} className={cx(b.cta, b.ctaPink, b.focus, 'mt-4')}>Browse teams</Link>
          )}
        </section>

        {/* The stage's split again, the other way round, to close the page. */}
        <div className={cx(styles.stage, styles.closing, 'mt-12 sm:mt-20')}>
          <section className={styles.stageSlab}>
            <h2 className={cx(b.display, 'text-[2rem] sm:text-5xl')}>Play for your school</h2>
            <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-4 sm:mt-6">
              <Link href={ROUTES.apply} prefetch={prefetchFor(ROUTES.apply)} className={cx(b.cta, b.focus)}>
                Apply to Play
              </Link>
              <p className="max-w-[21rem] font-bold leading-snug">
                NYC high schools apply to play in the league. It is free for schools.
              </p>
            </div>
          </section>
          <section className={cx(styles.stageBody, 'max-lg:flex max-lg:items-center max-lg:justify-between max-lg:gap-6')}>
            <h2 className="text-2xl font-extrabold">Past seasons</h2>
            <div className="lg:mt-5">
              <Link href={archivePath(game)} className={cx(b.cta, b.ctaPink, b.focus)}>Archives</Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
