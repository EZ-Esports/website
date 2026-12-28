import Link from 'next/link';
import BroadcastPage from '@/app/components/broadcast/BroadcastPage';
import Masthead from '@/app/components/broadcast/Masthead';
import SchoolMark from '@/app/components/broadcast/SchoolMark';
import SlashTabs from '@/app/components/broadcast/SlashTabs';
import { GAMES, GAME_SLUGS } from '@/app/lib/constants';
import { cx } from '@/app/lib/cx';
import type { getArchiveSeasons } from '@/app/lib/db/queries';
import type { GameSeason } from '@/app/lib/db/season-pages';
import { archivePath, seasonPath } from '@/app/lib/season-routes';
import type { GameSlug } from '@/app/types';
import b from '@/app/components/broadcast/broadcast.module.css';
import styles from './archive.module.css';

type ArchiveSeason = Awaited<ReturnType<typeof getArchiveSeasons<GameSeason>>>[number] & { bracketHref?: string };

interface ArchiveRollProps {
  game: GameSlug;
  /** Newest first. */
  seasons: ArchiveSeason[];
}

/** A game's seasons as a roll of champions. The latest champion leads it. */
export default function ArchiveRoll({ game, seasons }: ArchiveRollProps) {
  // The current season lives at the bare URL.
  const current = seasons.find((s) => s.isActive) ?? seasons[0];
  const latest = seasons.find((s) => s.champion);
  const isTournament = GAMES[game].competitionModel === 'tournament';
  const link = cx(b.textLink, 'inline-flex min-h-11 items-center font-bold text-accent underline-offset-4 hover:underline');

  return (
    <BroadcastPage>
      <Masthead
        game={game}
        title="Archives"
        aside={<p aria-hidden="true" className={cx(b.lockupCell, b.display, 'text-[0.95rem] uppercase sm:text-[1.9rem]')}>{GAMES[game].displayName}</p>}
      />
      <SlashTabs
        ariaLabel="Game"
        active={game}
        tabs={GAME_SLUGS.map((slug) => ({ value: slug, label: GAMES[slug].displayName, href: archivePath(slug) }))}
        className="mt-4 sm:mt-6"
      />

      {seasons.length === 0 ? (
        <p className="mt-10 text-xl font-bold sm:text-2xl">No archived seasons recorded for {GAMES[game].displayName} yet.</p>
      ) : (
        <ol className={styles.roll}>
          {seasons.map((season) => {
            const pathSeason = season.id === current.id ? null : season.name;
            const { champion, championSchool, championSlug, championLogoUrl } = season;
            const byPlayer = champion !== championSchool;
            return (
              <li key={season.id} className={cx(styles.season, season === latest && styles.latest, !champion && styles.open)}>
                <h2 className={cx(b.display, b.digits, styles.name)}>{season.name}</h2>
                {champion && championSchool ? (
                  <>
                    <SchoolMark name={championSchool} logoUrl={championLogoUrl} eager={season === latest} className={styles.mark} />
                    <div className={styles.champion}>
                      <p className="font-bold text-foreground-secondary">Champion</p>
                      <p className={styles.school}>
                        {championSlug ? (
                          <Link href={seasonPath(game, 'teams', pathSeason, championSlug)} className={cx(b.textLink, '-my-2.5 inline-block py-2.5 underline-offset-4 hover:underline')}>{champion}</Link>
                        ) : champion}
                      </p>
                      {byPlayer && <p className="mt-1 font-semibold text-foreground-secondary">{championSchool}</p>}
                    </div>
                  </>
                ) : (
                  <p className={cx(styles.champion, 'text-lg font-extrabold sm:text-2xl')}>
                    {season.isActive ? 'In progress' : season.outcomesPublic ? 'No champion recorded' : 'Not published yet'}
                  </p>
                )}
                <div className={styles.links}>
                  {/* An unpublished season's schedule is private, its size included. */}
                  {season.outcomesPublic && (
                    <p className="font-semibold text-foreground-secondary">
                      <span className={cx(b.digits, 'font-extrabold text-foreground')}>{season.matchCount}</span> {season.matchCount === 1 ? 'match' : 'matches'}
                    </p>
                  )}
                  {isTournament ? (
                    season.bracketHref && <Link href={season.bracketHref} className={link}>Bracket{' '}<span className="sr-only">{season.name}</span></Link>
                  ) : (
                    <>
                      <Link href={seasonPath(game, 'schedule', pathSeason)} className={link}>Schedule{' '}<span className="sr-only">{season.name}</span></Link>
                      <Link href={seasonPath(game, 'standings', pathSeason)} className={link}>Standings{' '}<span className="sr-only">{season.name}</span></Link>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </BroadcastPage>
  );
}
